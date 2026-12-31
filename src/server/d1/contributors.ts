// Contributors Intelligence API (D1) — News & Reporter Analytics.
// Mounted on /api/admin/contributors/* by production.ts and testWorker.ts.
import { D1Database } from "./types";
import { verifyToken } from "./auth";
import { shortTtlCache } from "./app";

const STAFF_ROLES = new Set(["superadmin", "admin", "editor"]);

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}
function bad(msg: string) { return json({ error: msg }, 400); }
function notFound(msg = "not found") { return json({ error: msg }, 404); }

function getToken(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7) : auth;
}

async function resolveStaff(db: D1Database, sessionSecret: string, token: string) {
  const decoded = verifyToken(token, sessionSecret);
  if (!decoded) return null;
  const row = await db.prepare("SELECT id, name, role, is_active FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1").bind(decoded.sub, decoded.sub).first<any>();
  if (!row || row.is_active === 0 || row.is_active === false) return null;
  if (!STAFF_ROLES.has(String(row.role || ""))) return null;
  return { userId: String(row.id), role: String(row.role), userName: String(row.name || "") };
}

export async function handleContributorsApi(db: D1Database, req: Request, url: URL, path: string, sessionSecret = ""): Promise<Response | null> {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[1] !== "admin" || parts[2] !== "contributors") return null;

  const token = getToken(req);
  const resolved = await resolveStaff(db, sessionSecret, token);
  if (!resolved) return json({ error: "Unauthorized" }, 401);

  const isReporter = resolved.role === "reporter";
  const isEditorPlus = ["superadmin", "admin", "editor"].includes(resolved.role);

  // Only editors+ can see all contributors; reporters see only themselves
  const seg3 = parts[3];
  const id = parts[4];

  // GET /api/admin/contributors/overview
  if (seg3 === "overview" && !id) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

    const cachedOverview = shortTtlCache.get("contributors-overview");
    if (cachedOverview && cachedOverview.expires > Date.now()) return json(cachedOverview.value);

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);

    // Total contributors (genuine authors)
    const totalContributors = await db.prepare("SELECT COUNT(DISTINCT author_name) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name IS NOT NULL AND author_name != '' AND author_name NOT IN ('NationPath Editorial')").first<{ c: number }>();

    // Active contributors (published at least one in last 30 days)
    const activeContributors = await db.prepare("SELECT COUNT(DISTINCT author_name) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name IS NOT NULL AND author_name != '' AND author_name NOT IN ('NationPath Editorial') AND status IN ('approved','published') AND REPLACE(COALESCE(published_at,created_at), '\"', '') >= ?").bind(thirtyDaysAgo).first<{ c: number }>();

    // Articles published
    const articlesPublished = await db.prepare("SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published')").first<{ c: number }>();

    // Total lifetime views
    const totalViews = await db.prepare("SELECT COALESCE(SUM(views),0) AS s FROM articles WHERE COALESCE(is_deleted,0) != 1").first<{ s: number }>();

    // Views last 7 days — A: lifetime views on articles published within window
    const lifetimeViewsArticles7d = await db.prepare("SELECT COALESCE(SUM(views),0) AS s FROM articles WHERE COALESCE(is_deleted,0) != 1 AND REPLACE(COALESCE(published_at,created_at), '\"', '') >= ?").bind(sevenDaysAgo).first<{ s: number }>();

    // Views last 7 days — B: views actually received within window (from rollups, UNKNOWN if no data)
    const viewsReceived7d = await db.prepare("SELECT SUM(views) AS s, COUNT(DISTINCT REPLACE(stat_date, '\"', '')) AS days FROM analytics_daily_rollups WHERE scope='daily_total' AND REPLACE(stat_date, '\"', '') >= ?").bind(sevenDaysAgo).first<{ s: number | null; days: number }>();

    // Views last 30 days — A: lifetime views on articles published within window
    const lifetimeViewsArticles30d = await db.prepare("SELECT COALESCE(SUM(views),0) AS s FROM articles WHERE COALESCE(is_deleted,0) != 1 AND REPLACE(COALESCE(published_at,created_at), '\"', '') >= ?").bind(thirtyDaysAgo).first<{ s: number }>();

    // Views last 30 days — B: views actually received within window (from rollups, UNKNOWN if no data)
    const viewsReceived30d = await db.prepare("SELECT SUM(views) AS s, COUNT(DISTINCT REPLACE(stat_date, '\"', '')) AS days FROM analytics_daily_rollups WHERE scope='daily_total' AND REPLACE(stat_date, '\"', '') >= ?").bind(thirtyDaysAgo).first<{ s: number | null; days: number }>();

    // Active assignments
    const activeAssignments = await db.prepare("SELECT COUNT(*) AS c FROM editorial_assignments WHERE status NOT IN ('completed','cancelled')").first<{ c: number }>();

    // Completed assignments
    const completedAssignments = await db.prepare("SELECT COUNT(*) AS c FROM editorial_assignments WHERE status = 'completed'").first<{ c: number }>();

    const overviewData = {
      overview: {
        totalContributors: totalContributors?.c ?? 0,
        activeContributors: activeContributors?.c ?? 0,
        articlesPublished: articlesPublished?.c ?? 0,
        totalLifetimeViews: totalViews?.s ?? 0,
        lifetimeViewsArticlesLast7Days: lifetimeViewsArticles7d?.s ?? 0,
        viewsReceivedLast7Days: viewsReceived7d === null ? null : (viewsReceived7d.s ?? 0),
        viewsReceived7dCoverageDays: viewsReceived7d === null ? 0 : (viewsReceived7d.days ?? 0),
        lifetimeViewsArticlesLast30Days: lifetimeViewsArticles30d?.s ?? 0,
        viewsReceivedLast30Days: viewsReceived30d === null ? null : (viewsReceived30d.s ?? 0),
        viewsReceived30dCoverageDays: viewsReceived30d === null ? 0 : (viewsReceived30d.days ?? 0),
        activeAssignments: activeAssignments?.c ?? 0,
        completedAssignments: completedAssignments?.c ?? 0,
        viewTrackingNote: "viewsReceived* uses analytics_daily_rollups; null means no rollup data (UNKNOWN), not zero.",
      },
    };
    shortTtlCache.set("contributors-overview", { expires: Date.now() + 30_000, value: overviewData });
    return json(overviewData);
  }

  // GET /api/admin/contributors/leaderboard
  if (seg3 === "leaderboard" && !id) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

    const pageSize = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "20") || 20, 1), 50);
    const page = Math.max(Number(url.searchParams.get("page") ?? "1") || 1, 1);
    const offset = (page - 1) * pageSize;
    const sort = url.searchParams.get("sort") || "views";
    const role = url.searchParams.get("role") || undefined;
    const search = url.searchParams.get("search") || undefined;

    const sortMap: Record<string, string> = {
      "articles": "articleCount DESC",
      "views": "lifetimeViews DESC",
      "views30d": "views30d DESC",
      "assignments": "completedAssignments DESC",
    };
    const orderBy = sortMap[sort] ?? sortMap.views;

    let where = "WHERE COALESCE(is_deleted,0) != 1 AND author_name IS NOT NULL AND author_name != '' AND author_name NOT IN ('NationPath Editorial')";
    const params: unknown[] = [];
    if (search) { where += " AND author_name LIKE ?"; params.push(`%${search}%`); }

    const sql = `
      SELECT a.author_name AS authorName,
             COUNT(*) AS articleCount,
             COALESCE(SUM(views),0) AS lifetimeViews,
             COALESCE(SUM(CASE WHEN COALESCE(a.published_at,a.created_at) >= ? THEN views ELSE 0 END),0) AS views30d,
             MAX(CASE WHEN au.is_active = 1 THEN au.slug END) AS slug,
             MAX(CASE WHEN au.is_active = 1 THEN au.avatar END) AS avatar,
             MAX(CASE WHEN au.is_active = 1 THEN au.bio END) AS bio,
             MAX(CASE WHEN au.is_active = 1 THEN au.user_id END) AS userId,
             MAX(CASE WHEN au.is_active = 1 THEN au.public_profile END) AS publicProfile
      FROM articles a
      LEFT JOIN authors au ON au.name = a.author_name
      ${where}
      GROUP BY a.author_name
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const countSql = `SELECT COUNT(DISTINCT author_name) AS c FROM articles ${where}`;

    const countRow = await db.prepare(countSql).bind(...params).first<{ c: number }>();
    const totalCount = countRow?.c ?? 0;

    const rows = await db.prepare(sql).bind(thirtyDaysAgo, ...params, String(pageSize), String(offset)).all<any>();

    // Get assignment counts per author (by reporter_name match is unreliable; use assignments reporter_name)
    // We'll just return article-based metrics for now
    return json({
      contributors: (rows.results ?? []).map((r: any) => ({
        authorName: r.authorName,
        articleCount: r.articleCount,
        lifetimeViews: r.lifetimeViews,
        views30d: r.views30d,
        completedAssignments: 0,
        slug: r.slug ?? null,
        avatar: r.avatar ?? null,
        bio: r.bio ?? null,
        userId: r.userId ?? null,
        publicProfile: r.publicProfile === 1 || r.publicProfile === true,
      })),
      count: totalCount,
      page,
      pageSize,
      totalPages: Math.ceil(totalCount / pageSize),
    });
  }

  // GET /api/admin/contributors/:id (profile by author name)
  if (seg3 && !parts[5] && req.method === "GET") {
    const authorName = decodeURIComponent(seg3);
    const isEditor = isEditorPlus;

    // Access control: editors+ may view any contributor; reporters may view
    // only their own canonical profile (resolved via authors.user_id).
    if (!isEditor) {
      let ownName = resolved.userName;
      const authRow = await db.prepare("SELECT name FROM authors WHERE user_id=? LIMIT 1").bind(resolved.userId).first<any>();
      if (authRow && authRow.name) ownName = String(authRow.name);
      if (authorName.trim().toLowerCase() !== String(ownName).trim().toLowerCase()) {
        return json({ error: "Reporters can only view their own profile." }, 403);
      }
    }

    // Article counts
    const articleCounts = await db.prepare(`
      SELECT status, COUNT(*) AS c, COALESCE(SUM(views),0) AS v
      FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name = ?
      GROUP BY status
    `).bind(authorName).all<any>();

    const totalViews = await db.prepare("SELECT COALESCE(SUM(views),0) AS s FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name = ?").bind(authorName).first<{ s: number }>();

    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const views7d = await db.prepare("SELECT COALESCE(SUM(views),0) AS s FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name = ? AND REPLACE(COALESCE(published_at,created_at), '\"', '') >= ?").bind(authorName, sevenDaysAgo).first<{ s: number }>();
    const views30d = await db.prepare("SELECT COALESCE(SUM(views),0) AS s FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name = ? AND REPLACE(COALESCE(published_at,created_at), '\"', '') >= ?").bind(authorName, thirtyDaysAgo).first<{ s: number }>();

    // Recent articles
    const recentArticles = await db.prepare("SELECT id, title, slug, status, views, published_at, created_at FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name = ? ORDER BY COALESCE(published_at,created_at) DESC LIMIT 10").bind(authorName).all<any>();

    // Assignment history (by reporter name matching — best effort)
    const assignments = await db.prepare("SELECT * FROM editorial_assignments WHERE reporter_name = ? ORDER BY created_at DESC LIMIT 20").bind(authorName).all<any>();

    const countsByStatus: Record<string, number> = {};
    let publishedCount = 0, draftCount = 0, pendingCount = 0;
    for (const row of articleCounts.results ?? []) {
      countsByStatus[row.status] = row.c;
      if (row.status === "published" || row.status === "approved") publishedCount += row.c;
      if (row.status === "draft") draftCount += row.c;
      if (row.status === "pending") pendingCount += row.c;
    }

    const completedAssignments = (assignments.results ?? []).filter((a: any) => a.status === "completed").length;
    const overdueAssignments = (assignments.results ?? []).filter((a: any) => a.deadline && new Date(a.deadline) < new Date() && !["completed", "cancelled"].includes(a.status)).length;
    const correctionsRequested = (assignments.results ?? []).filter((a: any) => a.status === "corrections_required").length;

    // Resolve the linked author / public profile (by name, preferring an internal user link) so the
    // profile modal can show the existing account and link to /authors/:slug without creating duplicates.
    const authorRow = await db.prepare("SELECT id, slug, designation, bio, avatar, user_id, public_profile FROM authors WHERE name=? AND is_active=1 ORDER BY (user_id IS NOT NULL) DESC, created_at DESC LIMIT 1").bind(authorName).first<any>();
    let contributorRole: string | null = null;
    if (authorRow?.user_id) {
      const u = await db.prepare("SELECT role FROM users WHERE id=?").bind(authorRow.user_id).first<any>();
      contributorRole = u?.role ?? null;
    }
    const authorPublicProfile = !!(authorRow?.slug && (authorRow?.public_profile === 1 || authorRow?.public_profile === true));

    return json({
      profile: {
        name: authorName,
        role: contributorRole,
        slug: authorRow?.slug ?? null,
        avatar: authorRow?.avatar ?? null,
        bio: authorRow?.bio ?? null,
        designation: authorRow?.designation ?? null,
        userId: authorRow?.user_id ?? null,
        publicProfile: authorPublicProfile,
        hasPublicProfile: authorPublicProfile,
        publishedCount,
        draftCount,
        pendingCount,
        totalArticles: (articleCounts.results ?? []).reduce((s: number, r: any) => s + r.c, 0),
        lifetimeViews: totalViews?.s ?? 0,
        views7d: views7d?.s ?? 0,
        views30d: views30d?.s ?? 0,
        completedAssignments,
        overdueAssignments,
        correctionsRequested,
        resubmissions: 0,
        recentArticles: (recentArticles.results ?? []).map((r: any) => ({
          id: r.id, title: r.title, slug: r.slug, status: r.status, views: r.views, publishedAt: r.published_at, createdAt: r.created_at,
        })),
        assignmentHistory: (assignments.results ?? []).map((a: any) => ({
          id: a.id, articleId: a.article_id, title: a.title, status: a.status, priority: a.priority, deadline: a.deadline, createdAt: a.created_at, completedAt: a.completed_at,
        })),
      },
    });
  }

  // GET /api/admin/contributors/trends
  if (seg3 === "trends" && !id) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

    const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? "30") || 30, 7), 90);
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

    // Articles published per day
    const articlesPerDay = await db.prepare(`
      SELECT substr(COALESCE(published_at, created_at), 1, 10) AS day, COUNT(*) AS c
      FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published')
        AND REPLACE(COALESCE(published_at, created_at), '\"', '') >= ?
      GROUP BY day ORDER BY day ASC
    `).bind(since).all<any>();

    // Views per day from rollups (UNKNOWN if no data)
    const viewsPerDay = await db.prepare(`
      SELECT stat_date AS day, SUM(views) AS v
      FROM analytics_daily_rollups
      WHERE scope = 'daily_total' AND REPLACE(stat_date, '\"', '') >= ?
      GROUP BY stat_date ORDER BY stat_date ASC
    `).bind(since).all<any>();

    // Assignment completions per day
    const assignmentsPerDay = await db.prepare(`
      SELECT substr(COALESCE(completed_at, updated_at), 1, 10) AS day, COUNT(*) AS c
      FROM editorial_assignments WHERE status = 'completed' AND COALESCE(completed_at, updated_at) >= ?
      GROUP BY day ORDER BY day ASC
    `).bind(since).all<any>();

    return json({
      trends: {
        articlesPerDay: (articlesPerDay.results ?? []).map((r: any) => ({ day: r.day, count: r.c })),
        viewsPerDay: (viewsPerDay.results ?? []).map((r: any) => ({ day: r.day, views: r.v })),
        assignmentsPerDay: (assignmentsPerDay.results ?? []).map((r: any) => ({ day: r.day, count: r.c })),
      },
    });
  }

  return notFound();
}
