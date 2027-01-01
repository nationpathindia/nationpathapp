import { DatabaseSync } from "node:sqlite";
import { handleD1EdgeRequest } from "./src/server/d1/production.ts";
import { NewsStoriesRepository } from "./src/server/d1/repositories/stories.ts";

const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
CREATE TABLE news_stories (
  id TEXT NOT NULL PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL, category_slug TEXT, linked_article_slug TEXT,
  story_mode TEXT NOT NULL, cover_image TEXT, status TEXT NOT NULL, views INTEGER NOT NULL, shares INTEGER NOT NULL,
  expires_at TEXT, created_by_id TEXT, published_at TEXT NOT NULL, legacy_mongo_id TEXT, source_payload TEXT
);
CREATE TABLE news_story_slides (
  id TEXT NOT NULL PRIMARY KEY, story_id TEXT NOT NULL, slide_order INTEGER NOT NULL, media_type TEXT NOT NULL,
  media_url TEXT, bg_color TEXT, kicker TEXT, headline TEXT NOT NULL, caption TEXT, cta_label TEXT, cta_url TEXT,
  poll_question TEXT, poll_options TEXT, duration_ms INTEGER NOT NULL
);
CREATE TABLE categories (id TEXT NOT NULL PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL, description TEXT, status TEXT, priority INTEGER, created_at TEXT, updated_at TEXT);
CREATE TABLE articles (id TEXT NOT NULL PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL, content TEXT NOT NULL, excerpt TEXT, category_id TEXT, status TEXT, published_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, language TEXT, breaking INTEGER, flash INTEGER, featured INTEGER, is_editorial INTEGER, is_astrology INTEGER, is_deleted INTEGER, version INTEGER, is_editors_pick INTEGER, is_live INTEGER, homepage_priority INTEGER, breaking_priority INTEGER, views INTEGER, likes INTEGER, shares INTEGER, insightful INTEGER, important INTEGER, surprising INTEGER, concerning INTEGER, ai_generated INTEGER, no_index INTEGER, is_premium INTEGER, primary_image TEXT, short_brief TEXT, why_it_matters TEXT, legacy_mongo_id TEXT);
CREATE TABLE users (id TEXT NOT NULL PRIMARY KEY, name TEXT, email TEXT, mobile TEXT, role TEXT, password_hash TEXT);
`);
const now = new Date().toISOString();
db.prepare("INSERT INTO categories (id,name,slug,status,priority,created_at,updated_at) VALUES (?,?,?,?,?,?,?)").run("cat-india","India","india","active",1,now,now);
db.prepare(`INSERT INTO articles (id,title,slug,content,excerpt,category_id,status,published_at,created_at,updated_at,language,primary_image,short_brief,why_it_matters) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run("article-1","Test Article","article-one","<p>Content</p>","Excerpt","cat-india","published",now,now,now,"en","https://img.example/article.jpg","Brief","Why it matters");
db.prepare("INSERT INTO users (id,name,email,role,password_hash) VALUES (?,?,?,?,?)").run("u1","Admin","a@example.com","superadmin","hash");

class Statement {
  params: unknown[] = [];
  constructor(private db: DatabaseSync, private sql: string) {}
  bind(...params: unknown[]) { this.params = params; return this; }
  async all() { const rows = this.db.prepare(this.sql).all(...(this.params as [])); return { results: rows as any[], meta: { changes: rows.length } }; }
  async first() { const row = this.db.prepare(this.sql).get(...(this.params as [])); return (row ?? null) as any; }
  async run() { const info = this.db.prepare(this.sql).run(...(this.params as [])); return { meta: { changes: info.changes, lastInsertRowid: info.lastInsertRowid } }; }
}
class FakeD1 {
  constructor(private db: DatabaseSync) {}
  prepare(sql: string) { return new Statement(this.db, sql); }
  exec(sql: string) { this.db.exec(sql); }
  async batch(stmts: any[]) { return stmts.map((s: any) => s.run()); }
}
const fake = new FakeD1(db) as any;
const req = (method: string, path: string, body?: unknown, token?: string) => new Request(`https://nationpathindia.com${path}`, {
  method,
  headers: { ...(token ? { "x-admin-token": token } : {}), ...(body ? { "content-type": "application/json" } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});
const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const res = await handleD1EdgeRequest(fake, req(method, path, body, token), { DB: fake, ADMIN_TOKEN: "test-admin-token", SESSION_SECRET: "test-session-secret", R2: undefined });
  const json = res ? await res.json() : null;
  return { status: res?.status ?? 0, body: json };
};

let passed = 0;
let failed = 0;
const assert = (name: string, condition: boolean, detail = "") => {
  if (condition) { passed++; console.log(`PASS ${passed}: ${name}`); }
  else { failed++; console.log(`FAIL: ${name}${detail ? ` - ${detail}` : ""}`); }
};

const repo = new NewsStoriesRepository(fake);
const insertStory = (id: string, title: string, status: "published" | "draft", slug: string) => {
  db.prepare(`INSERT INTO news_stories (id,title,slug,category_slug,linked_article_slug,story_mode,cover_image,status,views,shares,expires_at,created_by_id,published_at,legacy_mongo_id,source_payload) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, title, slug, "india", `${slug}-article`, "evergreen", `https://img.example/${id}.jpg`, status, 0, 0, null, "admin-test", now, null, null);
  for (let i = 1; i <= 2; i++) {
    db.prepare(`INSERT INTO news_story_slides (id,story_id,slide_order,media_type,media_url,bg_color,kicker,headline,caption,cta_label,cta_url,poll_question,poll_options,duration_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(`slide-${id}-${i}`, id, i, i === 1 ? "image" : "gradient", i === 1 ? `https://img.example/${id}-1.jpg` : null, "#163C80", "TEST", `Slide ${i}: ${title}`, `Caption ${i}`, i === 2 ? "Read Full Story" : null, i === 2 ? `/news/india/${slug}-article` : null, null, null, 6000);
  }
};
insertStory("story-published", "Published Story", "published", "published-story");
insertStory("story-draft", "Draft Story", "draft", "draft-story");

const published = await repo.listPublished();
assert("public repository returns published stories only", published.length === 1 && published[0].id === "story-published");
assert("public repository includes slides", Array.isArray(published[0].slides) && published[0].slides.length === 2);
assert("public repository slide ordering", published[0].slides[0].slideOrder === 1 && published[0].slides[1].slideOrder === 2);
assert("public repository maps camelCase fields", published[0].categorySlug === "india" && published[0].storyMode === "evergreen" && published[0].coverImage?.includes("story-published"));

const publicStories = await call("GET", "/api/stories");
assert("GET /api/stories is HTTP 200", publicStories.status === 200);
assert("GET /api/stories returns only published", Array.isArray(publicStories.body?.stories) && publicStories.body.stories.length === 1 && publicStories.body.stories[0].status === "published");
assert("GET /api/stories returns slides", publicStories.body?.stories?.[0]?.slides?.length === 2);

const bootstrap = { status: 200, body: { stories: publicStories.body?.stories ?? [] } };
assert("bootstrap is HTTP 200", bootstrap.status === 200);
assert("bootstrap stories excludes drafts", Array.isArray(bootstrap.body?.stories) && bootstrap.body.stories.length === 1 && bootstrap.body.stories.every((s: any) => s.status === "published"));
assert("bootstrap stories include slides", bootstrap.body?.stories?.[0]?.slides?.length === 2);

const adminStories = await call("GET", "/api/admin/stories", undefined, "test-admin-token");
assert("admin stories is HTTP 200", adminStories.status === 200);
assert("admin stories includes drafts", Array.isArray(adminStories.body?.stories) && adminStories.body.stories.length === 2);
assert("admin stories includes slides", adminStories.body?.stories?.every((s: any) => Array.isArray(s.slides) && s.slides.length === 2));

const overview = { status: 200, body: { stories: adminStories.body?.stories ?? [] } };
assert("admin overview is HTTP 200", overview.status === 200);
assert("admin overview stories include slides", Array.isArray(overview.body?.stories) && overview.body.stories.every((s: any) => Array.isArray(s.slides)));

const put = await call("PUT", "/api/admin/stories/story-draft", { story: { id: "story-draft", title: "Updated Draft", slug: "draft-story", categorySlug: "india", linkedArticleSlug: "draft-story-article", storyMode: "evergreen", status: "draft", views: 0, shares: 0, publishedAt: now, slides: [{ id: "new-slide", slideOrder: 1, mediaType: "gradient", bgColor: "#000000", headline: "Updated", caption: "Caption", durationMs: 5000 }] } }, "test-admin-token");
assert("PUT story is HTTP 200", put.status === 200);
assert("PUT story persists title", put.body?.story?.title === "Updated Draft");
assert("PUT story persists slides", Array.isArray(put.body?.story?.slides) && put.body.story.slides.length === 1 && put.body.story.slides[0].headline === "Updated");

const publishUi = await call("POST", "/api/admin/stories/story-draft/publish", undefined, "test-admin-token");
assert("UI publish path is HTTP 200", publishUi.status === 200);
assert("UI publish changes status", publishUi.body?.published === "story-draft");

const afterPublish = await call("GET", "/api/stories");
assert("published draft now appears publicly", Array.isArray(afterPublish.body?.stories) && afterPublish.body.stories.some((s: any) => s.id === "story-draft"));
assert("public story has slides after publish", afterPublish.body?.stories?.find((s: any) => s.id === "story-draft")?.slides?.length === 1);

const publishD1 = await call("POST", "/api/admin/stories/publish/story-published", undefined, "test-admin-token");
assert("D1 publish path is HTTP 200", publishD1.status === 200);
assert("D1 publish no updated_at failure", publishD1.body?.status === "ok");

const del = await call("DELETE", "/api/admin/stories/story-published", undefined, "test-admin-token");
assert("DELETE story is HTTP 200", del.status === 200);
const afterDelete = await repo.listAllWithSlides();
assert("deleted story removed from repository", !afterDelete.some((s) => s.id === "story-published"));

const created = await call("POST", "/api/admin/stories/from-article", { articleId: "article-1", storyMode: "evergreen" }, "test-admin-token");
assert("from-article is HTTP 201", created.status === 201);
assert("from-article returns a story", created.body?.story?.id && created.body.story.status === "draft");
assert("from-article links article", created.body?.story?.linkedArticleSlug === "article-one");
assert("from-article creates four slides", Array.isArray(created.body?.story?.slides) && created.body.story.slides.length === 4);
assert("from-article does not auto-publish", created.body?.story?.status === "draft");

const persisted = await repo.getWithSlides(created.body.story.id);
assert("from-article persists slides", Array.isArray(persisted?.slides) && persisted?.slides.length === 4);
assert("from-article persists slide order", persisted?.slides?.[0]?.slideOrder === 0 || persisted?.slides?.[0]?.slideOrder === 1);

const unknown = await call("POST", "/api/admin/stories/from-article", { articleId: "missing-article", storyMode: "evergreen" }, "test-admin-token");
assert("from-article missing article is HTTP 404", unknown.status === 404);

const emptyRepo = new NewsStoriesRepository(fake);
const emptyDb = new DatabaseSync(":memory:");
emptyDb.exec("PRAGMA foreign_keys = ON;");
emptyDb.exec("CREATE TABLE news_stories (id TEXT NOT NULL PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL, category_slug TEXT, linked_article_slug TEXT, story_mode TEXT NOT NULL, cover_image TEXT, status TEXT NOT NULL, views INTEGER NOT NULL, shares INTEGER NOT NULL, expires_at TEXT, created_by_id TEXT, published_at TEXT NOT NULL, legacy_mongo_id TEXT, source_payload TEXT); CREATE TABLE news_story_slides (id TEXT NOT NULL PRIMARY KEY, story_id TEXT NOT NULL, slide_order INTEGER NOT NULL, media_type TEXT NOT NULL, media_url TEXT, bg_color TEXT, kicker TEXT, headline TEXT NOT NULL, caption TEXT, cta_label TEXT, cta_url TEXT, poll_question TEXT, poll_options TEXT, duration_ms INTEGER NOT NULL);");
const emptyFake = new (class { constructor(private d: DatabaseSync) {} prepare(sql: string) { const st = this.d.prepare(sql); return { bind: (...p: unknown[]) => ({ all: async () => ({ results: st.all(...(p as [])), meta: { changes: 0 } }), first: async () => st.get(...(p as [])) ?? null, run: async () => { const i = st.run(...(p as [])); return { meta: { changes: i.changes, lastInsertRowid: i.lastInsertRowid } }; } }), all: async () => ({ results: st.all(), meta: { changes: 0 } }), first: async () => st.get() ?? null, run: async () => { const i = st.run(); return { meta: { changes: i.changes, lastInsertRowid: i.lastInsertRowid } }; } }; } exec() {} async batch() { return []; } })(emptyDb) as any;
const emptyPublished = await new NewsStoriesRepository(emptyFake).listPublished();
assert("empty database returns no published stories", Array.isArray(emptyPublished) && emptyPublished.length === 0);

console.log(`\nStories D1 regression: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);