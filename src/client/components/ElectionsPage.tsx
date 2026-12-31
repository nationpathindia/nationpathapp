import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { DynamicAdSlot } from "./AdSlotRenderer";
import {
  BarChart2,
  Bookmark,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image,
  Lock,
  Map as MapIcon,
  Radio,
  Search,
  Users,
  Vote,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { Breadcrumbs } from "./Breadcrumbs";
import { ElectionMap } from "./elections/ElectionMap";
import type { ElectionConstituencyResult, ElectionRecord } from "../../shared/types";

type ElectionScope = "all" | "live_upcoming" | "lok_sabha" | "vidhan_sabha";
type AllianceFilter = "All" | "NDA" | "INDIA" | "Others";

interface CandidateEntry {
  id: string;
  candidateName: string;
  partyCode: string;
  partyName: string;
  alliance: string;
  votes: number;
  voteSharePct: number;
  resultStatus: string;
  rank: number;
}

const PAGE_SIZE = 24;

export function ElectionsPage() {
  const { pinnedConstituencies, togglePinConstituency } = useApp();
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("lok-sabha-2024");
  const [scope, setScope] = useState<ElectionScope>("all");
  const [stateFilter, setStateFilter] = useState<string>("All");
  const [allianceFilter, setAllianceFilter] = useState<AllianceFilter>("All");
  const [query, setQuery] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [loadingDetailSlug, setLoadingDetailSlug] = useState<string | null>(null);
  const [pinnedServerRows, setPinnedServerRows] = useState<
    Array<ElectionConstituencyResult & { electionSlug: string }>
  >([]);

  // Candidate Drilldown Modal state
  const [activeConstituency, setActiveConstituency] = useState<ElectionConstituencyResult | null>(null);
  const [candidates, setCandidates] = useState<CandidateEntry[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState<boolean>(false);

  // Load election summaries only (metadata, tallies and row counts). Full
  // results arrive lazily per selected election so the hub does not transfer
  // every cycle's result set.
  const loadElections = async () => {
    const res = await fetch("/api/elections?summary=1");
    if (res.ok) {
      const json = await res.json();
      setElections((json.elections || []).map((e: ElectionRecord) => ({
        ...e,
        results: Array.isArray(e.results) ? e.results : [],
      })));
    }
  };

  useEffect(() => {
    loadElections();
  }, []);

  const scopedElections = useMemo(() => {
    return elections.filter((el) => {
      if (scope === "live_upcoming") return el.status === "live" || el.status === "upcoming";
      if (scope === "lok_sabha") return el.electionType === "lok_sabha";
      if (scope === "vidhan_sabha") return el.electionType === "vidhan_sabha";
      return true;
    });
  }, [elections, scope]);

  const current =
    scopedElections.find((e) => e.slug === selectedSlug) ||
    scopedElections[0] ||
    elections.find((e) => e.slug === selectedSlug) ||
    elections[0];

  useEffect(() => {
    setPage(1);
  }, [selectedSlug, stateFilter, allianceFilter, query, scope]);

  const detailAttemptedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const slug = current?.slug;
    if (!slug || detailAttemptedRef.current.has(slug)) return;
    const el = elections.find((e) => e.slug === slug);
    if (!el) return;
    detailAttemptedRef.current.add(slug);
    if (el.results.length > 0) return;
    let cancelled = false;
    let completed = false;
    setLoadingDetailSlug(slug);
    fetch(`/api/elections?election=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        setLoadingDetailSlug((prev) => (prev === slug ? null : prev));
        if (cancelled) return;
        const detail = Array.isArray(json?.elections) ? json.elections[0] : undefined;
        if (detail && Array.isArray(detail.results)) {
          completed = true;
          setElections((prev) =>
            prev.map((e) =>
              e.slug === slug
                ? {
                    ...e,
                    results: detail.results,
                    resultsCount: detail.results.length,
                    partyTallies: detail.partyTallies || e.partyTallies,
                    constituencies: detail.constituencies || e.constituencies,
                  }
                : e
            )
          );
        } else {
          // Failed/empty response: allow a later selection to retry.
          detailAttemptedRef.current.delete(slug);
        }
      })
      .catch(() => {
        setLoadingDetailSlug((prev) => (prev === slug ? null : prev));
        detailAttemptedRef.current.delete(slug);
      });
    return () => {
      cancelled = true;
      if (!completed) {
        // Rapid switch A→B→A: the cancelled A fetch must not permanently
        // block A's results — un-mark so returning to A refetches.
        detailAttemptedRef.current.delete(slug);
        setLoadingDetailSlug((prev) => (prev === slug ? null : prev));
      }
    };
  }, [current?.slug, elections]);

  // Watchlist rows are fetched by pinned codes only (all cycles), so pins
  // from elections the user hasn't opened still show — the pre-summary
  // behaviour — without transferring every election's full results.
  useEffect(() => {
    if (pinnedConstituencies.length === 0) {
      setPinnedServerRows([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/elections/pinned?codes=${encodeURIComponent(pinnedConstituencies.join(","))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        if (Array.isArray(json?.results)) setPinnedServerRows(json.results);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pinnedConstituencies]);

  const openCandidatesModal = async (row: ElectionConstituencyResult) => {
    if (!current) return;
    setActiveConstituency(row);
    setCandidates([]);
    setLoadingCandidates(true);
    try {
      const res = await fetch(
        `/api/elections/${encodeURIComponent(current.slug)}/candidates?constituencyCode=${encodeURIComponent(
          row.constituencyCode
        )}`
      );
      if (res.ok) {
        const json = await res.json();
        setCandidates(Array.isArray(json.candidates) ? json.candidates : []);
      }
    } catch {
      setCandidates([]);
    } finally {
      setLoadingCandidates(false);
    }
  };

  const allianceTotals = {
    NDA: (current?.partyTallies || [])
      .filter((p) => p.alliance === "NDA")
      .reduce((acc, p) => acc + p.won + p.leading, 0),
    INDIA: (current?.partyTallies || [])
      .filter((p) => p.alliance === "INDIA")
      .reduce((acc, p) => acc + p.won + p.leading, 0),
    Others: (current?.partyTallies || [])
      .filter((p) => p.alliance === "Others")
      .reduce((acc, p) => acc + p.won + p.leading, 0),
  };

  const uniqueStates = [
    "All",
    ...Array.from(new Set((current?.constituencies || []).map((c) => c.state))).sort(),
  ];

  const resultsByCode = useMemo(() => {
    const map = new Map<string, ElectionResultRow>();
    (current?.results || []).forEach((r) => map.set(r.constituencyCode, r));
    return map;
  }, [current?.results]);

  type ConstituencyWithResult = {
    constituencyCode: string;
    constituencyName: string;
    state: string;
    reservedCategory: "GEN" | "SC" | "ST";
    electorateCount?: number;
    turnoutPct?: number;
    candidateName: string;
    partyCode: string;
    alliance: string;
    votes: number;
    voteSharePct: number;
    runnerUpName: string;
    runnerUpParty: string;
    margin: number;
    resultStatus: "won" | "leading" | "trailing" | "unavailable";
    isManuallyLocked?: boolean;
    hasResults: boolean;
  };

  const constituencyList = useMemo<ConstituencyWithResult[]>(() => {
    return (current?.constituencies || []).map((c) => {
      const result = resultsByCode.get(c.constituencyCode);
      return {
        constituencyCode: c.constituencyCode,
        constituencyName: c.constituencyName,
        state: c.state,
        reservedCategory: c.reservedCategory,
        electorateCount: c.electorateCount,
        turnoutPct: c.turnoutPct,
        candidateName: result?.candidateName || "Results not available",
        partyCode: result?.partyCode || "—",
        alliance: result?.alliance || "Others",
        votes: result?.votes || 0,
        voteSharePct: result?.voteSharePct || 0,
        runnerUpName: result?.runnerUpName || "—",
        runnerUpParty: result?.runnerUpParty || "—",
        margin: result?.margin || 0,
        resultStatus: result?.resultStatus || "unavailable",
        isManuallyLocked: c.isManuallyLocked || result?.isManuallyLocked,
        hasResults: !!result,
      };
    });
  }, [current?.constituencies, resultsByCode]);

  const filteredResults = constituencyList.filter((r) => {
    const matchesState = stateFilter === "All" || r.state === stateFilter;
    const matchesAlliance = allianceFilter === "All" || r.alliance === allianceFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      r.constituencyName.toLowerCase().includes(q) ||
      r.candidateName.toLowerCase().includes(q) ||
      r.partyCode.toLowerCase().includes(q) ||
      r.constituencyCode.toLowerCase().includes(q) ||
      r.state.toLowerCase().includes(q);
    return matchesState && matchesAlliance && matchesQuery;
  });

  if (!current) {
    return (
      <main className="news-container py-12">
        <div className="h-64 bg-[#E7DFD2]/50 rounded-xl animate-pulse" />
      </main>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedResults = filteredResults.slice(startIdx, startIdx + PAGE_SIZE);

  const loadedPinnedRows = elections
    .flatMap((e) => e.results)
    .filter((r) => pinnedConstituencies.includes(r.constituencyCode));
  const pinnedRows: ElectionConstituencyResult[] = [
    ...pinnedServerRows,
    ...loadedPinnedRows.filter((r) => !pinnedServerRows.some((s) => s.id === r.id)),
  ];

  const scopeOptions: { id: ElectionScope; label: string }[] = [
    { id: "all", label: "All Cycles" },
    { id: "live_upcoming", label: "Live & Upcoming" },
    { id: "lok_sabha", label: "Lok Sabha Archive" },
    { id: "vidhan_sabha", label: "State Assemblies" },
  ];

  return (
    <main className="news-container py-10 space-y-8">
      {/* EL01 HEADER / EL-M01 MOBILE TOP */}
      <DynamicAdSlot code="EL01" section="election" pagePath="/elections" className="hidden md:flex justify-center" />
      <DynamicAdSlot code="EL-M01" section="election" pagePath="/elections" className="md:hidden flex justify-center" />

      {/* HEADER & SCOPE FILTERS */}
      <header className="border-b border-[#E7DFD2] pb-6 space-y-5">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Elections" }]} />
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#EA661B]">
              <Vote size={16} />
              <span>Indian Election Intelligence & Automation</span>
            </div>
            <h1 className="news-display mt-2">{current.name}</h1>
            <p className="text-sm text-[#5f6368] mt-1">
              {current.state} · {current.totalSeats} Total Seats · Majority Mark: {current.majorityMark}
              {current.turnoutPct > 0 ? ` · Turnout: ${current.turnoutPct}%` : ""}
              {current.constituencies?.length > 0 ? ` · ${current.constituencies.length.toLocaleString("en-IN")} Constituencies${current.results?.length > 0 ? ` (${current.results.length} with results)` : ""}` : ""}
            </p>
          </div>

          {/* Scope Tabs */}
          <div className="flex flex-wrap gap-2">
            {scopeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setScope(opt.id);
                  setStateFilter("All");
                  setAllianceFilter("All");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  scope === opt.id
                    ? "bg-[#EA661B] text-white border-[#EA661B]"
                    : "bg-[#FAF7F1] text-[#5f6368] border-[#E7DFD2] hover:border-[#EA661B] hover:text-[#111111]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Additional Election Tools */}
          <div className="flex flex-wrap gap-2">
            <a
              href="/elections/compare"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#163C80] transition flex items-center gap-1.5"
            >
              <BarChart2 className="w-4 h-4" />
              <span>Compare</span>
            </a>
            <a
              href="/elections/lifecycle"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#163C80] transition flex items-center gap-1.5"
            >
              <Calendar className="w-4 h-4" />
              <span>Lifecycle</span>
            </a>
            <a
              href="/elections/history"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#163C80] transition flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4" />
              <span>History</span>
            </a>
            <a
              href="/elections/posters"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#163C80] transition flex items-center gap-1.5"
            >
              <Image className="w-4 h-4" />
              <span>Posters</span>
            </a>
          </div>
        </div>

        {/* Election Cycle Selector */}
        <div className="flex flex-wrap gap-2">
          {(scopedElections.length > 0 ? scopedElections : elections).map((el) => (
            <button
              key={el.id}
              type="button"
              onClick={() => {
                setSelectedSlug(el.slug);
                setStateFilter("All");
                setAllianceFilter("All");
                setQuery("");
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                el.slug === current.slug
                  ? "bg-[#163C80] text-white border-[#163C80]"
                  : "bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80]"
              }`}
            >
              {el.status === "live" && <Radio size={12} className="text-[#E11D48] animate-pulse" />}
              {el.status === "upcoming" && <CalendarClock size={12} className="text-[#EA661B]" />}
              <span>{el.electionType === "lok_sabha" ? `LS ${el.year}` : `${el.state} ${el.year}`}</span>
              {el.status === "upcoming" && (
                <span className="ml-1 text-[10px] uppercase tracking-wider opacity-80">Watch</span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* UPCOMING WATCH BANNER */}
      {current.status === "upcoming" && (
        <section className="rounded-xl border border-[#EA661B]/35 bg-gradient-to-r from-[#FFF6EF] to-[#FAF7F1] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CalendarClock size={22} className="text-[#EA661B] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#EA661B]">
                Scheduled Election Watch · {current.year}
              </p>
              <h2 className="text-lg font-bold text-[#111111] mt-0.5">
                {current.name} — Live Constituency Feed & Party Tallies Ready
              </h2>
              <p className="text-xs text-[#5f6368] mt-1 max-w-2xl leading-relaxed">
                This upcoming cycle is pre-configured with {current.totalSeats} seats and a {current.majorityMark}-seat
                majority threshold. Live ECI counting tallies and seat-by-seat candidate breakdowns activate
                automatically on counting day.
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-white border border-[#E7DFD2] text-xs font-semibold text-[#163C80] shrink-0">
            {current.automationEnabled ? "Auto-Sync Armed" : "Standby"}
          </span>
        </section>
      )}

      {/* EL02 BILLBOARD & EL03 RESULTS TOP */}
      <DynamicAdSlot code="EL02" section="election" pagePath="/elections" className="hidden md:flex justify-center" />
      <DynamicAdSlot code="EL03" section="election" pagePath="/elections" className="hidden md:flex justify-center" />

      {/* ALLIANCE MAJORITY GAUGE */}
      <section className="news-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="news-section-title">Alliance Seat Tally & Majority Gauge</h2>
            <p className="text-xs text-[#5f6368]">
              Last synced: {new Date(current.lastSyncedAt).toLocaleString("en-IN")} ·{" "}
              {current.automationEnabled ? "Automated Feed Ready" : "Verified Historical Archive"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                current.dataConfidence === "projected"
                  ? "bg-amber-50 border-amber-300 text-amber-800"
                  : "bg-emerald-50 border-emerald-300 text-emerald-800"
              }`}
            >
              {current.dataConfidence === "projected"
                ? "Projected / Automated Trend"
                : "Official / Verified Count"}
            </span>
            <span className="font-mono text-sm font-bold text-[#163C80] tabular-nums">
              Majority: {current.majorityMark} / {current.totalSeats}
            </span>
          </div>
        </div>

        {/* Stacked Progress Bar */}
        <div className="relative h-6 w-full rounded-lg overflow-hidden bg-[#F3F1EA] flex">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, (allianceTotals.NDA / Math.max(1, current.totalSeats)) * 100)}%` }}
            transition={{ duration: 0.65, ease: "easeOut" }}
            className="bg-[#EA661B] h-full"
            title={`NDA: ${allianceTotals.NDA}`}
          />
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, (allianceTotals.INDIA / Math.max(1, current.totalSeats)) * 100)}%` }}
            transition={{ duration: 0.65, ease: "easeOut", delay: 0.08 }}
            className="bg-[#19AAED] h-full"
            title={`INDIA: ${allianceTotals.INDIA}`}
          />
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, (allianceTotals.Others / Math.max(1, current.totalSeats)) * 100)}%` }}
            transition={{ duration: 0.65, ease: "easeOut", delay: 0.16 }}
            className="bg-[#64748B] h-full"
            title={`Others: ${allianceTotals.Others}`}
          />
          <div
            style={{ left: `${Math.min(99, (current.majorityMark / Math.max(1, current.totalSeats)) * 100)}%` }}
            className="absolute inset-y-0 w-0.5 bg-[#111111]"
          />
        </div>

        <div className="grid grid-cols-3 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-[#FAF7F1] border border-[#E7DFD2]">
            <span className="text-xs font-semibold text-[#EA661B] block">NDA Alliance</span>
            <span className="font-mono text-2xl font-bold tabular-nums">{allianceTotals.NDA}</span>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF7F1] border border-[#E7DFD2]">
            <span className="text-xs font-semibold text-[#0284C7] block">INDIA Alliance</span>
            <span className="font-mono text-2xl font-bold tabular-nums">{allianceTotals.INDIA}</span>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF7F1] border border-[#E7DFD2]">
            <span className="text-xs font-semibold text-[#64748B] block">Others</span>
            <span className="font-mono text-2xl font-bold tabular-nums">{allianceTotals.Others}</span>
          </div>
        </div>
      </section>

      {/* CONSTITUENCY MAP */}
      <section className="news-card p-6 sm:p-8 border border-[#E7DFD2]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="news-section-title flex items-center gap-2">
            <MapIcon className="w-5 h-5 text-[#163C80]" />
            Constituency Map — {current.name}
          </h2>
        </div>
        <div className="min-h-[640px] w-full rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] overflow-hidden">
          <ElectionMap
            election={current}
            constituencies={current.constituencies || []}
            results={current.results || []}
            onConstituencySelect={() => {}}
            className="w-full h-full"
          />
        </div>
      </section>

      {/* EL04 BETWEEN CONTENT / EL-M02 MOBILE FEED */}
      <DynamicAdSlot code="EL04" section="election" pagePath="/elections" className="hidden md:flex justify-center" />
      <DynamicAdSlot code="EL-M02" section="election" pagePath="/elections" className="md:hidden flex justify-center" />

      {/* PARTY TALLY TABLE & PINNED WATCHLIST */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-8 news-card p-6 space-y-4">
          <h2 className="news-section-title">Party-Wise Seats & Vote Share</h2>
          {current.partyTallies.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#FAF7F1] border border-[#E7DFD2] text-sm text-[#5f6368]">
              Party-wise seat tallies for this election cycle will populate as nominations and counting begin.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E7DFD2] text-left text-xs uppercase text-[#5f6368]">
                    <th className="py-2.5 pr-4">Party</th>
                    <th className="py-2.5 px-3">Alliance</th>
                    <th className="py-2.5 px-3 text-right">Won</th>
                    <th className="py-2.5 px-3 text-right">Leading</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 pl-3 text-right">Vote %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7DFD2]">
                  {current.partyTallies.map((p) => (
                    <tr key={p.partyCode} className="hover:bg-[#FAF7F1]">
                      <td className="py-3 pr-4 font-semibold flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: p.colorHex }}
                        />
                        <a
                          href={`/elections/${encodeURIComponent(current.slug)}/party/${encodeURIComponent(p.partyCode)}`}
                          className="text-[#163C80] hover:underline"
                        >
                          {p.partyName} ({p.partyCode})
                        </a>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#5f6368]">{p.alliance}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{p.won}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#EA661B]">
                        {p.leading}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                        {p.won + p.leading}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#5f6368]">
                        {p.voteSharePct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="lg:col-span-4 space-y-6">
          <DynamicAdSlot code="EL05" section="election" pagePath="/elections" className="hidden lg:flex justify-center" />

          <div className="news-card p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#163C80]">
              <Bookmark size={15} />
              <span>Pinned Constituency Watchlist</span>
            </div>
            {pinnedRows.length === 0 ? (
              <p className="text-xs text-[#5f6368]">Pin any constituency below to track it here.</p>
            ) : (
              <div className="space-y-3">
                {pinnedRows.map((row) => (
                  <div
                    key={`${row.id}-pin`}
                    className="p-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#111111]">{row.constituencyName}</span>
                      <span className="font-mono font-semibold text-[#163C80]">{row.partyCode}</span>
                    </div>
                    <p className="text-xs text-[#5f6368]">
                      {row.candidateName} · Margin {row.margin.toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DynamicAdSlot code="EL06" section="election" pagePath="/elections" className="hidden lg:flex justify-center" />
        </aside>
      </div>

      {/* EL07 ANALYSIS / CONSTITUENCY TOP */}
      <DynamicAdSlot code="EL07" section="election" pagePath="/elections" className="hidden md:flex justify-center" />

      {/* CONSTITUENCY RESULTS EXPLORER */}
      <section className="news-card p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="news-section-title">Constituency-Level Results</h2>
            <p className="text-xs text-[#5f6368] mt-0.5">
              {filteredResults.length > 0
                ? `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filteredResults.length)} of ${filteredResults.length.toLocaleString("en-IN")} constituencies`
                : "No constituencies match current filters"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-[#8b8f97]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search seat, code, or candidate..."
                className="pl-8 pr-3 py-2 rounded-lg border border-[#E7DFD2] text-xs bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
              />
            </div>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="Filter by State"
              className="px-3 py-2 rounded-lg border border-[#E7DFD2] text-xs bg-[#FAF7F1]"
            >
              {uniqueStates.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <select
              value={allianceFilter}
              onChange={(e) => setAllianceFilter(e.target.value as AllianceFilter)}
              aria-label="Filter by Alliance"
              className="px-3 py-2 rounded-lg border border-[#E7DFD2] text-xs bg-[#FAF7F1]"
            >
              <option value="All">All Alliances</option>
              <option value="NDA">NDA</option>
              <option value="INDIA">INDIA</option>
              <option value="Others">Others</option>
            </select>
          </div>
        </div>

        {paginatedResults.length === 0 ? (
          loadingDetailSlug === current.slug ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Loading constituency results">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-36 rounded-xl bg-[#E7DFD2]/50 animate-pulse" />
              ))}
            </div>
          ) : (
          <div className="p-8 rounded-xl border border-dashed border-[#E7DFD2] bg-[#FAF7F1] text-center text-sm text-[#5f6368]">
            {current.status === "upcoming"
              ? "Constituency schedules and candidate lists will appear once the Election Commission notifies nominations."
              : "No constituency records match your search filters. Try resetting State or Alliance."}
          </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {paginatedResults.map((row) => {
              const isPinned = pinnedConstituencies.includes(row.constituencyCode);
              return (
                <div
                  key={row.id}
                  className="p-5 rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#5f6368]">
                        <span>{row.state}</span>
                        <span>·</span>
                        <span className="font-mono">{row.constituencyCode}</span>
                        {row.isManuallyLocked && (
                          <span className="inline-flex items-center gap-1 text-[#163C80] font-semibold">
                            <Lock size={11} /> Verified Lock
                          </span>
                        )}
                      </div>
                      <a
                        href={`/elections/${encodeURIComponent(current.slug)}/constituency/${encodeURIComponent(row.constituencyCode)}`}
                        className="font-semibold text-base text-[#163C80] hover:underline mt-0.5 block"
                      >
                        {row.constituencyName}
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => togglePinConstituency(row.constituencyCode)}
                      className={`p-1.5 rounded-lg border text-xs ${
                        isPinned
                          ? "bg-[#163C80] text-white border-[#163C80]"
                          : "bg-white text-[#5f6368] border-[#E7DFD2]"
                      }`}
                      title={isPinned ? "Unpin Constituency" : "Pin Constituency"}
                    >
                      <Bookmark size={14} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E7DFD2] pt-3 text-sm gap-3">
                    <div className="min-w-0">
                      {row.hasResults ? (
                        <a
                          href={`/elections/${encodeURIComponent(current.slug)}/candidate/${encodeURIComponent(row.candidateName)}/${encodeURIComponent(row.partyCode)}/${encodeURIComponent(row.constituencyCode)}/${encodeURIComponent(row.state)}`}
                          className="font-semibold text-[#111111] truncate hover:underline"
                        >
                          {row.candidateName}
                        </a>
                      ) : (
                        <p className="font-semibold text-[#111111] truncate">{row.candidateName}</p>
                      )}
                      <p className="text-xs text-[#5f6368] truncate">
                        {row.partyCode} ({row.alliance}) · vs {row.runnerUpName} ({row.runnerUpParty})
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-flex items-center gap-1 text-xs font-bold uppercase text-[#15803D]">
                        <CheckCircle2 size={12} /> {row.resultStatus}
                      </span>
                      <p className="font-mono text-xs text-[#111111] tabular-nums">
                        +{row.margin.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-mono text-[#5f6368]">
                      Votes: {row.votes.toLocaleString("en-IN")} ({row.voteSharePct.toFixed(1)}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => openCandidatesModal(row)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#163C80] hover:text-[#EA661B] transition"
                    >
                      <Users size={13} />
                      <span>View All Candidates</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E7DFD2]">
            <span className="text-xs text-[#5f6368] font-mono">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 hover:border-[#163C80]"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 hover:border-[#163C80]"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* CANDIDATES DRILLDOWN MODAL */}
      <AnimatePresence>
        {activeConstituency && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setActiveConstituency(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-[#E7DFD2] shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-4 border-b border-[#E7DFD2] bg-[#FAF7F1] flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#EA661B] font-bold">
                    {activeConstituency.state} · {activeConstituency.constituencyCode}
                  </p>
                  <h3 className="text-lg font-bold text-[#111111]">
                    {activeConstituency.constituencyName} — Contesting Candidates
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveConstituency(null)}
                  className="p-1.5 rounded-lg border border-[#E7DFD2] bg-white text-[#5f6368] hover:text-[#111111]"
                  aria-label="Close candidates modal"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1">
                {loadingCandidates ? (
                  <div className="space-y-3">
                    <div className="h-10 rounded-lg bg-[#FAF7F1] animate-pulse" />
                    <div className="h-10 rounded-lg bg-[#FAF7F1] animate-pulse" />
                    <div className="h-10 rounded-lg bg-[#FAF7F1] animate-pulse" />
                  </div>
                ) : candidates.length === 0 ? (
                  <p className="text-sm text-[#5f6368]">
                    Full candidate roster is unavailable for this seat. No verified election result data exists for {activeConstituency.constituencyName} ({activeConstituency.constituencyCode}) in the {current.name}. Visit the <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="text-[#163C80] hover:underline">Election Commission of India</a> for official records.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#E7DFD2] text-left text-[11px] uppercase text-[#5f6368]">
                          <th className="py-2 pr-2">#</th>
                          <th className="py-2 pr-3">Candidate</th>
                          <th className="py-2 px-2">Party</th>
                          <th className="py-2 px-2 text-right">Votes</th>
                          <th className="py-2 pl-2 text-right">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7DFD2]">
                        {candidates.map((cand) => (
                          <tr
                            key={cand.id}
                            className={cand.rank === 1 ? "bg-emerald-50/60 font-semibold" : "hover:bg-[#FAF7F1]"}
                          >
                            <td className="py-2.5 pr-2 font-mono text-[#5f6368]">{cand.rank}</td>
                            <td className="py-2.5 pr-3">
                              <div className="text-[#111111]">{cand.candidateName}</div>
                              {cand.rank === 1 && (
                                <span className="text-[10px] uppercase font-bold text-[#15803D]">
                                  {cand.resultStatus || "WON"}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-xs text-[#5f6368]">
                              {cand.partyCode} <span className="opacity-70">({cand.alliance})</span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                              {cand.votes.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-[#5f6368]">
                              {cand.voteSharePct > 0 ? `${cand.voteSharePct.toFixed(2)}%` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EL08 BOTTOM / EL-M03 MOBILE BOTTOM */}
      <DynamicAdSlot code="EL08" section="election" pagePath="/elections" className="hidden md:flex justify-center pt-2" />
      <DynamicAdSlot code="EL-M03" section="election" pagePath="/elections" className="md:hidden flex justify-center pt-2" />
    </main>
  );
}
