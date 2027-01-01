// @ts-nocheck
// D1 Index Proposal Validation — EXPLAIN QUERY PLAN evidence
// Uses node:sqlite (built into Node 22) with the real schema for analytics_events,
// articles, editorial_assignments. No production writes; in-memory only.
import { DatabaseSync } from "node:sqlite";

function makeDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE analytics_events (
      id INTEGER NOT NULL PRIMARY KEY,
      event_id TEXT NOT NULL,
      event_name TEXT NOT NULL,
      module TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      visitor_hash TEXT,
      visitor_hash_day TEXT,
      referrer_host TEXT,
      device_class TEXT NOT NULL,
      path TEXT,
      properties TEXT NOT NULL,
      stat_date_ist TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      ingested_at TEXT NOT NULL
    );
    CREATE INDEX idx_analytics_events_entity_time ON analytics_events (entity_type, entity_id, occurred_at DESC);
    CREATE INDEX idx_analytics_events_istdate_module ON analytics_events (stat_date_ist, module);
    CREATE INDEX idx_analytics_events_module_time ON analytics_events (module, occurred_at DESC);
    CREATE INDEX idx_analytics_events_name_time ON analytics_events (event_name, occurred_at DESC);
    CREATE INDEX idx_analytics_events_visitor_day ON analytics_events (stat_date_ist, visitor_hash_day);

    CREATE TABLE articles (
      id TEXT NOT NULL PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      content TEXT NOT NULL,
      excerpt TEXT,
      category_id TEXT,
      subcategory_id TEXT,
      author_id TEXT,
      primary_image TEXT,
      primary_image_alt TEXT,
      images TEXT,
      is_deleted INTEGER NOT NULL,
      is_premium INTEGER NOT NULL,
      no_index INTEGER NOT NULL,
      status TEXT NOT NULL,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      author_name TEXT
    );

    CREATE TABLE editorial_assignments (
      id TEXT NOT NULL PRIMARY KEY,
      article_id TEXT NOT NULL,
      title TEXT NOT NULL,
      reporter_id TEXT NOT NULL,
      reporter_name TEXT,
      editor_id TEXT NOT NULL,
      editor_name TEXT,
      priority TEXT NOT NULL DEFAULT 'normal',
      deadline TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );
    CREATE INDEX idx_editorial_assignments_reporter ON editorial_assignments(reporter_id, status);
    CREATE INDEX idx_editorial_assignments_article ON editorial_assignments(article_id);
    CREATE INDEX idx_editorial_assignments_deadline ON editorial_assignments(deadline);
    CREATE INDEX idx_editorial_assignments_status ON editorial_assignments(status);
  `);
  return db;
}

function plan(db, sql, args = []) {
  const stmt = db.prepare(sql);
  // EXPLAIN QUERY PLAN via SQLite directly
  const rows = db.prepare("EXPLAIN QUERY PLAN " + sql).all(...args);
  return rows.map((r: any) => `${r.detail}`);
}

// ---- Data generation ----
function populate(db) {
  const now = Date.now();
  // analytics_events: 40k rows across 10 days, realistic visitor distribution
  const insEvent = db.prepare("INSERT INTO analytics_events (id,event_id,event_name,module,entity_type,entity_id,visitor_hash,visitor_hash_day,referrer_host,device_class,path,properties,stat_date_ist,occurred_at,ingested_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  // Batch insert using a transaction
  db.exec("BEGIN");
  for (let i = 0; i < 40000; i++) {
    const day = 10 - (i % 10); // 10 days back
    const date = new Date(now - day * 86400000).toISOString().slice(0, 10);
    const visitor = "v" + (i % 5000); // 5000 unique visitors
    insEvent.run(
      i + 1, "ev-" + i, "page_view", "article", null, null,
      visitor, visitor + "_day", null, "desktop", "/news/test",
      "{}", date, new Date(now - day * 86400000 + (i % 86400000)).toISOString(),
      new Date(now).toISOString()
    );
  }
  // articles: 5000 rows, ~500 unique authors
  db.exec("DELETE FROM articles");
  const insArticle = db.prepare("INSERT INTO articles (id,title,slug,content,excerpt,category_id,subcategory_id,author_id,primary_image,primary_image_alt,images,is_deleted,is_premium,no_index,status,published_at,created_at,updated_at,author_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  for (let i = 0; i < 5000; i++) {
    const author = "author_" + (i % 500);
    insArticle.run(
      "art-" + i, "Article " + i, "slug-" + i, "content", null,
      "cat-1", null, "user-" + (i % 500), null, null, "[]",
      0, 0, 0, i % 10 === 0 ? "draft" : "published",
      new Date(now - (i % 100) * 3600000).toISOString(),
      new Date(now).toISOString(), new Date(now).toISOString(), author
    );
  }
  // editorial_assignments: 2000 rows, 200 reporters, 50 editors
  db.exec("DELETE FROM editorial_assignments");
  const insAssign = db.prepare("INSERT INTO editorial_assignments (id,article_id,title,reporter_id,reporter_name,editor_id,editor_name,priority,deadline,status,notes,created_at,updated_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  for (let i = 0; i < 2000; i++) {
    insAssign.run(
      "asg-" + i, "art-" + (i % 5000), "Assignment " + i,
      "reporter_" + (i % 200), "Rep " + (i % 200),
      "editor_" + (i % 50), "Ed " + (i % 50),
      "normal", null, i % 3 === 0 ? "completed" : "open", null,
      new Date(now).toISOString(), new Date(now).toISOString(), null
    );
  }
  db.exec("COMMIT");
}

const ROLLUP_SQL =
  "SELECT stat_date_ist, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS sessions " +
  "FROM analytics_events WHERE stat_date_ist >= ? GROUP BY stat_date_ist";

const TEAM_ARTICLE_SQL =
  "SELECT author_name, COUNT(*) AS c FROM articles " +
  "WHERE COALESCE(is_deleted,0) != 1 AND author_name IN ('author_0','author_1','author_2','author_3','author_4','author_5','author_6','author_7','author_8','author_9') " +
  "GROUP BY author_name";

const TEAM_ASSIGN_SQL =
  "SELECT user_id, COUNT(*) AS total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed " +
  "FROM ( " +
  "  SELECT reporter_id AS user_id, status FROM editorial_assignments WHERE reporter_id IN ('reporter_0','reporter_1','reporter_2','reporter_3','reporter_4','reporter_5','reporter_6','reporter_7','reporter_8','reporter_9') " +
  "  UNION ALL " +
  "  SELECT editor_id AS user_id, status FROM editorial_assignments WHERE editor_id IN ('editor_0','editor_1','editor_2','editor_3','editor_4','editor_5','editor_6','editor_7','editor_8','editor_9') AND editor_id != reporter_id " +
  ") GROUP BY user_id";

function run() {
  console.log("=== BASELINE (no proposed indexes) ===");
  let db = makeDb();
  populate(db);
  console.log("\n-- Rollup (cron) --");
  console.log(plan(db, ROLLUP_SQL, ["2026-12-20"]).join("\n"));
  console.log("\n-- Team article counts --");
  console.log(plan(db, TEAM_ARTICLE_SQL).join("\n"));
  console.log("\n-- Team assignment counts --");
  console.log(plan(db, TEAM_ASSIGN_SQL).join("\n"));
  db.close();

  console.log("\n\n=== PROPOSED INDEXES ADDED ===");
  // #1 articles(author_name)
  // #3 analytics_events(stat_date_ist, visitor_hash)
  // #5 editorial_assignments(editor_id, status)
  db = makeDb();
  populate(db);
  db.exec("CREATE INDEX idx_articles_author_name ON articles(author_name)");
  db.exec("CREATE INDEX idx_analytics_events_date_visitor ON analytics_events(stat_date_ist, visitor_hash)");
  db.exec("CREATE INDEX idx_editorial_assignments_editor_status ON editorial_assignments(editor_id, status)");

  console.log("\n-- Rollup (cron) --");
  console.log(plan(db, ROLLUP_SQL, ["2026-12-20"]).join("\n"));
  console.log("\n-- Team article counts --");
  console.log(plan(db, TEAM_ARTICLE_SQL).join("\n"));
  console.log("\n-- Team assignment counts --");
  console.log(plan(db, TEAM_ASSIGN_SQL).join("\n"));

  // Actual execution timing on a smaller realistic set to avoid OOM on :memory:
  console.log("\n\n=== EXECUTION TIMING (3 iterations each, median) ===");
  function populateSmall(db, nEvent = 20000, nArticle = 5000, nAssign = 2000) {
    db.exec("BEGIN");
    const insEvent = db.prepare("INSERT INTO analytics_events (id,event_id,event_name,module,entity_type,entity_id,visitor_hash,visitor_hash_day,referrer_host,device_class,path,properties,stat_date_ist,occurred_at,ingested_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const now = Date.now();
    for (let i = 0; i < nEvent; i++) {
      const day = 10 - (i % 10);
      const date = new Date(now - day * 86400000).toISOString().slice(0, 10);
      const visitor = "v" + (i % 5000);
      insEvent.run(i + 1, "ev-" + i, "page_view", "article", null, null, visitor, visitor + "_day", null, "desktop", "/news/test", "{}", date, new Date(now - day * 86400000).toISOString(), new Date(now).toISOString());
    }
    const insArticle = db.prepare("INSERT INTO articles (id,title,slug,content,excerpt,category_id,subcategory_id,author_id,primary_image,primary_image_alt,images,is_deleted,is_premium,no_index,status,published_at,created_at,updated_at,author_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    for (let i = 0; i < nArticle; i++) {
      insArticle.run("art-" + i, "Article " + i, "slug-" + i, "content", null, "cat-1", null, "user-" + (i % 500), null, null, "[]", 0, 0, 0, i % 10 === 0 ? "draft" : "published", new Date(now).toISOString(), new Date(now).toISOString(), new Date(now).toISOString(), "author_" + (i % 500));
    }
    const insAssign = db.prepare("INSERT INTO editorial_assignments (id,article_id,title,reporter_id,reporter_name,editor_id,editor_name,priority,deadline,status,notes,created_at,updated_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    for (let i = 0; i < nAssign; i++) {
      insAssign.run("asg-" + i, "art-" + (i % 5000), "Assignment " + i, "reporter_" + (i % 200), "Rep " + (i % 200), "editor_" + (i % 50), "Ed " + (i % 50), "normal", null, i % 3 === 0 ? "completed" : "open", null, new Date(now).toISOString(), new Date(now).toISOString(), null);
    }
    db.exec("COMMIT");
  }
  function timeIt(db, sql, args = []) {
    const t0 = process.hrtime.bigint();
    const rows = db.prepare(sql).all(...args);
    const t1 = process.hrtime.bigint();
    return Number(t1 - t0) / 1e6; // ms
  }
  function median(fn) {
    const samples = [fn(), fn(), fn(), fn(), fn()].sort((a, b) => a - b);
    return samples[2];
  }
  const DATASETS = { nEvent: 20000, nArticle: 5000, nAssign: 2000 };
  console.log(`Dataset: ${DATASETS.nEvent} events, ${DATASETS.nArticle} articles, ${DATASETS.nAssign} assignments`);
  let dbSmall = makeDb(); populateSmall(dbSmall, DATASETS.nEvent, DATASETS.nArticle, DATASETS.nAssign);
  console.log(`Rollup baseline: ${median(() => timeIt(dbSmall, ROLLUP_SQL, ["2026-12-20"])).toFixed(2)} ms`);
  dbSmall.close();
  dbSmall = makeDb(); populateSmall(dbSmall, DATASETS.nEvent, DATASETS.nArticle, DATASETS.nAssign);
  dbSmall.exec("CREATE INDEX idx_analytics_events_date_visitor ON analytics_events(stat_date_ist, visitor_hash)");
  console.log(`Rollup +idx3: ${median(() => timeIt(dbSmall, ROLLUP_SQL, ["2026-12-20"])).toFixed(2)} ms`);
  dbSmall.close();
  dbSmall = makeDb(); populateSmall(dbSmall, DATASETS.nEvent, DATASETS.nArticle, DATASETS.nAssign);
  console.log(`Team articles baseline: ${median(() => timeIt(dbSmall, TEAM_ARTICLE_SQL)).toFixed(2)} ms`);
  dbSmall.close();
  dbSmall = makeDb(); populateSmall(dbSmall, DATASETS.nEvent, DATASETS.nArticle, DATASETS.nAssign);
  dbSmall.exec("CREATE INDEX idx_articles_author_name ON articles(author_name)");
  console.log(`Team articles +idx1: ${median(() => timeIt(dbSmall, TEAM_ARTICLE_SQL)).toFixed(2)} ms`);
  dbSmall.close();
  dbSmall = makeDb(); populateSmall(dbSmall, DATASETS.nEvent, DATASETS.nArticle, DATASETS.nAssign);
  console.log(`Team assignments baseline: ${median(() => timeIt(dbSmall, TEAM_ASSIGN_SQL)).toFixed(2)} ms`);
  dbSmall.close();
  dbSmall = makeDb(); populateSmall(dbSmall, DATASETS.nEvent, DATASETS.nArticle, DATASETS.nAssign);
  dbSmall.exec("CREATE INDEX idx_editorial_assignments_editor_status ON editorial_assignments(editor_id, status)");
  console.log(`Team assignments +idx5: ${median(() => timeIt(dbSmall, TEAM_ASSIGN_SQL)).toFixed(2)} ms`);
  dbSmall.close();
}

run();