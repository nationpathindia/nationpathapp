// R2 media-management local harness: fake in-memory R2 binding only.
// No Supabase env (in-memory store), no production objects, no network R2.
process.env.SESSION_SECRET = "r2-media-harness-secret-123456";
process.env.LOCAL_MODE = "true";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.GEMINI_API_KEY = "";

const { store } = await import("./src/server/store.ts");
const worker = await import("./src/worker.ts");
const { handleStoreBackedApi } = await import("./src/server/workerApi.ts");
const { countOtherCmsReferences, deriveR2ObjectKey, claimMediaUpload, computeMediaContentHash } = await import("./src/server/mediaRefs.ts");
const { describeImageSource, uploadMediaWithProgress } = await import("./src/client/utils/imageUpload.ts");

const SECRET = process.env.SESSION_SECRET;
store.setSessionSecret(SECRET);
const PUBLIC_BASE = "https://media.nationpathindia.com";

const objects = new Map<string, { size: number }>();
let failDelete = false;
const failDeleteKeys = new Set<string>();
let headHook: ((key: string) => void) | null = null;
const fakeR2 = {
  async put(key: string, value: any) {
    objects.set(key, { size: value?.byteLength ?? value?.length ?? 1 });
    return { key };
  },
  async head(key: string) {
    headHook?.(key);
    return objects.has(key) ? { key, size: objects.get(key)!.size } : null;
  },
  async delete(key: string) {
    if (failDelete || failDeleteKeys.has(key)) throw new Error("simulated R2 outage");
    objects.delete(key);
  },
};

const baseEnv: Record<string, unknown> = {
  SESSION_SECRET: SECRET,
  APP_URL: "https://nationpathindia.com",
  R2_PUBLIC_URL: PUBLIC_BASE,
  R2: fakeR2,
};

function seedUser(name: string, email: string, role: string) {
  const r: any = store.createUserByAdmin({ name, email, password: "HarnessPass123!", role } as any);
  if (r.error || !r.user) throw new Error(`seed failed for ${email}: ${r.error || "no user"}`);
  return r.user;
}
const admin = seedUser("R2 Harness Admin", "r2harness-admin@example.com", "admin");
const editor = seedUser("R2 Harness Editor", "r2harness-editor@example.com", "editor");
const reporter = seedUser("R2 Harness Reporter", "r2harness-reporter@example.com", "reporter");
const reader = seedUser("R2 Harness Reader", "r2harness-reader@example.com", "user");
const adminTok = store.signToken(admin.id);
const editorTok = store.signToken(editor.id);
const reporterTok = store.signToken(reporter.id);
const readerTok = store.signToken(reader.id);
for (const s of store.newsSources) s.isActive = false;
const catId = store.categories[0].id;

let pass = 0, fail = 0;
const failedNames: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failedNames.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}
async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers["authorization"] = `Bearer ${opts.token}`;
  let bodyText: string | undefined;
  if (opts.body !== undefined) { bodyText = JSON.stringify(opts.body); headers["content-type"] = "application/json"; }
  const req = new Request(`https://nationpathindia.com${path}`, { method, headers, body: bodyText });
  const res = await handleStoreBackedApi(req, { ...baseEnv } as any);
  const text = res ? await res.text() : "";
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: res?.status ?? 0, json, text };
}
async function callMultipart(path: string, opts: { token?: string; form: FormData }) {
  const headers: Record<string, string> = {};
  if (opts.token) headers["authorization"] = `Bearer ${opts.token}`;
  const req = new Request(`https://nationpathindia.com${path}`, { method: "POST", headers, body: opts.form });
  const res = await handleStoreBackedApi(req, { ...baseEnv } as any);
  const text = res ? await res.text() : "";
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: res?.status ?? 0, json, text };
}
const keyOf = (url: string) => url.slice(PUBLIC_BASE.length + 1);

// ---------- display helpers (default image + filename/label) ----------
{
  const r2info = describeImageSource(`${PUBLIC_BASE}/news/123-abcd.webp`);
  check("display: R2 filename readable", r2info.filename === "123-abcd.webp" && r2info.isR2 && r2info.kind === "r2", r2info);
  const localInfo = describeImageSource("/src/assets/images/hero_parliament_india_1796214376155.jpg");
  check("display: local default distinguished from R2", localInfo.kind === "local-default" && !localInfo.isR2 && localInfo.filename === "hero_parliament_india_1796214376155.jpg" && /Local default/.test(localInfo.label), localInfo);
  const emptyInfo = describeImageSource("");
  check("display: empty state", emptyInfo.kind === "empty" && emptyInfo.filename === "", emptyInfo);
  const extInfo = describeImageSource("https://images.unsplash.com/photo-1?w=800");
  check("display: external labelled", extInfo.kind === "external" && extInfo.filename === "photo-1", extInfo);
}

// ---------- R2 key derivation (path-traversal safety) ----------
{
  check("key: valid nested key", deriveR2ObjectKey(`${PUBLIC_BASE}/news/a-b.png`, PUBLIC_BASE) === "news/a-b.png");
  check("key: wrong host rejected", deriveR2ObjectKey("https://evil.example.com/news/a.png", PUBLIC_BASE) === null);
  check("key: traversal rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/../secret.png`, PUBLIC_BASE) === null);
  check("key: encoded traversal rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/%2e%2e/secret.png`, PUBLIC_BASE) === null);
  check("key: empty key rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/`, PUBLIC_BASE) === null);
  check("key: backslash rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/news\\a.png`, PUBLIC_BASE) === null);
  check("key: query suffix rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/news/a.png?v=2`, PUBLIC_BASE) === null);
  check("key: hash suffix rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/news/a.png#frag`, PUBLIC_BASE) === null);
  check("key: encoded slash rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/news%2fa.png`, PUBLIC_BASE) === null);
  check("key: encoded backslash rejected", deriveR2ObjectKey(`${PUBLIC_BASE}/news%5ca.png`, PUBLIC_BASE) === null);
  check("other-cms refs counted", countOtherCmsReferences({ stories: [{ coverImage: "u1" }], ads: [{ imageUrl: "u1" }], posters: [{ imageUrl: "u2", carouselSlides: [{ imageUrl: "u1" }] }] }, "u1") === 3);
}

// ---------- upload success + failure ----------
const tinyPngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
let uploadedAsset: any = null;
{
  const r = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { dataUrl: `data:image/png;base64,${tinyPngB64}`, title: "R2 Harness Upload", folder: "news" } });
  uploadedAsset = r.json?.asset;
  check("upload: admin upload succeeds with storage=r2", r.status === 201 && uploadedAsset?.storage === "r2", { s: r.status, j: r.json });
  check("upload: object stored in fake R2 at derived key", !!uploadedAsset?.url && objects.has(keyOf(uploadedAsset.url)), uploadedAsset?.url);
  check("upload: URL is on public media base", String(uploadedAsset?.url || "").startsWith(`${PUBLIC_BASE}/`), uploadedAsset?.url);

  const bad = await call("POST", "/api/admin/media/upload", { token: adminTok, body: { title: "No image data" } });
  check("upload: missing dataUrl rejected 400", bad.status === 400, bad.status);
  const unauth = await call("POST", "/api/admin/media/upload", { body: { dataUrl: `data:image/png;base64,${tinyPngB64}`, title: "Anon" } });
  check("upload: unauthenticated rejected 401", unauth.status === 401, unauth.status);
  const readerUp = await call("POST", "/api/admin/media/upload", { token: readerTok, body: { dataUrl: `data:image/png;base64,${tinyPngB64}`, title: "Reader" } });
  check("upload: non-staff reader rejected", readerUp.status === 401 || readerUp.status === 403, readerUp.status);
}

// ---------- multipart upload route wiring ----------
{
  const form = new FormData();
  form.append("file", new Blob([Buffer.from(tinyPngB64, "base64")], { type: "image/png" }), "multipart-probe.png");
  form.append("title", "R2 Harness Multipart");
  form.append("folder", "news");
  form.append("width", "1");
  form.append("height", "1");
  const mp = await callMultipart("/api/admin/media/upload", { token: adminTok, form });
  const mpAsset = mp.json?.asset;
  check("multipart upload: 201 with storage=r2", mp.status === 201 && mpAsset?.storage === "r2", { s: mp.status, j: mp.json });
  check("multipart upload: object stored in fake R2", !!mpAsset?.url && objects.has(keyOf(mpAsset.url)), mpAsset?.url);
  check("multipart upload: metadata preserved", mpAsset?.title === "R2 Harness Multipart", mpAsset?.title);

  const missing = new FormData();
  missing.append("title", "No file");
  const mpBad = await callMultipart("/api/admin/media/upload", { token: adminTok, form: missing });
  check("multipart upload: missing file rejected 400", mpBad.status === 400, mpBad.status);

  if (mpAsset?.id) {
    const mpDel = await call("DELETE", `/api/admin/media/${mpAsset.id}`, { token: adminTok });
    check("multipart upload: delete 200 + row/object gone", mpDel.status === 200 && !objects.has(keyOf(mpAsset.url)) && !store.mediaAssets.find((m: any) => m.id === mpAsset.id), { s: mpDel.status });
  }
}

// ---------- upload progress mechanism (fake XHR; completion only on 2xx) ----------
{
  const progressSeen: number[] = [];
  class FakeXHR {
    upload: any = {};
    status = 0;
    responseText = "";
    onload: any = null;
    onerror: any = null;
    open() {}
    setRequestHeader() {}
    send() {
      this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
      this.upload.onprogress?.({ lengthComputable: true, loaded: 100, total: 100 });
      this.status = 201;
      this.responseText = JSON.stringify({ url: `${PUBLIC_BASE}/news/fake-xhr.png`, storage: "r2" });
      this.onload?.();
    }
  }
  (globalThis as any).XMLHttpRequest = FakeXHR;
  const json: any = await uploadMediaWithProgress({ dataUrl: `data:image/png;base64,${tinyPngB64}`, title: "Progress Probe" }, adminTok, (pct) => progressSeen.push(pct));
  check("progress: callbacks fire 50 -> 100 before resolve", progressSeen.join(",") === "50,100", progressSeen);
  check("progress: resolves with server url after completion", json?.url === `${PUBLIC_BASE}/news/fake-xhr.png`, json);
  delete (globalThis as any).XMLHttpRequest;
}

// ---------- unauthorized deletion rejection ----------
{
  const before = objects.has(keyOf(uploadedAsset.url));
  const rEditor = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: editorTok });
  check("delete: editor (staff, non-admin) rejected 403", rEditor.status === 403, rEditor.status);
  const rReader = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: readerTok });
  check("delete: reader rejected 403", rReader.status === 403, rReader.status);
  const rAnon = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, {});
  check("delete: unauthenticated rejected 401", rAnon.status === 401, rAnon.status);
  check("delete: rejected attempts keep object + record", objects.has(keyOf(uploadedAsset.url)) === before && !!store.mediaAssets.find((m: any) => m.id === uploadedAsset.id));
}

// ---------- reference protection: published / draft / pending / other CMS ----------
const createdArticleIds: string[] = [];
async function makeArticle(token: string, over: Record<string, unknown>) {
  const r = await call("POST", "/api/admin/articles", {
    token,
    body: { title: "R2 Harness Ref Article", excerpt: "Harness excerpt long enough for validation.", content: "<p>Harness body content long enough.</p>", categoryId: catId, ...over },
  });
  if (r.json?.article?.id) createdArticleIds.push(r.json.article.id);
  return r;
}
{
  const pub = await makeArticle(adminTok, { title: "R2 Harness Published Ref", status: "approved", primaryImage: uploadedAsset.url });
  check("refs: published fixture created approved", pub.json?.article?.status === "approved", pub.json?.article?.status);
  let r = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("refs: published article blocks deletion 409", r.status === 409 && r.json?.code === "MEDIA_REFERENCED" && r.json?.references >= 1, { s: r.status, j: r.json });
  check("refs: blocked delete keeps object + record", objects.has(keyOf(uploadedAsset.url)) && !!store.mediaAssets.find((m: any) => m.id === uploadedAsset.id));

  const draft = await makeArticle(editorTok, { title: "R2 Harness Draft Ref", status: "draft", content: `<p>Body text here.</p><img src="${uploadedAsset.url}" alt="inline" />` });
  check("refs: draft fixture created", draft.status === 201, draft.status);
  r = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("refs: draft inline reference blocks deletion 409", r.status === 409, r.status);

  const pending = await makeArticle(editorTok, { title: "R2 Harness Pending Ref", status: "pending", primaryImage: uploadedAsset.url });
  check("refs: pending fixture created", pending.json?.article?.status === "pending", pending.json?.article?.status);
  r = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("refs: pending reference blocks deletion 409", r.status === 409, r.status);

  const storyFixture: any = { id: "story-r2-harness", title: "Harness Story", slug: "r2-harness-story", categorySlug: "national", storyMode: "evergreen", coverImage: uploadedAsset.url, status: "published", views: 0, shares: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), slides: [], author: "Harness" };
  store.stories.push(storyFixture);
  r = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("refs: story cover reference blocks deletion 409", r.status === 409, r.status);
  store.stories = store.stories.filter((s: any) => s.id !== storyFixture.id);
}

// ---------- R2 failure preserves record, then retry succeeds ----------
{
  // Detach articles so the asset is unreferenced for the failure/retry path.
  for (const id of createdArticleIds) {
    const a: any = store.articles.find((x: any) => x.id === id);
    if (a) { a.primaryImage = ""; a.storyImage = ""; a.bannerImage = ""; a.images = []; a.content = "<p>Detached by harness.</p>"; }
  }
  failDelete = true;
  let r = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("failure: R2 delete error surfaces 502 R2_DELETE_FAILED", r.status === 502 && r.json?.code === "R2_DELETE_FAILED", { s: r.status, j: r.json });
  check("failure: record + object preserved after R2 failure", !!store.mediaAssets.find((m: any) => m.id === uploadedAsset.id) && objects.has(keyOf(uploadedAsset.url)));
  failDelete = false;
  r = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("failure: retry after R2 recovery succeeds", r.status === 200 && r.json?.deleted === true && r.json?.r2ObjectDeleted === true, { s: r.status, j: r.json });
  check("delete: object + record gone after success", !objects.has(keyOf(uploadedAsset.url)) && !store.mediaAssets.find((m: any) => m.id === uploadedAsset.id));

  const again = await call("DELETE", `/api/admin/media/${uploadedAsset.id}`, { token: adminTok });
  check("repeat: second deletion is safe 404 MEDIA_NOT_FOUND", again.status === 404 && again.json?.code === "MEDIA_NOT_FOUND", { s: again.status, j: again.json });
}

// ---------- orphan handling + absent object + non-R2 + traversal asset ----------
{
  objects.set("news/orphan-no-record.png", { size: 10 });
  const orphanVictim: any = store.addMediaAsset({ title: "Orphan Harness Victim", url: `${PUBLIC_BASE}/news/victim.png`, altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  objects.set("news/victim.png", { size: 10 });
  let r = await call("DELETE", `/api/admin/media/${orphanVictim.id}`, { token: adminTok });
  check("orphan: deleting record removes only its object", r.status === 200 && !objects.has("news/victim.png"), { s: r.status, j: r.json });
  check("orphan: unrelated object without record is never swept", objects.has("news/orphan-no-record.png"));

  const absent: any = store.addMediaAsset({ title: "Absent Object Fixture", url: `${PUBLIC_BASE}/news/absent.png`, altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  r = await call("DELETE", `/api/admin/media/${absent.id}`, { token: adminTok });
  check("orphan: already-absent R2 object deletes record cleanly", r.status === 200 && r.json?.r2ObjectsAlreadyAbsent === 1 && !store.mediaAssets.find((m: any) => m.id === absent.id), { s: r.status, j: r.json });

  const localAsset: any = store.addMediaAsset({ title: "Local Harness Asset", url: "/uploads/local-fixture.png", altText: "", credit: "Harness", folder: "news", storage: "local", mimeType: "image/png" });
  r = await call("DELETE", `/api/admin/media/${localAsset.id}`, { token: adminTok });
  check("non-R2: record-only deletion, no R2 object touched", r.status === 200 && r.json?.r2ObjectDeleted === false && !store.mediaAssets.find((m: any) => m.id === localAsset.id), { s: r.status, j: r.json });

  const traversal: any = store.addMediaAsset({ title: "Traversal Fixture", url: `${PUBLIC_BASE}/../secret.png`, altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  r = await call("DELETE", `/api/admin/media/${traversal.id}`, { token: adminTok });
  check("traversal: invalid R2 key rejected 400, record kept", r.status === 400 && r.json?.code === "R2_KEY_INVALID" && !!store.mediaAssets.find((m: any) => m.id === traversal.id), { s: r.status, j: r.json });
  store.deleteMediaAsset(traversal.id);
  objects.delete("news/orphan-no-record.png");
}

// ---------- acceptance: concurrency, ref-race, record-remains, local-url-on-r2 ----------
{
  // Concurrent duplicate deletes serialize: exactly one 200, one safe 404.
  const conc: any = store.addMediaAsset({ title: "Concurrent Fixture", url: `${PUBLIC_BASE}/news/concurrent.png`, altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  objects.set("news/concurrent.png", { size: 5 });
  const [c1, c2] = await Promise.all([
    call("DELETE", `/api/admin/media/${conc.id}`, { token: adminTok }),
    call("DELETE", `/api/admin/media/${conc.id}`, { token: adminTok }),
  ]);
  const cStatuses = [c1.status, c2.status].sort((a, b) => a - b);
  check("concurrent: serialized to one 200 + one safe 404", cStatuses.join(",") === "200,404", cStatuses);
  check("concurrent: object + record consistently gone", !objects.has("news/concurrent.png") && !store.mediaAssets.find((m: any) => m.id === conc.id));

  // Reference created mid-delete (during head preflight) is caught by the recount.
  const race: any = store.addMediaAsset({ title: "Race Fixture", url: `${PUBLIC_BASE}/news/race.png`, altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  objects.set("news/race.png", { size: 5 });
  headHook = (key) => {
    if (key === "news/race.png") {
      store.articles.push({ id: "race-article", primaryImage: race.url, content: "<p>Race.</p>" } as any);
    }
  };
  let r = await call("DELETE", `/api/admin/media/${race.id}`, { token: adminTok });
  headHook = null;
  check("race: reference created mid-delete blocks with 409", r.status === 409 && r.json?.code === "MEDIA_REFERENCED", { s: r.status, j: r.json });
  check("race: object + record intact after blocked race", objects.has("news/race.png") && !!store.mediaAssets.find((m: any) => m.id === race.id));
  store.articles = store.articles.filter((a: any) => a.id !== "race-article");
  r = await call("DELETE", `/api/admin/media/${race.id}`, { token: adminTok });
  check("race: delete succeeds once the race reference is removed", r.status === 200 && !objects.has("news/race.png"), { s: r.status, j: r.json });

  // R2 succeeds but record removal fails: must report 502 R2_DELETED_RECORD_REMAINS, never false success/404.
  const remains: any = store.addMediaAsset({ title: "Record Remains Fixture", url: `${PUBLIC_BASE}/news/remains.png`, altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  objects.set("news/remains.png", { size: 5 });
  (store as any).deleteMediaAsset = () => false;
  r = await call("DELETE", `/api/admin/media/${remains.id}`, { token: adminTok });
  delete (store as any).deleteMediaAsset;
  check("record-remains: 502 R2_DELETED_RECORD_REMAINS reported", r.status === 502 && r.json?.code === "R2_DELETED_RECORD_REMAINS", { s: r.status, j: r.json });
  check("record-remains: object gone, record kept for reconciliation", !objects.has("news/remains.png") && !!store.mediaAssets.find((m: any) => m.id === remains.id));
  const remainsAudit = (store as any).auditLogs?.some((l: any) => l.action === "media.delete_failed" && l.resourceId === remains.id);
  check("record-remains: failure is audit-logged", remainsAudit === true, remainsAudit);
  r = await call("DELETE", `/api/admin/media/${remains.id}`, { token: adminTok });
  check("record-remains: retry reconciles (already-absent object, record removed)", r.status === 200 && r.json?.r2ObjectsAlreadyAbsent === 1 && !store.mediaAssets.find((m: any) => m.id === remains.id), { s: r.status, j: r.json });

  // R2-tagged record pointing at a local path can never enter object deletion.
  const localOnR2: any = store.addMediaAsset({ title: "Local Url On R2 Fixture", url: "/uploads/not-r2.png", altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/png" });
  r = await call("DELETE", `/api/admin/media/${localOnR2.id}`, { token: adminTok });
  check("local-on-r2: rejected 400 R2_KEY_INVALID, record kept", r.status === 400 && r.json?.code === "R2_KEY_INVALID" && !!store.mediaAssets.find((m: any) => m.id === localOnR2.id), { s: r.status, j: r.json });
  store.deleteMediaAsset(localOnR2.id);

  // Master + derivative + original objects are all deleted from the record's own URLs.
  const multi: any = store.addMediaAsset({
    title: "Multi Key Fixture",
    url: `${PUBLIC_BASE}/news/multi.webp`,
    derivativeUrl: `${PUBLIC_BASE}/news/multi.webp`,
    originalUrl: `${PUBLIC_BASE}/news/multi-master.png`,
    altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/webp",
  });
  objects.set("news/multi.webp", { size: 5 });
  objects.set("news/multi-master.png", { size: 5 });
  r = await call("DELETE", `/api/admin/media/${multi.id}`, { token: adminTok });
  check("multi-key: master + derivative objects deleted", r.status === 200 && r.json?.r2KeysDeleted?.length === 2 && !objects.has("news/multi.webp") && !objects.has("news/multi-master.png"), { s: r.status, j: r.json });

  // Partial failure across keys: earlier key deleted, record preserved, retry reconciles.
  const partial: any = store.addMediaAsset({
    title: "Partial Fixture",
    url: `${PUBLIC_BASE}/news/partial.webp`,
    originalUrl: `${PUBLIC_BASE}/news/partial-master.png`,
    altText: "", credit: "Harness", folder: "news", storage: "r2", mimeType: "image/webp",
  });
  objects.set("news/partial.webp", { size: 5 });
  objects.set("news/partial-master.png", { size: 5 });
  failDeleteKeys.add("news/partial-master.png");
  r = await call("DELETE", `/api/admin/media/${partial.id}`, { token: adminTok });
  check("partial: mid-loop failure 502 lists deleted keys, record kept", r.status === 502 && r.json?.code === "R2_DELETE_FAILED" && r.json?.r2KeysDeleted?.includes("news/partial.webp") && !!store.mediaAssets.find((m: any) => m.id === partial.id), { s: r.status, j: r.json });
  check("partial: failed key object remains, deleted key gone", objects.has("news/partial-master.png") && !objects.has("news/partial.webp"));
  failDeleteKeys.clear();
  r = await call("DELETE", `/api/admin/media/${partial.id}`, { token: adminTok });
  check("partial: retry deletes remainder and record (first key already absent)", r.status === 200 && r.json?.r2ObjectsAlreadyAbsent === 1 && !objects.has("news/partial-master.png") && !store.mediaAssets.find((m: any) => m.id === partial.id), { s: r.status, j: r.json });
}

// ---------- extended metadata contract: round-trip ----------
{
  const metaBytes = Buffer.from("metadata-roundtrip-payload-v1");
  const metaHash = await computeMediaContentHash(metaBytes);
  const derivativeA = `${PUBLIC_BASE}/news/meta-roundtrip.webp`;
  const derivativeB = `${PUBLIC_BASE}/news/meta-roundtrip-2x.webp`;
  const base = {
    title: "Metadata Roundtrip",
    url: derivativeA,
    altText: "roundtrip alt",
    credit: "Harness",
    folder: "news" as const,
    storage: "r2" as const,
    mimeType: "image/webp",
    sizeBytes: metaBytes.length,
    width: 320,
    height: 240,
    caption: "A caption",
    description: "A description",
    originalUrl: `${PUBLIC_BASE}/news/meta-roundtrip-master.png`,
    derivativeUrl: derivativeA,
    derivativeUrls: [derivativeA, derivativeB],
    contentHash: metaHash,
    checksumAlgo: "sha256" as const,
    r2Key: "news/meta-roundtrip.webp",
    uploadedBy: "Harness",
  };
  const first = store.addMediaAsset(base);
  check(
    "metadata: extended fields persist (caption/description/dims/original/derivatives/hash/key)",
    first.caption === "A caption" &&
      first.description === "A description" &&
      first.width === 320 &&
      first.height === 240 &&
      first.originalUrl === `${PUBLIC_BASE}/news/meta-roundtrip-master.png` &&
      first.derivativeUrl === derivativeA &&
      first.derivativeUrls?.length === 2 &&
      first.contentHash === metaHash &&
      first.checksumAlgo === "sha256" &&
      first.r2Key === "news/meta-roundtrip.webp",
    { caption: first.caption, derivativeUrls: first.derivativeUrls, contentHash: first.contentHash }
  );

  const updated = store.updateMediaAsset(first.id, {
    caption: "Updated caption",
    description: "Updated description",
    width: 400,
    height: 300,
    derivativeUrls: [derivativeA],
  });
  check(
    "metadata: update round-trips caption/description/dims/derivativeUrls and keeps hash",
    updated?.caption === "Updated caption" &&
      updated?.description === "Updated description" &&
      updated?.width === 400 &&
      updated?.height === 300 &&
      updated?.derivativeUrls?.length === 1 &&
      updated?.contentHash === metaHash &&
      updated?.checksumAlgo === "sha256",
    updated && { caption: updated.caption, derivativeUrls: updated.derivativeUrls, contentHash: updated.contentHash }
  );

  const apiAsset = await call("POST", "/api/admin/media/upload", {
    token: adminTok,
    body: {
      dataUrl: `data:image/png;base64,${tinyPngB64}`,
      title: "API Metadata",
      caption: "API caption",
      description: "API description",
      width: 11,
      height: 22,
      folder: "news",
    },
  });
  const apiId = apiAsset.json?.asset?.id;
  check(
    "metadata: API upload persists caption/description/dimensions",
    apiAsset.status === 201 &&
      apiAsset.json?.asset?.caption === "API caption" &&
      apiAsset.json?.asset?.description === "API description" &&
      apiAsset.json?.asset?.width === 11 &&
      apiAsset.json?.asset?.height === 22,
    apiAsset.json?.asset
  );
  if (apiId) {
    const patched = await call("PATCH", `/api/admin/media/${apiId}`, {
      token: adminTok,
      body: { caption: "Patched caption", description: "Patched description" },
    });
    check(
      "metadata: API PATCH round-trips caption/description",
      patched.status === 200 &&
        patched.json?.asset?.caption === "Patched caption" &&
        patched.json?.asset?.description === "Patched description",
      patched.json?.asset
    );
    store.deleteMediaAsset(apiId);
  }
  store.deleteMediaAsset(first.id);
}

// ---------- server-side duplicate protection / retry-safe uploads ----------
{
  const retryBytes = Buffer.from("retry-safe-duplicate-upload-v1");
  const retryHash = await computeMediaContentHash(retryBytes);
  const retryKeyOf = (hash: string) => `news/retry/${hash}.png`;
  const puts: string[] = [];
  const putOnce = async (key: string) => {
    objects.set(key, { size: retryBytes.length });
    puts.push(key);
    return { url: `${PUBLIC_BASE}/${key}` };
  };
  const assetPatch = {
    title: "Retry Safe",
    storage: "r2" as const,
    mimeType: "image/png",
    contentHash: retryHash,
    checksumAlgo: "sha256" as const,
    folder: "news" as const,
    altText: "",
    credit: "Harness",
  };
  const uploadAttempt = async () => {
    const claim = await claimMediaUpload({
      assets: store.mediaAssets,
      data: retryBytes,
      keyOf: retryKeyOf,
      objectExists: (key) => objects.has(key),
    });
    if (claim.action === "return-existing") return claim.existing!;
    if (claim.action === "reuse-object") {
      return store.addMediaAsset({ ...assetPatch, url: `${PUBLIC_BASE}/${claim.key}`, r2Key: claim.key });
    }
    const uploaded = await putOnce(claim.key);
    return store.addMediaAsset({ ...assetPatch, url: uploaded.url, r2Key: claim.key });
  };

  const first = await uploadAttempt();
  const putsAfterFirst = puts.length;
  const second = await uploadAttempt();
  check(
    "duplicate: same content returns existing without a new R2 put or DB row",
    second.id === first.id &&
      puts.length === putsAfterFirst &&
      store.mediaAssets.filter((m) => m.contentHash === retryHash).length === 1,
    { id: second.id, firstId: first.id, puts }
  );

  store.deleteMediaAsset(first.id);
  const third = await uploadAttempt();
  check(
    "retry: lost row reuses the existing R2 object and inserts exactly one row",
    third.id !== first.id &&
      puts.length === putsAfterFirst &&
      objects.has(retryKeyOf(retryHash)) &&
      store.mediaAssets.filter((m) => m.contentHash === retryHash).length === 1,
    { id: third.id, puts }
  );

  const collision = store.addMediaAsset({
    title: "Hash Collision Victim",
    url: `${PUBLIC_BASE}/news/collision-victim.png`,
    altText: "",
    credit: "Harness",
    folder: "news",
    storage: "r2",
    mimeType: "image/png",
    contentHash: "deadbeef".repeat(8),
    checksumAlgo: "sha256",
    r2Key: "news/collision-victim.png",
  });
  const blocked = store.updateMediaAsset(third.id, { contentHash: collision.contentHash });
  check(
    "duplicate: update refuses a colliding content hash and keeps the original",
    blocked === null &&
      store.mediaAssets.find((m) => m.id === third.id)?.contentHash === retryHash,
    { blocked: blocked?.id, original: store.mediaAssets.find((m) => m.id === third.id)?.contentHash }
  );
  store.deleteMediaAsset(collision.id);
  store.deleteMediaAsset(third.id);
}

// ---------- cleanup fixtures ----------
store.articles = store.articles.filter((a: any) => !createdArticleIds.includes(a.id));

console.log(`\n=== R2 media-management harness: ${pass} passed, ${fail} failed ===`);
if (failedNames.length) console.log("failed:", failedNames.join(" | "));
process.exit(fail ? 1 : 0);
