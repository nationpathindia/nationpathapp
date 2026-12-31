// Article Management verification harness (Agent 2 blueprint D-01..D-20).
// Local in-memory store only: no Supabase env => persist() no-op, zero DB writes.
process.env.SESSION_SECRET = "article-harness-secret-123456";
process.env.LOCAL_MODE = "true";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.GEMINI_API_KEY = "";

const { store } = await import("./src/server/store.ts");
const { handleStoreBackedApi } = await import("./src/server/workerApi.ts");
const worker = await import("./src/worker.ts");
const { SEED_ARTICLES } = await import("./src/server/seedData.ts");
const { parsePastedArticle } = await import("./src/client/utils/articleImport.ts");
const { runRetentionPurge, findRetentionCandidates } = await import("./src/server/retention.ts");
const { countMediaReferences, replaceMediaReferences } = await import("./src/server/mediaRefs.ts");

const SECRET = process.env.SESSION_SECRET;
store.setSessionSecret(SECRET);
const baseEnv: Record<string, string | undefined> = {
  SESSION_SECRET: SECRET,
  APP_URL: "https://nationpathindia.com",
};

const seedReporter: any = store.createUserByAdmin({ name: "Harness Reporter", email: "harness-reporter@example.com", password: "ReporterPass123!", role: "reporter" });
const seedEditor: any = store.createUserByAdmin({ name: "Harness Editor", email: "harness-am-editor@example.com", password: "EditorPass123!", role: "editor" });
const seedReader: any = store.createUserByAdmin({ name: "Harness Reader", email: "harness-am-reader@example.com", password: "ReaderPass123!", role: "user" });
if (seedReporter.error || seedEditor.error || seedReader.error) throw new Error("seed failed");
const reporter = seedReporter.user;
const editor = seedEditor.user;
const reader = seedReader.user;
const admin = store.users.find((u: any) => u.role === "superadmin") || store.users[0];
const reporterTok = store.signToken(reporter.id);
const editorTok = store.signToken(editor.id);
const readerTok = store.signToken(reader.id);
const adminTok = store.signToken(admin.id);
for (const s of store.newsSources) s.isActive = false;
const catId = store.categories[0].id;

async function callWorker(method: string, path: string, opts: { token?: string; body?: unknown; envOverride?: Record<string, string | undefined> } = {}) {
  const req = new Request("http://localhost" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(opts.token ? { Authorization: "Bearer " + opts.token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const res = await worker.handleEdgeRequest(req, { ...baseEnv, ...(opts.envOverride || {}) } as any);
  const json = res ? await res.json().catch(() => null) : null;
  return { status: res?.status ?? 0, json };
}

let pass = 0, fail = 0;
const failedNames: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failedNames.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}
async function call(method: string, path: string, opts: { token?: string; body?: unknown; envOverride?: Record<string, string | undefined> } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers["authorization"] = `Bearer ${opts.token}`;
  let bodyText: string | undefined;
  if (opts.body !== undefined) { bodyText = JSON.stringify(opts.body); headers["content-type"] = "application/json"; }
  const req = new Request(`https://nationpathindia.com${path}`, { method, headers, body: bodyText });
  const res = await handleStoreBackedApi(req, { ...baseEnv, ...(opts.envOverride || {}) } as any);
  const text = res ? await res.text() : "";
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: res?.status ?? 0, json, text };
}
const validBody = (over: Record<string, unknown> = {}) => ({
  title: "Harness Article Management Story",
  excerpt: "Harness excerpt for article management checks",
  content: "<p>Harness body content long enough for validation.</p>",
  categoryId: catId,
  ...over,
});

// ---------- Paste & Import parser (unit) ----------
{
  const parsed = parsePastedArticle([
    "Title: Monsoon Session Opens With Flood Debate",
    "Excerpt: Parliament opens monsoon session amid flood concerns.",
    "Content:",
    "The monsoon session opened on Monday with a sharp debate.",
    "",
    "- Relief packages announced",
    "- States seek central aid",
    "",
    "> Waters rose across three districts overnight.",
    "Details at [the ministry release](https://example.com/release).",
    "Key Highlights:",
    "- First highlight point",
    "- Second highlight point",
    "Category: National",
    "Tags: Parliament, Monsoon",
    "Author: Staff Reporter",
    "FAQ:",
    "Q: When did the session open?",
    "A: On Monday.",
  ].join("\n"));
  check("import: title mapped", parsed.fields.title === "Monsoon Session Opens With Flood Debate", parsed.fields.title);
  check("import: excerpt mapped", (parsed.fields.excerpt || "").includes("monsoon session"), parsed.fields.excerpt);
  check("import: list preserved", parsed.fields.contentHtml.includes("<li>Relief packages announced</li>"), parsed.fields.contentHtml);
  check("import: quote preserved", parsed.fields.contentHtml.includes("<blockquote>"), parsed.fields.contentHtml);
  check("import: link preserved", parsed.fields.contentHtml.includes('href="https://example.com/release"'), parsed.fields.contentHtml);
  check("import: highlights mapped", parsed.fields.keyHighlights.length === 2, parsed.fields.keyHighlights);
  check("import: tags mapped", (parsed.fields.tags || []).includes("Parliament"), parsed.fields.tags);
  check("import: faq mapped", parsed.fields.faqItems[0]?.question.includes("session open"), parsed.fields.faqItems);
  check("import: no errors", parsed.errors.length === 0, parsed.errors);

  const unknown = parsePastedArticle("Title: Some Story Headline\nContent:\nBody paragraph one.\nSurvey Notes:\nField teams reported calm districts.");
  check("import: unknown section preserved in body", unknown.fields.contentHtml.includes("Survey Notes") && unknown.fields.contentHtml.includes("calm districts"), unknown.fields.contentHtml);
  check("import: unknown section reported", unknown.unmappedSections.includes("Survey Notes"), unknown.unmappedSections);

  const xss = parsePastedArticle("Title: Security Story Headline\nContent:\n<script>alert(1)</script>\nSafe paragraph follows here.");
  check("import: script tag escaped/stripped", !xss.fields.contentHtml.includes("<script>"), xss.fields.contentHtml);

  const empty = parsePastedArticle("   ");
  check("import: empty input errors", empty.errors.length > 0, empty.errors);

  const plain = parsePastedArticle("This opening sentence is prose. It continues with detail because it is not a headline at all here today.\n\nSecond paragraph of the piece.");
  check("import: unstructured text kept as body", plain.fields.contentHtml.includes("Second paragraph"), plain.fields.contentHtml);
  check("import: missing title reported", plain.errors.some((e) => e.includes("title")), plain.errors);
}

// ---------- D-01: reporter cannot approve/publish ----------
let r = await call("POST", "/api/admin/articles", { token: reporterTok, body: validBody({ status: "approved", title: "Reporter Tries To Publish" }) });
check("D-01 reporter create approved coerced pending", r.status === 201 && r.json?.article?.status === "pending", { s: r.status, a: r.json?.article?.status });
const reporterArticleId = r.json?.article?.id;

r = await call("POST", "/api/admin/articles", { token: reporterTok, body: validBody({ title: "Reporter Default Draft Story" }) });
check("reporter create no-status defaults draft (not approved)", r.status === 201 && r.json?.article?.status === "draft", r.json?.article?.status);

r = await call("POST", "/api/admin/articles", { token: readerTok, body: validBody({}) });
check("plain user create article 403", r.status === 403, r.status);

r = await call("PATCH", `/api/admin/articles/${reporterArticleId}`, { token: reporterTok, body: { status: "approved" } });
check("D-01 reporter PATCH approve 403", r.status === 403, r.status);

r = await call("PATCH", `/api/admin/articles/${reporterArticleId}`, { token: reporterTok, body: { status: "pending" } });
check("reporter PATCH submit-for-review allowed", r.status === 200 && r.json?.article?.status === "pending", r.status);

r = await call("PATCH", `/api/admin/articles/${reporterArticleId}`, { token: editorTok, body: { status: "approved" } });
check("editor can approve reporter article", r.status === 200 && r.json?.article?.status === "approved", r.status);

// ---------- Slug collision (D-03) ----------
r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ slug: "harness-live-story", title: "Editor Live Story One", status: "approved" }) });
check("editor create approved with custom slug", r.status === 201 && r.json?.article?.status === "approved" && r.json?.article?.slug === "harness-live-story", { s: r.status, a: r.json?.article });
const liveArticle = r.json?.article;

r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ slug: "harness-live-story", title: "Editor Duplicate Slug Story" }) });
check("D-03 duplicate slug POST 409", r.status === 409 && r.json?.code === "SLUG_TAKEN", { s: r.status, j: r.json });

r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ slug: "harness-second-story", title: "Editor Second Story", status: "draft" }) });
const secondId = r.json?.article?.id;
check("editor draft create", r.status === 201 && r.json?.article?.status === "draft", r.status);

r = await call("PATCH", `/api/admin/articles/${secondId}`, { token: editorTok, body: { slug: "harness-live-story" } });
check("D-03 duplicate slug PATCH 409", r.status === 409 && r.json?.code === "SLUG_TAKEN", r.status);

// ---------- Idempotency (D-07) ----------
const idemBody = validBody({ title: "Idempotent Submission Story", idempotencyKey: "harness-idem-key-1" });
r = await call("POST", "/api/admin/articles", { token: editorTok, body: idemBody });
const idemId = r.json?.article?.id;
check("idempotent first POST 201", r.status === 201 && Boolean(idemId), r.status);
r = await call("POST", "/api/admin/articles", { token: editorTok, body: idemBody });
check("idempotent retry deduplicated same id", (r.status === 200 || r.status === 201) && r.json?.article?.id === idemId && r.json?.deduplicated === true, { s: r.status, j: r.json });
r = await call("GET", "/api/admin/articles?q=Idempotent%20Submission&limit=10", { token: editorTok });
check("idempotent retry created exactly one article", (r.json?.articles || []).filter((a: any) => a.id === idemId).length === 1, r.json?.articles?.length);

// ---------- Optimistic concurrency (D-07) ----------
r = await call("PATCH", `/api/admin/articles/${secondId}`, { token: editorTok, body: { title: "Stale Write Attempt Title", expectedUpdatedAt: "2099-01-01T00:00:00.000Z" } });
check("stale expectedUpdatedAt 409", r.status === 409 && r.json?.code === "STALE_VERSION", r.status);

// ---------- Reporter restrictions on live article (D-01) ----------
r = await call("PATCH", `/api/admin/articles/${liveArticle.id}`, { token: reporterTok, body: { scheduledAt: new Date(Date.now() + 3600_000).toISOString() } });
check("reporter reschedule live article 403", r.status === 403, r.status);

r = await call("PATCH", `/api/admin/articles/${liveArticle.id}`, { token: reporterTok, body: { breaking: true } });
check("reporter promote live article to breaking 403", r.status === 403, r.status);

r = await call("PATCH", `/api/admin/articles/${liveArticle.id}`, { token: reporterTok, body: { isDeleted: true } });
check("reporter archive 403", r.status === 403, r.status);

// ---------- Archive / restore (Phase 4) ----------
r = await call("PATCH", `/api/admin/articles/${liveArticle.id}`, { token: editorTok, body: { isDeleted: true } });
check("editor archive 200", r.status === 200 && r.json?.article?.isDeleted === true, r.status);
r = await call("GET", "/api/admin/articles?deleted=1&limit=100", { token: editorTok });
check("trash list contains archived article", (r.json?.articles || []).some((a: any) => a.id === liveArticle.id), r.json?.articles?.length);
r = await call("PATCH", `/api/admin/articles/${liveArticle.id}`, { token: editorTok, body: { isDeleted: false } });
check("editor restore from trash 200", r.status === 200 && r.json?.article?.isDeleted === false, r.status);

// ---------- Existing article preservation + unpublish ----------
r = await call("PATCH", `/api/admin/articles/${liveArticle.id}`, { token: editorTok, body: { status: "draft" } });
check("unpublish keeps title/content", r.status === 200 && r.json?.article?.title === "Editor Live Story One" && (r.json?.article?.content || "").includes("Harness body"), r.json?.article?.title);

// ---------- Revision restore cannot re-publish as reporter ----------
r = await call("PATCH", `/api/admin/articles/${secondId}`, { token: editorTok, body: { status: "approved" } });
const draftRevision = (r.json?.article?.revisions || []).filter((rev: any) => rev.status === "draft").pop();
check("editor approve second article (revision captured)", r.status === 200 && Boolean(draftRevision?.id), r.status);
r = await call("POST", `/api/admin/articles/${secondId}/restore-revision`, { token: reporterTok, body: { revisionId: draftRevision.id } });
check("reporter restore pre-approval revision stays non-live", r.status === 200 && r.json?.article?.status !== "approved", r.json?.article?.status);
// also: restoring an APPROVED snapshot as reporter must demote to pending
r = await call("GET", "/api/admin/articles?q=harness-second&limit=10", { token: editorTok });
check("second article still in admin list after restore", (r.json?.articles || []).some((a: any) => a.id === secondId), r.status);

// ---------- Scheduled article stored with future gate ----------
const futureIso = new Date(Date.now() + 2 * 3600_000).toISOString();
r = await call("POST", "/api/admin/articles", { token: adminTok, body: validBody({ title: "Scheduled Future Story", status: "approved", scheduledAt: futureIso, slug: "harness-scheduled-story" }) });
check("scheduled approved article stored with scheduledAt", r.status === 201 && r.json?.article?.scheduledAt === futureIso, r.json?.article?.scheduledAt);

// ---------- Ingestion convert -> draft (editor-authorized workflow only) ----------
r = await call("POST", "/api/admin/ingestion", { token: reporterTok, body: { sourceName: "Harness Wire", title: "Harness wire headline two", description: "Harness wire description text." } });
const feedId = r.json?.feed?.id;
check("ingestion POST 201", r.status === 201 && Boolean(feedId), r.status);
r = await call("POST", `/api/admin/ingestion/${feedId}/convert`, { token: reporterTok, body: {} });
check("convert -> draft, not breaking-live", r.status === 200 && r.json?.article?.status === "draft" && r.json?.article?.breaking === false, r.json?.article);
check("converted article keeps sourceUrl provenance", r.status === 200 && typeof r.json?.article?.sourceUrl === "string" && r.json.article.sourceUrl.length > 0, r.json?.article?.sourceUrl);
r = await call("POST", `/api/admin/ingestion/${feedId}/convert`, { token: reporterTok, body: {} });
check("second convert 409", r.status === 409, r.status);

// ---------- Lead image caption / focal point / watermark ----------
r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ title: "Image Fields Story", slug: "harness-image-fields", primaryImage: "/uploads/test.png", primaryImageAlt: "Test alt", primaryImageCaption: "A test caption", primaryImagePosition: "25% 75%", imageWatermark: true }) });
check("image caption/focal/watermark stored on create", r.status === 201 && r.json?.article?.primaryImageCaption === "A test caption" && r.json?.article?.primaryImagePosition === "25% 75%" && r.json?.article?.imageWatermark === true, r.json?.article);
const imageFieldsId = r.json?.article?.id;
r = await call("PATCH", `/api/admin/articles/${imageFieldsId}`, { token: editorTok, body: { primaryImagePosition: "60% 40%", imageWatermark: false } });
check("image focal/watermark PATCH passthrough", r.status === 200 && r.json?.article?.primaryImagePosition === "60% 40%" && r.json?.article?.imageWatermark === false, r.json?.article);

// ---------- primaryImage: null accepted on create and patch ----------
r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ title: "Null Image Story", slug: "harness-null-image", primaryImage: null }) });
const piCreate = r.json?.article?.primaryImage;
check("POST primaryImage null accepted 201", r.status === 201 && (piCreate === null || piCreate === undefined), { s: r.status, pi: piCreate, j: r.json });
const nullImageId = r.json?.article?.id;
r = await call("PATCH", `/api/admin/articles/${nullImageId}`, { token: editorTok, body: { primaryImage: null } });
check("PATCH primaryImage null accepted 200", r.status === 200 && (r.json?.article?.primaryImage === null || r.json?.article?.primaryImage === undefined), { s: r.status, j: r.json });
r = await call("PATCH", `/api/admin/articles/${nullImageId}`, { token: editorTok, body: { primaryImage: "/uploads/replaced.png" } });
check("PATCH primaryImage null→url accepted 200", r.status === 200 && r.json?.article?.primaryImage === "/uploads/replaced.png", { s: r.status, j: r.json });
// cleanup: trash then permanent delete
r = await call("PATCH", `/api/admin/articles/${nullImageId}`, { token: editorTok, body: { isDeleted: true } });
check("null image article trashed 200", r.status === 200, { s: r.status, j: r.json });
r = await call("DELETE", `/api/admin/articles/${nullImageId}`, { token: adminTok });
check("null image article cleaned up 200", r.status === 200 && r.json?.success === true, { s: r.status, j: r.json });

// ---------- Permanent delete from Trash (admin+ only, trashed only) ----------
r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ title: "Permanent Delete Fixture", slug: "harness-permanent-delete" }) });
const permDeleteId = r.json?.article?.id;
check("permanent-delete fixture created in draft", r.status === 201 && r.json?.article?.status === "draft", r.status);
r = await call("DELETE", `/api/admin/articles/${permDeleteId}`, { token: editorTok });
check("editor permanent delete 403 (admin only)", r.status === 403, r.status);
r = await call("DELETE", `/api/admin/articles/${permDeleteId}`, { token: adminTok });
check("admin permanent delete of non-trashed article 409", r.status === 409, r.status);
r = await call("PATCH", `/api/admin/articles/${permDeleteId}`, { token: editorTok, body: { isDeleted: true } });
check("fixture moved to Trash", r.status === 200 && r.json?.article?.isDeleted === true, r.status);
r = await call("DELETE", `/api/admin/articles/${permDeleteId}`, { token: reporterTok });
check("reporter permanent delete 403", r.status === 403, r.status);
r = await call("DELETE", `/api/admin/articles/${permDeleteId}`, { token: adminTok });
check("admin permanent delete of trashed article 200", r.status === 200 && r.json?.success === true && r.json?.deletedId === permDeleteId, { s: r.status, j: r.json });
r = await call("GET", "/api/admin/articles?deleted=1&limit=100", { token: adminTok });
check("permanently deleted article gone from Trash", !(r.json?.articles || []).some((a: any) => a.id === permDeleteId), r.json?.articles?.length);
r = await call("DELETE", `/api/admin/articles/${permDeleteId}`, { token: adminTok });
check("permanent delete repeat 404", r.status === 404, r.status);

// ---------- Media upload size ceiling (8 MB decoded) ----------
r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { dataUrl: `data:image/png;base64,${"A".repeat(12_000_000)}`, title: "Oversized Repro" } });
check("oversized image >8MB rejected with clear message", r.status === 400 && String(r.json?.error || "").includes("8 MB"), { s: r.status, j: r.json });

// ---------- Browser upload 400 regression (2026-12-13) ----------
// Browser payloads that previously failed with a generic 400 must now get
// field-specific validation errors, and image/jpg (reported by some
// browsers/cameras) must pass MIME validation and reach the storage step
// (in this harness Supabase is unconfigured, so acceptance is proven by
// the storage-config error replacing the old MIME rejection).
{
  const tinyPngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
  r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { dataUrl: `data:image/png;base64,${tinyPngB64}`, title: "x".repeat(200) } });
  check("upload long title 400 names the title field", r.status === 400 && String(r.json?.error || "").includes("title"), { s: r.status, j: r.json });
  r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { dataUrl: `data:image/png;base64,${tinyPngB64}`, title: "Bad Folder", folder: "media" } });
  check("upload bad folder 400 names the folder field", r.status === 400 && String(r.json?.error || "").includes("folder"), { s: r.status, j: r.json });
  r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { title: "No Image" } });
  check("upload missing dataUrl 400 names the dataUrl field", r.status === 400 && String(r.json?.error || "").includes("dataUrl"), { s: r.status, j: r.json });
  r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { dataUrl: `data:image/jpg;base64,${tinyPngB64}`, title: "Jpg Mime" } });
  check("upload image/jpg passes MIME validation (storage step reached)", String(r.json?.error || "").includes("not configured"), { s: r.status, j: r.json });
  r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { dataUrl: `data:image/heic;base64,${tinyPngB64}`, title: "Heic" } });
  check("upload heic rejected with clear MIME message", r.status === 400 && String(r.json?.error || "").includes("Only PNG, JPEG, or WEBP"), { s: r.status, j: r.json });
}

// ---------- Worker preview parity (D-02) ----------
{
  const fixture: any = {
    id: "harness-preview-fixture",
    title: "Preview Fixture Story",
    slug: "harness-preview-story",
    excerpt: "Preview fixture excerpt",
    content: "<p>Preview fixture body.</p>",
    language: "en",
    categoryId: catId,
    category: { id: catId, name: "India", slug: "national", color: "#163C80" },
    subcategory: null,
    authorName: "Harness Editor",
    status: "draft",
    isDeleted: false,
    publishedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    readingTime: 2,
    views: 0, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
    breaking: false, flash: false, featured: false, isEditorial: false, isAstrology: false,
    isEditorsPick: false, isPremium: false,
    homepagePriority: 50, breakingPriority: 0,
    images: [], tags: [], keyHighlights: [], keyTakeaways: [],
  };
  SEED_ARTICLES.unshift(fixture);
  try {
    const localEnv = { LOCAL_READ_ONLY: "true" };
    r = await callWorker("GET", "/api/news/articles/harness-preview-story?preview=1", { envOverride: localEnv });
    check("D-02 Worker preview anon 404", r.status === 404, r.status);
    r = await callWorker("GET", "/api/news/articles/harness-preview-story?preview=1", { token: editorTok, envOverride: localEnv });
    check("D-02 Worker preview staff 200 + preview flag", r.status === 200 && r.json?.preview === true && r.json?.article?.slug === "harness-preview-story", { s: r.status, j: r.json });
    r = await callWorker("GET", "/api/news/articles/harness-preview-story", { token: editorTok, envOverride: localEnv });
    check("D-02 Worker draft without preview 404", r.status === 404, r.status);
  } finally {
    const idx = SEED_ARTICLES.indexOf(fixture);
    if (idx >= 0) SEED_ARTICLES.splice(idx, 1);
  }
}

// ---------- Media reference safety (delete guard + replace rewrite) ----------
{
  const refAsset: any = store.addMediaAsset({
    title: "Reference Safety Fixture",
    url: "/uploads/ref-safety-fixture.png",
    altText: "Ref fixture",
    credit: "Harness",
    folder: "news",
    storage: "local",
    mimeType: "image/png",
  });
  r = await call("POST", "/api/admin/articles", { token: editorTok, body: validBody({ title: "Media Reference Story", slug: "harness-media-ref", status: "draft", primaryImage: refAsset.url, content: `<p>Body.</p><img src="${refAsset.url}" alt="inline ref" />` }) });
  const refArticleId = r.json?.article?.id;
  check("media ref fixture article created", r.status === 201, r.status);
  const refs = countMediaReferences(store.articles, refAsset.url);
  check("media references counted (lead + images + inline)", refs === 3, refs);
  r = await call("DELETE", `/api/admin/media/${refAsset.id}`, { token: adminTok });
  check("media delete blocked while referenced 409", r.status === 409 && r.json?.references === 3, { s: r.status, j: r.json });
  const rewritten = replaceMediaReferences(store.articles, refAsset.url, "/uploads/ref-safety-replaced.png");
  check("media replace rewrites all references", rewritten.articlesUpdated === 1 && rewritten.referencesReplaced === 3, rewritten);
  const after = store.articles.find((a: any) => a.id === refArticleId);
  check("article refs point at replaced URL", after?.primaryImage === "/uploads/ref-safety-replaced.png" && (after?.content || "").includes("/uploads/ref-safety-replaced.png"), after?.primaryImage);
  refAsset.url = "/uploads/ref-safety-replaced.png";
  r = await call("DELETE", `/api/admin/media/${refAsset.id}`, { token: adminTok });
  check("media delete blocked after replace (still referenced) 409", r.status === 409, r.status);
  // cleanup: remove article refs by deleting the article, then asset deletes cleanly
  store.articles = store.articles.filter((a: any) => a.id !== refArticleId);
  r = await call("DELETE", `/api/admin/media/${refAsset.id}`, { token: adminTok });
  check("media delete succeeds when unreferenced", r.status === 200 && r.json?.deleted === true, { s: r.status, j: r.json });
}

// ---------- Breaking ticker ordering + toggle (public pipeline) ----------
// Note: in this harness the Worker bootstrap reads SEED_ARTICLES (no
// Supabase/KV), so ticker fixtures are seeded directly; the Express live
// pipeline (create→ticker→toggle) is verified against the running server.
{
  const H = 3600 * 1000;
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const mkBreaking = (over: Record<string, any>) => {
    const { id: rawId, ...rest } = over;
    return {
    id: `brk-${rawId}`,
    title: `Breaking ${over.id}`,
    slug: `breaking-${over.id}`,
    excerpt: "Breaking fixture excerpt",
    content: "<p>Breaking fixture body paragraph.</p>",
    language: "en",
    categoryId: catId,
    category: { id: catId, name: "India", slug: "national", color: "#163C80" },
    subcategory: null,
    authorName: "Harness Editor",
    status: "approved",
    isDeleted: false,
    breaking: true,
    breakingPriority: 50,
    publishedAt: iso(now - 2 * H),
    createdAt: iso(now - 2 * H),
    readingTime: 2,
    views: 0, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
    flash: false, featured: false, isEditorial: false, isAstrology: false,
    isEditorsPick: false, isPremium: false,
    homepagePriority: 50,
    images: [], tags: [], keyHighlights: [], keyTakeaways: [],
    ...rest,
    } as any;
  };
  const older = mkBreaking({ id: "older95", breakingPriority: 95, publishedAt: iso(now - 20 * H), createdAt: iso(now - 20 * H) });
  const newer = mkBreaking({ id: "newer10", breakingPriority: 10, publishedAt: iso(now - 1 * H), createdAt: iso(now - 1 * H) });
  const draftBrk = mkBreaking({ id: "draftbrk", status: "draft", breakingPriority: 99, publishedAt: iso(now - 1 * H), createdAt: iso(now - 1 * H) });
  SEED_ARTICLES.unshift(older, newer, draftBrk);
  try {
    const boot = await callWorker("GET", "/api/news/bootstrap");
    const tickerIds = (boot.json?.breakingTicker || []).map((a: any) => a.id);
    const io = tickerIds.indexOf("brk-older95");
    const inx = tickerIds.indexOf("brk-newer10");
    check("breaking ticker ordered by breakingPriority desc", io >= 0 && inx >= 0 && io < inx, tickerIds);
    check("draft breaking article absent from ticker", !tickerIds.includes("brk-draftbrk"), tickerIds);
    older.breaking = false;
    const boot2 = await callWorker("GET", "/api/news/bootstrap");
    check("breaking toggle OFF removes from public ticker", !(boot2.json?.breakingTicker || []).some((a: any) => a.id === "brk-older95"), (boot2.json?.breakingTicker || []).map((a: any) => a.id));
  } finally {
    for (const f of [older, newer, draftBrk]) {
      const idx = SEED_ARTICLES.indexOf(f);
      if (idx >= 0) SEED_ARTICLES.splice(idx, 1);
    }
  }
}

// ---------- 72h retention purge boundaries ----------
{
  const H = 3600 * 1000;
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const mkFixture = (over: Record<string, any>) => {
    const { id: rawId, ...rest } = over;
    return {
    id: `ret-${rawId}`,
    title: `Retention ${over.id}`,
    slug: `retention-${over.id}`,
    excerpt: "Retention fixture excerpt",
    content: "<p>Retention fixture body.</p>",
    language: "en",
    categoryId: catId,
    category: { id: catId, name: "India", slug: "national", color: "#163C80" },
    subcategory: null,
    authorName: "Harness Editor",
    status: "draft",
    isDeleted: false,
    publishedAt: iso(now - 200 * H),
    createdAt: iso(now - 200 * H),
    readingTime: 2,
    views: 0, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
    breaking: false, flash: false, featured: false, isEditorial: false, isAstrology: false,
    isEditorsPick: false, isPremium: false,
    homepagePriority: 50, breakingPriority: 0,
    images: [], tags: [], keyHighlights: [], keyTakeaways: [],
    ...rest,
    } as any;
  };
  const fixtures = [
    mkFixture({ id: "draft-71h59", dateModified: iso(now - (72 * H - 60 * 1000)) }),
    mkFixture({ id: "draft-72h00", dateModified: iso(now - 72 * H) }),
    mkFixture({ id: "draft-72h01", dateModified: iso(now - (72 * H + 60 * 1000)) }),
    mkFixture({ id: "pending-old-submit", status: "pending", submittedAt: iso(now - 100 * H), dateModified: iso(now - 1 * H) }),
    mkFixture({ id: "pending-fresh-submit", status: "pending", submittedAt: iso(now - 1 * H), dateModified: iso(now - 100 * H) }),
    mkFixture({ id: "rejected-73h", status: "rejected", rejectedAt: iso(now - 73 * H), dateModified: iso(now - 73 * H) }),
    mkFixture({ id: "resubmitted", status: "pending", submittedAt: iso(now - 30 * 60000), rejectedAt: iso(now - 90 * H), dateModified: iso(now - 30 * 60000) }),
    mkFixture({ id: "approved-ancient", status: "approved", dateModified: iso(now - 500 * H) }),
    mkFixture({ id: "trashed-draft-ancient", isDeleted: true, dateModified: iso(now - 500 * H) }),
    mkFixture({ id: "archived-ancient", status: "archived", dateModified: iso(now - 500 * H) }),
  ];
  for (const f of fixtures) store.articles.unshift(f);
  store.articleComments.push({ id: "ret-comment-1", articleId: "ret-draft-72h01", userId: "u1", userName: "Harness", content: "fixture comment", status: "approved", createdAt: iso(now - 72 * H) } as any);
  const mediaBefore = store.mediaAssets.length;

  const dry = runRetentionPurge(store as any, { nowMs: now, dryRun: true });
  const dryIds = dry.candidates.map((c) => c.id).sort();
  check("retention dry-run finds exact boundary set", JSON.stringify(dryIds) === JSON.stringify(["ret-draft-72h00", "ret-draft-72h01", "ret-pending-old-submit", "ret-rejected-73h"]), dryIds);
  check("retention dry-run deletes nothing", store.articles.some((a: any) => a.id === "ret-draft-72h01"), dry.deletedIds);

  const real = runRetentionPurge(store as any, { nowMs: now });
  check("retention real run deletes boundary set", JSON.stringify(real.deletedIds.slice().sort()) === JSON.stringify(dryIds), real.deletedIds);
  check("retention keeps published/trashed/archived/fresh", ["ret-approved-ancient", "ret-trashed-draft-ancient", "ret-archived-ancient", "ret-draft-71h59", "ret-pending-fresh-submit", "ret-resubmitted"].every((id) => store.articles.some((a: any) => a.id === id)), "survivors");
  check("retention removes purged article comments", !store.articleComments.some((c: any) => c.articleId === "ret-draft-72h01"), store.articleComments.length);
  check("retention never deletes media assets", store.mediaAssets.length === mediaBefore, { before: mediaBefore, after: store.mediaAssets.length });
  const again = runRetentionPurge(store as any, { nowMs: now });
  check("retention idempotent second run", again.deletedIds.length === 0 && again.candidates.length === 0, again);
  const cleanup = findRetentionCandidates(store.articles.filter((a: any) => String(a.id).startsWith("ret-")), now + 500 * H, 50).map((c) => c.id);
  for (const id of cleanup) {
    const idx = store.articles.findIndex((a: any) => a.id === id);
    if (idx >= 0) store.articles.splice(idx, 1);
  }
}

// --- R2 account-id resolution regression (2026-12-13 closure) ---
// Defect: R2_ACCOUNT_ID held a non-account ID; the S3 endpoint TLS handshake
// failed for the unknown-tenant host while CLOUDFLARE_ACCOUNT_ID held the
// real account. Resolution must fall back across both variables, in order,
// deduped; no network call is made by these assertions.
{
  const { r2AccountIdCandidates, isR2Configured } = await import("./src/server/integrations.ts");
  const saved = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  };
  try {
    process.env.R2_ACCOUNT_ID = "wrong00000000000000000000000000";
    process.env.CLOUDFLARE_ACCOUNT_ID = "real11111111111111111111111111";
    check("r2 candidates keep R2 first then CLOUDFLARE fallback", JSON.stringify(r2AccountIdCandidates()) === JSON.stringify(["wrong00000000000000000000000000", "real11111111111111111111111111"]), r2AccountIdCandidates());
    process.env.R2_ACCOUNT_ID = "real11111111111111111111111111";
    check("r2 candidates dedupe identical ids", r2AccountIdCandidates().length === 1, r2AccountIdCandidates());
    delete process.env.R2_ACCOUNT_ID;
    check("r2 candidates fall back to CLOUDFLARE_ACCOUNT_ID alone", JSON.stringify(r2AccountIdCandidates()) === JSON.stringify(["real11111111111111111111111111"]), r2AccountIdCandidates());
    process.env.R2_BUCKET_NAME = ""; process.env.R2_ACCESS_KEY_ID = ""; process.env.R2_SECRET_ACCESS_KEY = "";
    check("r2 not configured without bucket/keys", isR2Configured() === false);
    process.env.R2_BUCKET_NAME = "bucket"; process.env.R2_ACCESS_KEY_ID = "ak"; process.env.R2_SECRET_ACCESS_KEY = "sk";
    check("r2 configured with fallback account id", isR2Configured() === true);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

console.log(`\nARTICLE-MANAGEMENT HARNESS: ${pass} passed, ${fail} failed`);
if (failedNames.length) console.log("FAILED:", failedNames.join(" | "));
process.exit(fail > 0 ? 1 : 0);
