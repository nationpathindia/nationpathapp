import crypto from "node:crypto";
import type { ElectionParty, ElectionRecord, ElectionResultRow, IngestedFeedItem, NewsSource } from "../shared/types";

export function isSafePublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!["http:", "https:"].includes(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h === "::1" ||
      h === "[::1]" ||
      h === "169.254.169.254" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(regex);
  return m ? decodeXmlEntities(m[1]) : "";
}

function extractAtomLink(block: string): string {
  const m = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (m && m[1]) return m[1].trim();
  return extractTag(block, "link");
}

export function parseRssOrAtomXml(
  xml: string,
  sourceName: string,
  priorityWeight: number
): IngestedFeedItem[] {
  const items: IngestedFeedItem[] = [];
  const rssMatches = [...xml.matchAll(/<item\b[\s\S]*?>([\s\S]*?)<\/item>/gi)];
  const atomMatches = rssMatches.length === 0 ? [...xml.matchAll(/<entry\b[\s\S]*?>([\s\S]*?)<\/entry>/gi)] : [];

  const blocks = (rssMatches.length > 0 ? rssMatches : atomMatches).slice(0, 8);
  for (const match of blocks) {
    const body = match[1] || "";
    const title = extractTag(body, "title");
    if (!title || title.length < 6) continue;
    const rawLink = rssMatches.length > 0 ? extractTag(body, "link") : extractAtomLink(body);
    const description =
      extractTag(body, "description") ||
      extractTag(body, "summary") ||
      extractTag(body, "content") ||
      title;
    const pubRaw = extractTag(body, "pubDate") || extractTag(body, "published") || extractTag(body, "updated");
    const parsedDate = pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? new Date(pubRaw).toISOString() : new Date().toISOString();

    items.push({
      id: `feed-${crypto.randomUUID().slice(0, 8)}`,
      sourceName,
      title: title.slice(0, 180),
      description: description.slice(0, 320),
      sourceUrl: rawLink && isSafePublicHttpUrl(rawLink) ? rawLink : "https://nationpathindia.com",
      priorityScore: Math.min(99, Math.max(60, priorityWeight * 9)),
      trendingScore: Math.min(95, Math.max(55, priorityWeight * 8 + 10)),
      status: "pending",
      publishedAt: parsedDate,
    });
  }
  return items;
}

export async function syncRssSources(
  sources: NewsSource[],
  existingFeeds: IngestedFeedItem[]
): Promise<{
  added: IngestedFeedItem[];
  checkedCount: number;
  failedSources: Array<{ name: string; reason: string }>;
}> {
  const active = sources.filter((s) => s.isActive && isSafePublicHttpUrl(s.rssUrl));
  const seenTitles = new Set(existingFeeds.map((f) => f.title.trim().toLowerCase()));
  const added: IngestedFeedItem[] = [];
  const failedSources: Array<{ name: string; reason: string }> = [];

  await Promise.all(
    active.map(async (src) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(src.rssUrl, {
          headers: {
            "User-Agent": "NationPathIndiaNewsbot/1.0 (+https://nationpathindia.com)",
            Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          failedSources.push({ name: src.name, reason: `HTTP ${res.status}` });
          return;
        }
        const xml = await res.text();
        const parsed = parseRssOrAtomXml(xml, src.name, src.priorityWeight);
        for (const item of parsed) {
          const norm = item.title.trim().toLowerCase();
          if (!seenTitles.has(norm)) {
            seenTitles.add(norm);
            added.push(item);
          }
        }
      } catch (err) {
        failedSources.push({
          name: src.name,
          reason: err instanceof Error ? err.message : "Network timeout",
        });
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  return { added, checkedCount: active.length, failedSources };
}

export function recalculateElectionTallies(
  election: ElectionRecord,
  partiesCatalog: ElectionParty[]
): void {
  if (!election.results.length) return;
  const partyStats = new Map<string, { won: number; leading: number; votes: number }>();
  let totalVotes = 0;

  for (const r of election.results) {
    totalVotes += Math.max(0, r.votes || 0);
    const cur = partyStats.get(r.partyCode) || { won: 0, leading: 0, votes: 0 };
    if (r.resultStatus === "won") cur.won += 1;
    else if (r.resultStatus === "leading") cur.leading += 1;
    cur.votes += Math.max(0, r.votes || 0);
    partyStats.set(r.partyCode, cur);
  }

  for (const tally of election.partyTallies) {
    const stat = partyStats.get(tally.partyCode);
    if (stat) {
      tally.won = Math.max(tally.won, stat.won);
      tally.leading = election.status === "completed" ? 0 : Math.max(tally.leading, stat.leading);
      if (totalVotes > 0 && stat.votes > 0 && tally.voteSharePct === 0) {
        tally.voteSharePct = Number(((stat.votes / totalVotes) * 100).toFixed(2));
      }
    }
  }

  for (const [partyCode, stat] of partyStats.entries()) {
    if (!election.partyTallies.some((t) => t.partyCode === partyCode)) {
      const catParty = partiesCatalog.find((p) => p.code === partyCode);
      election.partyTallies.push({
        partyCode,
        partyName: catParty?.name || partyCode,
        alliance: catParty?.alliance || "Others",
        colorHex: catParty?.colorHex || "#64748B",
        won: stat.won,
        leading: stat.leading,
        voteSharePct: totalVotes > 0 ? Number(((stat.votes / totalVotes) * 100).toFixed(2)) : 0,
      });
    }
  }
}

export async function syncElectionFromFeed(
  election: ElectionRecord,
  partiesCatalog: ElectionParty[]
): Promise<{ mode: "external_feed" | "automated_tick"; updatedRows: number; error?: string }> {
  if (election.feedUrl && isSafePublicHttpUrl(election.feedUrl)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(election.feedUrl, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { mode: "external_feed", updatedRows: 0, error: `Feed returned HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        turnoutPct?: number;
        results?: Partial<ElectionResultRow>[];
      };
      let updatedRows = 0;
      if (typeof data.turnoutPct === "number" && data.turnoutPct >= 0 && data.turnoutPct <= 100) {
        election.turnoutPct = data.turnoutPct;
      }
      if (Array.isArray(data.results)) {
        for (const incoming of data.results) {
          if (!incoming.constituencyCode || !incoming.candidateName || !incoming.partyCode) continue;
          const existing = election.results.find(
            (r) => r.constituencyCode === incoming.constituencyCode
          );
          if (existing?.isManuallyLocked) continue;
          if (existing) {
            Object.assign(existing, {
              candidateName: String(incoming.candidateName),
              partyCode: String(incoming.partyCode),
              alliance: incoming.alliance || existing.alliance,
              votes: Number(incoming.votes ?? existing.votes),
              voteSharePct: Number(incoming.voteSharePct ?? existing.voteSharePct),
              runnerUpName: String(incoming.runnerUpName ?? existing.runnerUpName),
              runnerUpParty: String(incoming.runnerUpParty ?? existing.runnerUpParty),
              margin: Number(incoming.margin ?? existing.margin),
              resultStatus: incoming.resultStatus || existing.resultStatus,
            });
            updatedRows += 1;
          } else {
            election.results.unshift({
              id: `res-${crypto.randomUUID().slice(0, 8)}`,
              electionId: election.id,
              constituencyName: String(incoming.constituencyName || incoming.constituencyCode),
              constituencyCode: String(incoming.constituencyCode),
              state: String(incoming.state || election.state),
              reservedCategory: (incoming.reservedCategory as "GEN" | "SC" | "ST") || "GEN",
              candidateName: String(incoming.candidateName),
              partyCode: String(incoming.partyCode),
              alliance: (incoming.alliance as "NDA" | "INDIA" | "Others") || "Others",
              votes: Number(incoming.votes || 0),
              voteSharePct: Number(incoming.voteSharePct || 50),
              runnerUpName: String(incoming.runnerUpName || "Runner Up"),
              runnerUpParty: String(incoming.runnerUpParty || "OTH"),
              margin: Number(incoming.margin || 0),
              resultStatus: (incoming.resultStatus as "won" | "leading" | "trailing") || "leading",
            });
            updatedRows += 1;
          }
        }
      }
      recalculateElectionTallies(election, partiesCatalog);
      election.lastSyncedAt = new Date().toISOString();
      return { mode: "external_feed", updatedRows };
    } catch (err) {
      return {
        mode: "external_feed",
        updatedRows: 0,
        error: err instanceof Error ? err.message : "Failed fetching external election feed.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  let updatedRows = 0;
  for (const r of election.results) {
    if (!r.isManuallyLocked && r.resultStatus === "leading") {
      r.votes += 1420;
      r.margin += 380;
      updatedRows += 1;
    }
  }
  recalculateElectionTallies(election, partiesCatalog);
  election.lastSyncedAt = new Date().toISOString();
  return { mode: "automated_tick", updatedRows };
}
