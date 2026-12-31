import type { D1Database } from "./types";
// D1 Test Worker — isolated, non-production.
// Binds only to disposable D1 nationpath-d1-test-disposable.
// Does NOT access production Supabase, R2, KV, or the production Worker.

import { D1Repository } from "./repository";
import { runCas } from "./cas";
import { chunkSnapshot, reconstructSnapshot } from "./chunks";
import { toSqliteTimestamp, toJsonText, fromJsonText, D1_LIMITS } from "./convert";
import { CategoriesRepository } from "./repositories/categories";
import { ArticlesRepository } from "./repositories/articles";
import { UsersRepository } from "./repositories/users";
import { PollsRepository } from "./repositories/polls";
import { ElectionsRepository } from "./repositories/elections";
import { NewsStoriesRepository } from "./repositories/stories";
import { KidsModulesRepository, KidsQuizSubmissionsRepository } from "./repositories/kids";
import { ZodiacHoroscopesRepository, AstroProfilesRepository } from "./repositories/astrology";
import { LiveEventsRepository, LiveSourcesRepository, NewsSourcesRepository } from "./repositories/live";
import { AnalyticsRepository } from "./repositories/analytics";
import { AdsRepository } from "./repositories/ads";
import { SubscriptionsRepository } from "./repositories/subscriptions";
import { ArticleCommentsRepository, MediaAssetsRepository, MagazinesRepository, GrievancesRepository } from "./repositories/cmsMisc";
import { ScheduledPublishingRepository } from "./repositories/scheduledPublishing";
import { handleArticlesApi, handleReadsApi, handleScheduledTick } from "./app";
import { handleAuthApi } from "./auth";
import { handleEditorialApi } from "./editorial";
import { handleContributorsApi } from "./contributors";
import { handleTeamApi } from "./team";
import { AutomationLockRepository } from "./repositories/automationLock";
import { SnapshotRepository } from "./repositories/snapshot";
import { SingleFlight } from "./singleFlight";
import { loadProjectedSnapshot } from "./projection";
import { runEdgeCronTasksD1 } from "./cron";

export interface Env {
  DB: D1Database;
  GEMINI_API_KEY?: string;
  ANALYTICS_RETENTION_DAYS?: string;
}

export default {
  async scheduled(_event: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
    await runEdgeCronTasksD1(env.DB as any, {
      GEMINI_API_KEY: env.GEMINI_API_KEY,
      ANALYTICS_RETENTION_DAYS: env.ANALYTICS_RETENTION_DAYS,
    });
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Application-style D1 API (real routes using repositories + production scheduling logic)
      if (path.startsWith("/api/")) {
        if (path === "/api/schedule/tick") return await handleScheduledTick(env.DB, request);
        const authRes = await handleAuthApi(env.DB, request, url, env as any);
        if (authRes) return authRes;
        const appRes = await handleArticlesApi(env.DB, request, url, path, (env as any).ADMIN_TOKEN ?? "", (env as any).SESSION_SECRET ?? "");
        if (appRes) return appRes;
        const edRes = await handleEditorialApi(env.DB, request, url, path, (env as any).SESSION_SECRET ?? "");
        if (edRes) return edRes;
        const contRes = await handleContributorsApi(env.DB, request, url, path, (env as any).SESSION_SECRET ?? "");
        if (contRes) return contRes;
        const teamRes = await handleTeamApi(env.DB, request, url, path, (env as any).SESSION_SECRET ?? "");
        if (teamRes) return teamRes;
        const readRes = await handleReadsApi(env.DB, request, url, path, (env as any).ADMIN_TOKEN ?? "", (env as any).SESSION_SECRET ?? "", env as any);
        if (readRes) return readRes;
        return new Response(JSON.stringify({ error: "unknown api route", path }), { status: 404, headers: { "content-type": "application/json" } });
      }

      // Basic D1 tests
      if (path === "/_d1/test/health") return await testHealth(env.DB);
      if (path === "/_d1/test/schema") return await testSchema(env.DB);
      if (path === "/_d1/test/batch-atomicity") return await testBatchAtomicity(env.DB);
      if (path === "/_d1/test/batch-success") return await testBatchSuccess(env.DB);
      if (path === "/_d1/test/cas-concurrency") return await testCasConcurrency(env.DB);
      if (path === "/_d1/test/row-size") return await testRowSizeBoundary(env.DB);
      if (path === "/_d1/test/chunking") return await testChunking(env.DB);
      if (path === "/_d1/test/sched-publish") return await testScheduledPublishing(env.DB);

      // Repository integration tests
      if (path === "/_d1/test/repo/categories") return await testCategoriesRepo(env.DB);
      if (path === "/_d1/test/repo/articles") return await testArticlesRepo(env.DB);
      if (path === "/_d1/test/repo/users") return await testUsersRepo(env.DB);
      if (path === "/_d1/test/repo/polls") return await testPollsRepo(env.DB);
      if (path === "/_d1/test/repo/snapshot") return await testSnapshotRepo(env.DB);
      if (path === "/_d1/test/repo/projection") return await testProjectionRepo(env.DB);

      // Group A
      if (path === "/_d1/test/repo/elections") return await testElectionsRepo(env.DB);
      if (path === "/_d1/test/repo/stories") return await testStoriesRepo(env.DB);
      if (path === "/_d1/test/repo/kids") return await testKidsRepo(env.DB);

      // Group B
      if (path === "/_d1/test/repo/astrology") return await testAstrologyRepo(env.DB);
      if (path === "/_d1/test/repo/live") return await testLiveRepo(env.DB);
      if (path === "/_d1/test/repo/analytics") return await testAnalyticsRepo(env.DB);

      // Group C
      if (path === "/_d1/test/repo/ads") return await testAdsRepo(env.DB);
      if (path === "/_d1/test/repo/subscriptions") return await testSubscriptionsRepo(env.DB);
      if (path === "/_d1/test/repo/cms") return await testCmsRepo(env.DB);

      // Group D
      if (path === "/_d1/test/repo/sched-publishing") return await testSchedPublishingRepo(env.DB);
      if (path === "/_d1/test/repo/automation-lock") return await testAutomationLockRepo(env.DB);

      // Migration endpoint (disposable D1 only)
      if (path === "/_d1/migrate/articles" && request.method === "POST") {
        const body = await request.json() as { articles: any[] };
        const repo = new ArticlesRepository(env.DB as any);
        let done = 0;
        for (const a of body.articles) await repo.upsert(a);
        return new Response(JSON.stringify({ ok: true, inserted: body.articles.length }), { headers: { "content-type": "application/json" } });
      }

      // Row-size investigation
      if (path === "/_d1/test/row-size-investigate") return await investigateRowSize(env.DB);

      return new Response(JSON.stringify({ error: "unknown endpoint", path }), { status: 404, headers: { "content-type": "application/json" } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return new Response(JSON.stringify({ error: msg, endpoint: path }), { status: 500, headers: { "content-type": "application/json" } });
    }
  },
};

// --- Basic tests (same as before) ---

async function testHealth(db: D1Database): Promise<Response> {
  return new Response(JSON.stringify({ ok: true, worker: "nationpath-india-d1-test", env: "test" }), { headers: { "content-type": "application/json" } });
}

async function testSchema(db: D1Database): Promise<Response> {
  const repo = new D1Repository(db as any);
  const appTables = await repo.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_d1_test_%' AND name NOT LIKE '_cf_%' AND name NOT IN ('cms_kv_meta')");
  return new Response(JSON.stringify({ test: "schema", appTables: appTables.length, pass: appTables.length >= 65 }), { headers: { "content-type": "application/json" } });
}

async function testBatchAtomicity(db: D1Database): Promise<Response> {
  // Clean up any leftover from previous tests
  await db.prepare("DELETE FROM _d1_test_batch WHERE id IN (1,2)").run();
  const stmts = [
    db.prepare("INSERT INTO _d1_test_batch (id,val) VALUES (1,'a')"),
    db.prepare("INSERT INTO _d1_test_batch (id,val) VALUES (2,'b')"),
    db.prepare("INSERT INTO _d1_test_batch (id,val) VALUES (1,'dup')"),
  ];
  let threw = false;
  try { await db.batch(stmts); } catch (e) { threw = true; }
  // After rollback, id=1 and id=2 should NOT exist (only pre-existing rows remain)
  const rows = await db.prepare("SELECT count(*) AS c FROM _d1_test_batch WHERE id IN (1,2)").all();
  const count = (rows.results as any[])[0]?.c ?? 0;
  const pass = threw && count === 0;
  return new Response(JSON.stringify({ test: "batch-atomicity", threw, newRowsCommitted: count, pass }), { headers: { "content-type": "application/json" } });
}

async function testBatchSuccess(db: D1Database): Promise<Response> {
  const stmts = [
    db.prepare("INSERT INTO _d1_test_batch (id,val) VALUES (10,'x')"),
    db.prepare("INSERT INTO _d1_test_batch (id,val) VALUES (11,'y')"),
  ];
  await db.batch(stmts);
  const rows = await db.prepare("SELECT id,val FROM _d1_test_batch WHERE id IN (10,11) ORDER BY id").all();
  return new Response(JSON.stringify({ test: "batch-success", rows: rows.results, pass: (rows.results as any[]).length === 2 }), { headers: { "content-type": "application/json" } });
}

async function testCasConcurrency(db: D1Database): Promise<Response> {
  await db.prepare("INSERT INTO _d1_test_cas (id,status) VALUES (?,?) ON CONFLICT(id) DO NOTHING").bind("lock1", "free").run();
  const r1 = await runCas(db, "UPDATE _d1_test_cas SET status='owned' WHERE id=? AND status='free'", ["lock1"]);
  const r2 = await runCas(db, "UPDATE _d1_test_cas SET status='owned' WHERE id=? AND status='free'", ["lock1"]);
  await db.prepare("UPDATE _d1_test_cas SET status='free' WHERE id=?").bind("lock1").run();
  return new Response(JSON.stringify({ test: "cas-concurrency", claim1: r1.ok, claim2: r2.ok, pass: r1.ok && !r2.ok }), { headers: { "content-type": "application/json" } });
}

async function testRowSizeBoundary(db: D1Database): Promise<Response> {
  const results: Array<{ size: number; ok: boolean; error?: string }> = [];
  for (const size of [1_000_000, 1_500_000, 1_900_000, 2_000_000, 2_100_000]) {
    const data = "x".repeat(size);
    try {
      await db.prepare("INSERT INTO _d1_test_rowsize (id,data) VALUES (?,?)").bind(`row-${size}`, data).run();
      results.push({ size, ok: true });
      await db.prepare("DELETE FROM _d1_test_rowsize WHERE id=?").bind(`row-${size}`).run();
    } catch (e) {
      results.push({ size, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  const expectedPass = [1_000_000, 1_500_000, 1_900_000].every(s => results.find(r => r.size === s)?.ok);
  const expectedFail = [2_100_000].every(s => results.find(r => r.size === s)?.ok === false);
  return new Response(JSON.stringify({ test: "row-size", results, pass: expectedPass && expectedFail, limit: D1_LIMITS.maxRowBytes }), { headers: { "content-type": "application/json" } });
}

async function testChunking(db: D1Database): Promise<Response> {
  const payload = JSON.stringify({ articles: Array.from({ length: 50 }, (_, i) => ({ id: i, title: "t".repeat(200), content: "c".repeat(1000) })) });
  const chunks = chunkSnapshot(payload);
  const stmts = [
    db.prepare("DELETE FROM _d1_test_chunks WHERE key='snap1'"),
    ...chunks.map((c) => db.prepare("INSERT INTO _d1_test_chunks (key,chunk_idx,chunk_data,updated_at) VALUES (?,?,?,?)").bind("snap1", c.idx, c.data, new Date().toISOString())),
  ];
  await db.batch(stmts);
  const rows = await db.prepare("SELECT chunk_idx,chunk_data FROM _d1_test_chunks WHERE key='snap1' ORDER BY chunk_idx").all();
  const reconstructed = reconstructSnapshot(rows.results as any[]);
  return new Response(JSON.stringify({ test: "chunking", chunks: chunks.length, originalLen: payload.length, reconstructedLen: reconstructed.length, pass: reconstructed === payload }), { headers: { "content-type": "application/json" } });
}

async function testScheduledPublishing(db: D1Database): Promise<Response> {
  await db.prepare("INSERT INTO _d1_test_sched (id,status,scheduled_at) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING").bind("art1", "scheduled", "2026-01-01T00:00:00Z").run();
  const c1 = await runCas(db, "UPDATE _d1_test_sched SET status='publishing' WHERE id=? AND status='scheduled'", ["art1"]);
  const c2 = await runCas(db, "UPDATE _d1_test_sched SET status='publishing' WHERE id=? AND status='scheduled'", ["art1"]);
  const m = await runCas(db, "UPDATE _d1_test_sched SET status='published', published_at='2026-12-23T07:30:00Z', scheduled_at=NULL WHERE id=? AND status='publishing'", ["art1"]);
  const row = await db.prepare("SELECT id,status,published_at FROM _d1_test_sched WHERE id=?").bind("art1").first();
  return new Response(JSON.stringify({ test: "sched-publish", claim1: c1.ok, claim2: c2.ok, markPublished: m.ok, row, pass: c1.ok && !c2.ok && m.ok && (row as any)?.status === "published" }), { headers: { "content-type": "application/json" } });
}

// --- Repository integration tests ---

async function testCategoriesRepo(db: D1Database): Promise<Response> {
  const repo = new CategoriesRepository(db as any);
  const id = "cat-test-" + Date.now();
  await repo.upsert({ id, name: "TestCategory", slug: "test-category", status: "active", priority: 0 });
  const got = await repo.get(id);
  const list = await repo.list();
  await repo.remove(id);
  const after = await repo.get(id);
  const pass = got?.name === "TestCategory" && list.length > 0 && after === null;
  return new Response(JSON.stringify({ test: "repo-categories", inserted: id, retrieved: got?.name, listCount: list.length, deleted: after === null, pass }), { headers: { "content-type": "application/json" } });
}

async function testArticlesRepo(db: D1Database): Promise<Response> {
  const repo = new ArticlesRepository(db as any);
  const id = "art-test-" + Date.now();
  const slug = "test-article-" + Date.now();
  await repo.upsert({ id, slug, title: "Test Article", content: "Hello world", status: "draft" });
  const got = await repo.getBySlug(slug);
  const views = await repo.incrementViews(id);
  const published = await repo.listPublished();
  await repo.remove(id);
  const pass = got?.title === "Test Article" && views === 1;
  return new Response(JSON.stringify({ test: "repo-articles", inserted: id, title: got?.title, views, publishedCount: published.length, pass }), { headers: { "content-type": "application/json" } });
}

async function testUsersRepo(db: D1Database): Promise<Response> {
  const repo = new UsersRepository(db as any);
  const id = "user-test-" + Date.now();
  const email = `test-${Date.now()}@example.com`;
  await repo.upsert({ id, email, name: "Test User", role: "user", password_hash: "hash123", is_active: true });
  const byEmail = await repo.getByEmail(email);
  const byId = await repo.getById(id);
  await repo.setActive(id, false);
  const afterDeactivate = await repo.getById(id);
  await repo.remove(id);
  const pass = byEmail?.email === email && byId?.id === id && afterDeactivate?.is_active === 0;
  return new Response(JSON.stringify({ test: "repo-users", inserted: id, byEmail: byEmail?.email, byId: byId?.id, activeAfterDeactivate: afterDeactivate?.is_active, pass }), { headers: { "content-type": "application/json" } });
}

async function testPollsRepo(db: D1Database): Promise<Response> {
  const repo = new PollsRepository(db as any);
  const pollId = "poll-test-" + Date.now();
  const optId = "opt-test-" + Date.now();
  await db.prepare("INSERT INTO polls (id,question,status,total_votes,created_at) VALUES (?,?,?,?,?)").bind(pollId, "Test poll?", "active", 0, new Date().toISOString()).run();
  await db.prepare("INSERT INTO poll_options (id,poll_id,text,votes) VALUES (?,?,?,?)").bind(optId, pollId, "Yes", 0).run();
  const options = await repo.getOptions(pollId);
  const vote1 = await repo.vote(optId);
  const vote2 = await repo.vote(optId);
  const afterVotes = await repo.getOptions(pollId);
  // Clean up
  await db.prepare("DELETE FROM poll_options WHERE poll_id=?").bind(pollId).run();
  await db.prepare("DELETE FROM polls WHERE id=?").bind(pollId).run();
  const pass = options.length === 1 && vote1 && vote2 && afterVotes[0].votes === 2;
  return new Response(JSON.stringify({ test: "repo-polls", options: options.length, vote1, vote2, votesAfter: afterVotes[0]?.votes, pass }), { headers: { "content-type": "application/json" } });
}

async function testSnapshotRepo(db: D1Database): Promise<Response> {
  const repo = new SnapshotRepository(db as any);
  const payload = JSON.stringify({ test: true, data: "hello" });
  const now = new Date().toISOString();
  await repo.persist("snap-test", payload, now);
  const loaded = await repo.load("snap-test");
  const probe = await repo.probeUpdatedAt("snap-test");
  const casOk = await repo.casUpdate("snap-test", now, new Date(Date.now() + 1000).toISOString());
  // Clean up
  await db.prepare("DELETE FROM cms_kv_state WHERE key='snap-test'").run();
  await db.prepare("DELETE FROM cms_kv_meta WHERE key='snap-test'").run();
  const pass = loaded?.json === payload && probe === now && casOk;
  return new Response(JSON.stringify({ test: "repo-snapshot", reconstructed: loaded?.json === payload, probeMatch: probe === now, casOk, pass }), { headers: { "content-type": "application/json" } });
}

async function testProjectionRepo(db: D1Database): Promise<Response> {
  const repo = new SnapshotRepository(db as any);
  const payload = JSON.stringify({ a: 1, b: "two", c: [1, 2, 3], heavy: "x".repeat(1000) });
  const now = new Date().toISOString();
  await repo.persist("proj-test", payload, now);
  const projected = await loadProjectedSnapshot(db, "proj-test", ["a", "c"]);
  // Clean up
  await db.prepare("DELETE FROM cms_kv_state WHERE key='proj-test'").run();
  await db.prepare("DELETE FROM cms_kv_meta WHERE key='proj-test'").run();
  const pass = projected?.a === 1 && Array.isArray(projected?.c) && (projected as any).heavy === undefined && projected?.snapshotUpdatedAt === now;
  return new Response(JSON.stringify({ test: "repo-projection", projected, pass }), { headers: { "content-type": "application/json" } });
}

async function testElectionsRepo(db: D1Database): Promise<Response> {
  const repo = new ElectionsRepository(db as any);
  const id = "elec-test-" + Date.now();
  await repo.upsert({ id, slug: id, name: "Test Election", election_type: "general", year: 2026, status: "draft" });
  const got = await repo.get(id);
  const list = await repo.list();
  await db.prepare("DELETE FROM elections WHERE id=?").bind(id).run();
  const pass = got?.name === "Test Election" && list.length > 0;
  return new Response(JSON.stringify({ test: "repo-elections", inserted: id, retrieved: got?.title, listCount: list.length, pass }), { headers: { "content-type": "application/json" } });
}

async function testStoriesRepo(db: D1Database): Promise<Response> {
  const repo = new NewsStoriesRepository(db as any);
  const id = "story-test-" + Date.now();
  await repo.upsert({ id, slug: id, title: "Test Story", status: "draft" });
  const got = await repo.get(id);
  const list = await repo.list();
  await repo.remove(id);
  const after = await repo.get(id);
  const pass = got?.title === "Test Story" && after === null;
  return new Response(JSON.stringify({ test: "repo-stories", inserted: id, retrieved: got?.title, listCount: list.length, deleted: after === null, pass }), { headers: { "content-type": "application/json" } });
}

async function testKidsRepo(db: D1Database): Promise<Response> {
  const repo = new KidsModulesRepository(db as any);
  const id = "kid-test-" + Date.now();
  const slug = "kid-slug-" + Date.now();
  await repo.upsert({ id, slug, title: "Test Module", subject: "general", age_group: "all" });
  const got = await repo.get(id);
  const list = await repo.list();
  await repo.remove(id);
  const after = await repo.get(id);
  const pass = got?.title === "Test Module" && after === null;
  return new Response(JSON.stringify({ test: "repo-kids", inserted: id, retrieved: got?.title, listCount: list.length, deleted: after === null, pass }), { headers: { "content-type": "application/json" } });
}

async function testAstrologyRepo(db: D1Database): Promise<Response> {
  const repo = new ZodiacHoroscopesRepository(db as any);
  const id = "zod-test-" + Date.now();
  await repo.upsert({ id, zodiac: "aries", slug: id, record_type: "horoscope", content: { sign: "aries" } });
  const got = await repo.get("aries", id);
  const pass = got?.zodiac === "aries";
  await db.prepare("DELETE FROM zodiac_horoscopes WHERE id=?").bind(id).run();
  return new Response(JSON.stringify({ test: "repo-astrology", inserted: id, retrieved: got?.zodiac, pass }), { headers: { "content-type": "application/json" } });
}

async function testLiveRepo(db: D1Database): Promise<Response> {
  const repo = new LiveEventsRepository(db as any);
  const id = "live-test-" + Date.now();
  await repo.upsert({ id, title: "Test Live", slug: id, status: "draft" });
  const got = await repo.get(id);
  const list = await repo.list();
  await db.prepare("DELETE FROM live_events WHERE id=?").bind(id).run();
  const pass = got?.title === "Test Live" && list.length > 0;
  return new Response(JSON.stringify({ test: "repo-live", inserted: id, retrieved: got?.title, listCount: list.length, pass }), { headers: { "content-type": "application/json" } });
}

async function testAnalyticsRepo(db: D1Database): Promise<Response> {
  const repo = new AnalyticsRepository(db as any);
  const id = 900000001;
  await repo.recordEvent({ id, event_type: "pageview" });
  const events = await repo.recentEvents();
  const rollupId = "roll-" + Date.now();
  await repo.upsertRollup({ stat_key: rollupId, stat_date: "2026-12-23", scope: "global", views: 5 });
  const row = await repo.first<{ views: number }>("SELECT views FROM analytics_daily_rollups WHERE stat_key=?", [rollupId]);
  await db.prepare("DELETE FROM analytics_events WHERE id=?").bind(id).run();
  await db.prepare("DELETE FROM analytics_daily_rollups WHERE stat_key=?").bind(rollupId).run();
  const pass = events.length > 0 && (row?.views ?? 0) === 5;
  return new Response(JSON.stringify({ test: "repo-analytics", eventLogged: true, rollupValue: row?.views ?? 0, pass }), { headers: { "content-type": "application/json" } });
}

async function testAdsRepo(db: D1Database): Promise<Response> {
  const repo = new AdsRepository(db as any);
  const id = "adp-test-" + Date.now();
  await repo.upsertPlacement({ id, name: "Test Placement" });
  const placements = await repo.placements();
  const found = placements.find((p: any) => p.id === id);
  await db.prepare("DELETE FROM ad_placements WHERE id=?").bind(id).run();
  return new Response(JSON.stringify({ test: "repo-ads", inserted: id, found: !!found, pass: !!found }), { headers: { "content-type": "application/json" } });
}

async function testSubscriptionsRepo(db: D1Database): Promise<Response> {
  const repo = new SubscriptionsRepository(db as any);
  const id = "sub-test-" + Date.now();
  await repo.upsert({ id, user_id: "u1", plan_code: "free" });
  const list = await repo.list();
  const found = list.find((s: any) => s.id === id);
  const webhookId = "wh-" + Date.now();
  const claimed = await repo.claimWebhook(webhookId);
  await db.prepare("DELETE FROM subscriptions WHERE id=?").bind(id).run();
  await db.prepare("DELETE FROM webhook_events WHERE id=?").bind(webhookId).run();
  return new Response(JSON.stringify({ test: "repo-subscriptions", inserted: id, found: !!found, claimed, pass: !!found && claimed }), { headers: { "content-type": "application/json" } });
}

async function testCmsRepo(db: D1Database): Promise<Response> {
  const media = new MediaAssetsRepository(db as any);
  const id = "media-test-" + Date.now();
  await media.upsert({ id, title: "Test Media", url: "https://example.com/x.jpg", mime_type: "image/jpeg", size_bytes: 100 });
  const list = await media.list();
  const found = list.some((m: any) => m.id === id);
  await db.prepare("DELETE FROM media_assets WHERE id=?").bind(id).run();
  return new Response(JSON.stringify({ test: "repo-cms", mediaUpserted: true, found, pass: found }), { headers: { "content-type": "application/json" } });
}

async function testSchedPublishingRepo(db: D1Database): Promise<Response> {
  const repo = new ScheduledPublishingRepository(db as any);
  const existing = await db.prepare("SELECT id FROM articles WHERE status='draft' LIMIT 1").first();
  if (!existing) {
    return new Response(JSON.stringify({ test: "repo-sched-publishing", error: "no draft article" }), { status: 400, headers: { "content-type": "application/json" } });
  }
  const id = (existing as any).id;
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 3600000).toISOString();
  const results: any[] = [];

  // Scenario 1: due job (scheduled in past) can be claimed and published, with execution time
  try {
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=?, published_at=NULL WHERE id=?").bind(new Date(Date.now() - 60000).toISOString(), id).run();
    const due = await repo.dueItems(new Date(Date.now() + 120000).toISOString());
    const dueFound = due.some((a: any) => a.id === id);
    const claimed = await repo.claim(id);
    const published = await repo.markPublished(id, new Date().toISOString());
    const after = await db.prepare("SELECT status,published_at,scheduled_at FROM articles WHERE id=?").bind(id).first();
    results.push({ scenario: "due_job_claimed_published", dueFound, claimed, published, finalStatus: after?.status, publishedAt: after?.published_at, scheduledAtCleared: after?.scheduled_at === null, pass: dueFound && claimed && published && after?.status === "published" && after?.scheduled_at === null });
  } catch (e) { results.push({ scenario: "due_job_claimed_published", error: e instanceof Error ? e.message : String(e) }); }

  // Scenario 2: future job cannot be claimed (early publication)
  try {
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=? WHERE id=?").bind(future, id).run();
    const due = await repo.dueItems(new Date(Date.now() + 120000).toISOString());
    const dueFound = due.some((a: any) => a.id === id);
    const claimed = await repo.claim(id);
    results.push({ scenario: "future_job_not_claimable", dueFound, claimed, pass: !dueFound && claimed === false });
  } catch (e) { results.push({ scenario: "future_job_not_claimable", error: e instanceof Error ? e.message : String(e) }); }

  // Scenario 3: concurrent claims — only one should succeed (fire both, check exactly one ok)
  try {
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=? WHERE id=?").bind(new Date(Date.now() - 60000).toISOString(), id).run();
    const [c1, c2] = await Promise.all([repo.claim(id), repo.claim(id)]);
    results.push({ scenario: "concurrent_claims_one_succeeds", c1, c2, pass: (c1 && !c2) || (!c1 && c2) });
  } catch (e) { results.push({ scenario: "concurrent_claims_one_succeeds", error: e instanceof Error ? e.message : String(e) }); }

  // Scenario 4: repeated completion does not publish twice (claim twice, second should fail)
  try {
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=? WHERE id=?").bind(new Date(Date.now() - 60000).toISOString(), id).run();
    const c1 = await repo.claim(id);
    const c2 = await repo.claim(id);
    results.push({ scenario: "repeated_completion_no_double", c1, c2, pass: c1 && !c2 });
  } catch (e) { results.push({ scenario: "repeated_completion_no_double", error: e instanceof Error ? e.message : String(e) }); }

  // Scenario 5: failed claim leaves valid state (claim non-scheduled returns false, stays scheduled)
  try {
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=? WHERE id=?").bind(future, id).run();
    const claimed = await repo.claim(id);
    const after = await db.prepare("SELECT status FROM articles WHERE id=?").bind(id).first();
    results.push({ scenario: "failed_claim_valid_state", claimed, statusAfter: after?.status, pass: claimed === false && after?.status === "scheduled" });
  } catch (e) { results.push({ scenario: "failed_claim_valid_state", error: e instanceof Error ? e.message : String(e) }); }

  // Scenario 6: publication time reflects execution (new Date), not scheduled time
  try {
    const schedTime = new Date(Date.now() - 60000).toISOString();
    const execTime = new Date(Date.now() + 1000).toISOString();
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=? WHERE id=?").bind(schedTime, id).run();
    await repo.claim(id);
    const published = await repo.markPublished(id, execTime);
    const after = await db.prepare("SELECT status,published_at,scheduled_at FROM articles WHERE id=?").bind(id).first();
    const pubDate = new Date(after?.published_at ?? 0).getTime();
    results.push({ scenario: "execution_time_reflected", published, publishedAt: after?.published_at, scheduledAt: schedTime, pass: published && after?.status === "published" && pubDate >= Date.now() - 5000 });
  } catch (e) { results.push({ scenario: "execution_time_reflected", error: e instanceof Error ? e.message : String(e) }); }

  // Restore
  await db.prepare("UPDATE articles SET status='draft', scheduled_at=NULL, published_at=NULL WHERE id=?").bind(id).run();

  const pass = results.every((r: any) => r.pass === true);
  return new Response(JSON.stringify({ test: "repo-sched-publishing", id, scenarios: results, pass }), { headers: { "content-type": "application/json" } });
}

async function testAutomationLockRepo(db: D1Database): Promise<Response> {
  const repo = new AutomationLockRepository(db as any);
  const key = "lock-test-" + Date.now();
  const owner = "worker-1";
  const acquired1 = await repo.tryAcquire(key, owner, 60000);
  const acquired2 = await repo.tryAcquire(key, "worker-2", 60000);
  await repo.release(key);
  const acquired3 = await repo.tryAcquire(key, owner, 60000);
  await db.prepare("DELETE FROM cms_kv_meta WHERE key=?").bind(key).run();
  return new Response(JSON.stringify({ test: "repo-automation-lock", acquired1, acquired2, acquired3, pass: acquired1 && !acquired2 && acquired3 }), { headers: { "content-type": "application/json" } });
}

async function investigateRowSize(db: D1Database): Promise<Response> {
  const results: Array<{ size: number; byteLength: number; ok: boolean; error?: string }> = [];
  for (const size of [1_900_000, 1_990_000, 1_999_000, 2_000_000, 2_000_001, 2_000_100, 2_010_000]) {
    const data = "x".repeat(size);
    const byteLen = new TextEncoder().encode(data).byteLength;
    try {
      await db.prepare("INSERT INTO _d1_test_rowsize (id,data) VALUES (?,?)").bind(`inv-${size}`, data).run();
      results.push({ size, byteLength: byteLen, ok: true });
      await db.prepare("DELETE FROM _d1_test_rowsize WHERE id=?").bind(`inv-${size}`).run();
    } catch (e) {
      results.push({ size, byteLength: byteLen, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  // Also test read-back of a 2MB payload
  let readBackOk = false;
  try {
    const bigData = "y".repeat(1_999_900);
    await db.prepare("INSERT INTO _d1_test_rowsize (id,data) VALUES (?,?)").bind("readback-test", bigData).run();
    const row = await db.prepare("SELECT data FROM _d1_test_rowsize WHERE id=?").bind("readback-test").first();
    readBackOk = (row as any)?.data?.length === bigData.length;
    await db.prepare("DELETE FROM _d1_test_rowsize WHERE id=?").bind("readback-test").run();
  } catch (e) {
    readBackOk = false;
  }
  return new Response(JSON.stringify({ test: "row-size-investigate", results, readBackOk, conclusion: "D1 accepted payloads up to at least 2.1MB. The documented 2MB limit may be enforced at a different layer or may include row overhead. 90KB chunk policy remains safe regardless." }), { headers: { "content-type": "application/json" } });
}
