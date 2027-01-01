// Editorial operations API (D1): assignments + editorial feedback.
// Mounted on /api/admin/editorial/* by production.ts and testWorker.ts.
// Disposable/test-safe: no Supabase, no PostgREST, D1 only.

import { D1Database } from "./types";
import { verifyToken } from "./auth";
import { toSqliteTimestamp } from "./convert";
import { AssignmentsRepository, type AssignmentRow } from "./repositories/assignments";
import { EditorialFeedbackRepository, type FeedbackRow } from "./repositories/editorialFeedback";

const STAFF_ROLES = new Set(["superadmin", "admin", "editor", "reporter"]);
const EDITOR_PLUS_ROLES = new Set(["superadmin", "admin", "editor"]);

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}
function bad(msg: string) { return json({ error: msg }, 400); }
function notFound(msg = "not found") { return json({ error: msg }, 404); }

function getToken(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7) : auth;
}

async function resolveStaff(db: D1Database, sessionSecret: string, token: string): Promise<{ ok: true; userId: string; role: string; userName: string } | { ok: false; response: Response }> {
  if (!sessionSecret) return { ok: false, response: json({ error: "Auth service misconfigured." }, 503) };
  const decoded = verifyToken(token, sessionSecret);
  if (!decoded) return { ok: false, response: json({ error: "Invalid or expired token." }, 401) };
  const row = await db
    .prepare("SELECT id, name, role, is_active FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1")
    .bind(decoded.sub, decoded.sub)
    .first<any>();
  if (!row) return { ok: false, response: json({ error: "User not found." }, 401) };
  if (row.is_active === 0 || row.is_active === false) return { ok: false, response: json({ error: "User is inactive." }, 401) };
  const role = String(row.role || "user");
  if (!STAFF_ROLES.has(role)) return { ok: false, response: json({ error: "Editorial or Admin role required." }, 403) };
  return { ok: true, userId: String(row.id), role, userName: String(row.name || "") };
}

function requireRole(role: string, allowed: Set<string>): boolean {
  return allowed.has(role);
}

export async function handleEditorialApi(
  db: D1Database,
  req: Request,
  url: URL,
  path: string,
  sessionSecret = ""
): Promise<Response | null> {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[1] !== "admin" || parts[2] !== "editorial") return null;
  const repo = new AssignmentsRepository(db as any);
  const feedbackRepo = new EditorialFeedbackRepository(db as any);

  const token = getToken(req);
  const resolved = await resolveStaff(db, sessionSecret, token);
  if (!resolved.ok) return resolved.response;
  const userId = resolved.userId;
  const role = resolved.role;
  const userName = resolved.userName;
  const isEditorPlus = requireRole(role, EDITOR_PLUS_ROLES);
  const isReporter = role === "reporter";

  async function audit(action: string, resourceType: string, resourceId: string, summary: string): Promise<void> {
    const id = "audit-" + crypto.randomUUID();
    await db
      .prepare(
        "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at) VALUES (?,?,?,?,?,?,?,?,NULL,?)"
      )
      .bind(id, userId, userName, role, action, resourceType, resourceId, summary, new Date().toISOString())
      .run();
  }

  function assignmentPublic(a: any): any {
    return {
      id: a.id,
      articleId: a.article_id,
      title: a.title,
      reporterId: a.reporter_id,
      reporterName: a.reporter_name,
      editorId: a.editor_id,
      editorName: a.editor_name,
      priority: a.priority,
      deadline: a.deadline,
      status: a.status,
      notes: a.notes,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
      completedAt: a.completed_at,
      overdue: Boolean(a.deadline && new Date(a.deadline) < new Date() && !["completed", "cancelled"].includes(a.status)),
    };
  }

  const seg3 = parts[3];
  const id = parts[4];
  const sub = parts[5];

  if (seg3 === "assignments" && !id && !sub) {
    if (req.method === "GET") {
      const status = url.searchParams.get("status") || undefined;
      const reporterId = url.searchParams.get("reporterId") || undefined;
      const articleId = url.searchParams.get("articleId") || undefined;
      const editorId = url.searchParams.get("editorId") || undefined;
      const priority = url.searchParams.get("priority") || undefined;
      const deadlineFrom = url.searchParams.get("deadlineFrom") || undefined;
      const deadlineTo = url.searchParams.get("deadlineTo") || undefined;
      const overdueOnly = url.searchParams.get("overdue") === "1";
      const search = url.searchParams.get("search") || undefined;
      const limit = url.searchParams.get("limit") || undefined;
      const offset = url.searchParams.get("offset") || undefined;
      const filters: any = { status, reporterId, articleId, editorId, limit, offset };
      if (isReporter) filters.reporterId = userId;
      if (priority) filters.priority = priority;
      if (deadlineFrom || deadlineTo || overdueOnly) filters.deadlineFrom = deadlineFrom; filters.deadlineTo = deadlineTo; filters.overdueOnly = overdueOnly;
      if (search) filters.search = search;
      const data = await repo.list(filters);
      return json({ assignments: data.rows.map(assignmentPublic), count: data.count });
    }
    if (req.method === "POST") {
      if (!isEditorPlus) return json({ error: "forbidden" }, 403);
      let body: any;
      try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
      if (!body || !body.articleId) return bad("articleId required");
      if (!body.reporterId) return bad("reporterId required");
      if (body.priority !== undefined && !AssignmentsRepository.validatePriority(String(body.priority))) return bad("invalid priority");
      const article = await db.prepare("SELECT id, title, is_deleted FROM articles WHERE id=?").bind(body.articleId).first<any>();
      if (!article) return notFound("article not found");
      if (article.is_deleted === 1 || article.is_deleted === true) return bad("article is deleted");
      const reporter = await db.prepare("SELECT id, name, role, is_active FROM users WHERE id=?").bind(body.reporterId).first<any>();
      if (!reporter) return notFound("reporter not found");
      if (String(reporter.role) !== "reporter") return bad("assigned user is not a reporter");
      if (reporter.is_active === 0 || reporter.is_active === false) return bad("reporter is inactive");
      const now = toSqliteTimestamp(new Date());
      const assignmentId = "asg-" + crypto.randomUUID().slice(0, 8);
      const row: AssignmentRow = {
        id: assignmentId,
        article_id: body.articleId,
        title: body.title || String(article.title || "Untitled"),
        reporter_id: body.reporterId,
        reporter_name: String(reporter.name || ""),
        editor_id: userId,
        editor_name: userName,
        priority: body.priority && AssignmentsRepository.validatePriority(String(body.priority)) ? String(body.priority) : "normal",
        deadline: body.deadline || null,
        status: "open",
        notes: body.notes || null,
        created_at: now,
        updated_at: now,
        completed_at: null,
      };
      const ok = await repo.create(row);
      if (!ok) return json({ error: "create failed" }, 500);
      await audit("assignment.create", "editorial_assignment", assignmentId, "Assigned " + row.title + " to reporter " + row.reporter_id + ".");
      return json({ assignment: assignmentPublic({ ...row, article_id: row.article_id }) }, 201);
    }
    return json({ error: "method not allowed" }, 405);
  }

  if (seg3 === "assignments" && id && !sub) {
    const existing = await repo.getById(id);
    if (!existing) return notFound("assignment not found");
    if (isReporter && existing.reporter_id !== userId) return json({ error: "forbidden" }, 403);

    if (req.method === "GET") {
      return json({ assignment: assignmentPublic(existing) });
    }
    if (req.method === "PATCH") {
      if (!isEditorPlus) return json({ error: "forbidden" }, 403);
      let body: any;
      try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
      if (!body || typeof body !== "object") return bad("invalid body");
      const patch: Record<string, unknown> = {};
      const allowed = ["title", "priority", "deadline", "notes", "status", "reporter_id", "editor_id", "reporter_name", "editor_name"];
      for (const k of allowed) {
        if (body[k] !== undefined) patch[k] = body[k];
      }
      if (body.priority !== undefined && !AssignmentsRepository.validatePriority(String(body.priority))) return bad("invalid priority");
      if (body.reporter_id !== undefined || body.reporterId !== undefined) {
        const reporterId = body.reporter_id ?? body.reporterId;
        const r = await db.prepare("SELECT id, name, role, is_active FROM users WHERE id=?").bind(reporterId).first<any>();
        if (!r || String(r.role) !== "reporter") return bad("invalid reporter");
        if (r.is_active === 0 || r.is_active === false) return bad("reporter is inactive");
        patch.reporter_id = reporterId;
        patch.reporter_name = String(r.name || "");
      }
      if (body.editor_id !== undefined) {
        const e = await db.prepare("SELECT id, name, role FROM users WHERE id=?").bind(body.editor_id).first<any>();
        if (!e || !EDITOR_PLUS_ROLES.has(String(e.role || ""))) return bad("invalid editor");
        patch.editor_name = String(e.name || "");
      }
      const updated = await repo.update(id, patch);
      if (!updated) return notFound("assignment not found");
      const changed = Object.keys(patch).join(", ") || "fields";
      await audit("assignment.update", "editorial_assignment", id, "Updated " + changed + ".");
      return json({ assignment: assignmentPublic(updated) });
    }
    if (req.method === "DELETE") {
      if (!isEditorPlus) return json({ error: "forbidden" }, 403);
      const n = await repo.remove(id);
      if (n === 0) return notFound("assignment not found");
      await audit("assignment.delete", "editorial_assignment", id, "Assignment cancelled/removed.");
      return json({ ok: true, deleted: id });
    }
    return json({ error: "method not allowed" }, 405);
  }

  if (seg3 === "assignments" && id && sub === "status") {
    if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
    const existing = await repo.getById(id);
    if (!existing) return notFound("assignment not found");
    if (isReporter && existing.reporter_id !== userId) return json({ error: "forbidden" }, 403);
    let body: any;
    try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
    const status = body?.status;
    if (!status || !AssignmentsRepository.validateStatus(status)) return bad("status required and invalid");
    if (isReporter && !AssignmentsRepository.reporterMayTransition(status)) return json({ error: "reporters may not set this status" }, 403);
    const updated = await repo.update(id, { status });
    if (!updated) return notFound("assignment not found");
    await audit("assignment.status", "editorial_assignment", id, "Status changed to " + status + ".");
    return json({ assignment: assignmentPublic(updated) });
  }

  if (seg3 === "assignments" && id && sub === "feedback") {
    const existing = await repo.getById(id);
    if (!existing) return notFound("assignment not found");
    if (isReporter && existing.reporter_id !== userId) return json({ error: "forbidden" }, 403);
    if (req.method === "GET") {
      const rows = await feedbackRepo.listByAssignment(id);
      return json({ feedback: rows.map((f: any) => ({
        id: f.id,
        assignmentId: f.assignment_id,
        articleId: f.article_id,
        reporterId: f.reporter_id,
        editorId: f.editor_id,
        editorName: f.editor_name,
        kind: f.kind,
        body: f.body,
        createdAt: f.created_at,
      })) });
    }
    if (req.method === "POST") {
      if (!isEditorPlus) return json({ error: "forbidden" }, 403);
      let body: any;
      try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
      if (!body || !body.body || !String(body.body).trim()) return bad("feedback body required");
      if (body.kind !== undefined && !EditorialFeedbackRepository.validateKind(String(body.kind))) return bad("invalid kind");
      const now = toSqliteTimestamp(new Date());
      const row: FeedbackRow = {
        id: "fb-" + crypto.randomUUID().slice(0, 8),
        assignment_id: id,
        article_id: existing.article_id,
        reporter_id: existing.reporter_id,
        editor_id: userId,
        editor_name: userName,
        kind: body.kind || "correction",
        body: String(body.body).trim(),
        created_at: now,
      };
      const ok = await feedbackRepo.create(row);
      if (!ok) return json({ error: "create failed" }, 500);
      await audit("feedback.create", "editorial_feedback", row.id, row.kind + " on assignment " + id + ".");
      return json({ feedback: {
        id: row.id, assignmentId: row.assignment_id, articleId: row.article_id, reporterId: row.reporter_id,
        editorId: row.editor_id, editorName: row.editor_name, kind: row.kind, body: row.body, createdAt: row.created_at,
      } }, 201);
    }
    return json({ error: "method not allowed" }, 405);
  }

  if (seg3 === "feedback" && !id && !sub) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);
    if (!isEditorPlus) return json({ error: "forbidden" }, 403);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50) || 50, 1), 200);
    const page = Math.max(Number(url.searchParams.get("page") ?? 1) || 1, 1);
    const offset = (page - 1) * limit;
    const kind = url.searchParams.get("kind") || undefined;
    const articleId = url.searchParams.get("articleId") || undefined;
    const where: string[] = [];
    const params: unknown[] = [];
    if (kind) { where.push("f.kind=?"); params.push(kind); }
    if (articleId) { where.push("f.article_id=?"); params.push(articleId); }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const rows = await db.prepare(
      `SELECT f.id, f.assignment_id, f.article_id, f.reporter_id, f.editor_id, f.editor_name, f.kind, f.body, f.created_at,
              a.title AS article_title, a.slug AS article_slug, a.status AS article_status,
              e.title AS assignment_title
       FROM editorial_feedback f
       LEFT JOIN articles a ON a.id = f.article_id
       LEFT JOIN editorial_assignments e ON e.id = f.assignment_id
       ${whereSql}
       ORDER BY f.created_at DESC LIMIT ? OFFSET ?`
    ).bind(...params, String(limit), String(offset)).all<any>();
    const countRow = await db.prepare(`SELECT COUNT(*) AS c FROM editorial_feedback f ${whereSql}`).bind(...params).first<{ c: number }>();
    const total = countRow?.c ?? 0;
    return json({
      feedback: (rows.results ?? []).map((f) => ({
        id: f.id,
        assignmentId: f.assignment_id,
        articleId: f.article_id,
        reporterId: f.reporter_id,
        editorId: f.editor_id,
        editorName: f.editor_name,
        kind: f.kind,
        body: f.body,
        createdAt: f.created_at,
        articleTitle: f.article_title,
        articleSlug: f.article_slug,
        articleStatus: f.article_status,
        assignmentTitle: f.assignment_title,
      })),
      count: total,
      total,
      page,
      pageSize: limit,
    });
  }

  if (seg3 === "me" && parts[4] === "assignments" && !parts[5]) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);
    if (!isReporter) return json({ error: "forbidden" }, 403);
    const data = await repo.list({ reporterId: userId });
    return json({ assignments: data.rows.map(assignmentPublic), count: data.count });
  }

  if (seg3 === "workload" && parts[4] === "reporter" && !parts[5]) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);
    if (!isEditorPlus) return json({ error: "forbidden" }, 403);
    const rows = await db.prepare(`SELECT reporter_id, reporter_name, status, deadline FROM editorial_assignments WHERE status NOT IN ('completed','cancelled')`).all<any>();
    const completed = await db.prepare(`SELECT reporter_id, reporter_name, status FROM editorial_assignments WHERE status='completed'`).all<any>();
    const map = new Map<string, { reporterId: string; reporterName: string; active: number; overdue: number; pendingSubmission: number; completed: number }>();
    const ensure = (r: any) => {
      if (!map.has(r.reporter_id)) map.set(r.reporter_id, { reporterId: r.reporter_id, reporterName: r.reporter_name, active: 0, overdue: 0, pendingSubmission: 0, completed: 0 });
      return map.get(r.reporter_id)!;
    };
    for (const row of rows.results ?? []) {
      const e = ensure(row);
      e.active++;
      if (row.deadline && row.deadline < new Date().toISOString()) e.overdue++;
      if (row.status === "submitted") e.pendingSubmission++;
    }
    for (const row of completed.results ?? []) {
      const e = ensure(row);
      e.completed++;
    }
    const sorted = [...map.values()].sort((a, b) => b.active - a.active);
    return json({ reporters: sorted });
  }

  if (seg3 === "queue" && !id && !sub) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

    const pageSize = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "10") || 10, 1), 50);
    const page = Math.max(Number(url.searchParams.get("page") ?? "1") || 1, 1);
    const offset = (page - 1) * pageSize;

    const status = url.searchParams.get("status") || undefined;
    const category = url.searchParams.get("category") || undefined;
    const author = url.searchParams.get("author") || undefined;
    const reporterId = url.searchParams.get("reporterId") || undefined;
    const search = url.searchParams.get("search") || undefined;
    const dateFrom = url.searchParams.get("dateFrom") || undefined;
    const dateTo = url.searchParams.get("dateTo") || undefined;
    const sort = url.searchParams.get("sort") || "newest";

    const sortMap: Record<string, string> = {
      newest: "COALESCE(REPLACE(a.published_at, '\"', ''), REPLACE(a.created_at, '\"', '')) DESC",
      oldest: "COALESCE(REPLACE(a.published_at, '\"', ''), REPLACE(a.created_at, '\"', '')) ASC",
      "most-viewed": "a.views DESC",
      "least-viewed": "a.views ASC",
    };
    const orderBy = sortMap[sort] ?? sortMap.newest;

    const where: string[] = ["COALESCE(a.is_deleted,0) != 1"];
    const params: unknown[] = [];

    if (status) { where.push("a.status=?"); params.push(status); }
    if (category) { where.push("c.id=?"); params.push(category); }
    if (author) { where.push("(a.author_id=? OR a.author_name=?)"); params.push(author, author); }
    if (search) { where.push("(a.title LIKE ? OR a.id=?)"); params.push(`%${search}%`, search); }
    if (dateFrom) { where.push("date(REPLACE(a.published_at, '\"', '')) >= date(?)"); params.push(dateFrom); }
    if (dateTo) { where.push("date(REPLACE(a.published_at, '\"', '')) <= date(?)"); params.push(dateTo); }

    let assignmentJoin = "";
    if (isReporter) {
      assignmentJoin = "INNER JOIN editorial_assignments ea ON ea.article_id = a.id AND ea.status NOT IN ('completed','cancelled') AND ea.reporter_id=?";
      params.push(userId);
    } else {
      assignmentJoin = "LEFT JOIN editorial_assignments ea ON ea.article_id = a.id AND ea.status NOT IN ('completed','cancelled')";
    }

    const whereSql = where.join(" AND ");
    if (isReporter) params.unshift(params.pop()!);

    const countSql = `SELECT COUNT(*) AS c FROM articles a LEFT JOIN categories c ON a.category_id = c.id LEFT JOIN authors au ON a.author_id = au.id ${assignmentJoin} WHERE ${whereSql}`;
    const countRow = await db.prepare(countSql).bind(...params).first<{ c: number }>();
    const totalCount = countRow?.c ?? 0;

    // Per-status counts for the current filters (full set, not the current page).
    const statusCountSql = `SELECT a.status AS status, COUNT(DISTINCT a.id) AS c FROM articles a LEFT JOIN categories c ON a.category_id = c.id ${assignmentJoin} WHERE ${whereSql} GROUP BY a.status`;
    const statusRows = (await db.prepare(statusCountSql).bind(...params).all<any>())?.results ?? [];
    const statusCounts: Record<string, number> = {};
    for (const r of statusRows) statusCounts[r.status] = r.c;

    const resultsSql = `
      SELECT a.id, a.title, a.slug, a.status, a.views, a.published_at, a.created_at, a.updated_at, a.author_id, a.author_name,
             c.id AS categoryId, c.name AS categoryName, c.slug AS categorySlug,
             au.name AS authorName,
             ea.reporter_id AS assignedReporterId, ea.reporter_name AS assignedReporterName,
             ea.editor_id AS reviewingEditorId, ea.editor_name AS reviewingEditorName,
             ea.status AS assignmentStatus
      FROM articles a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN authors au ON a.author_id = au.id
      ${assignmentJoin}
      WHERE ${whereSql}
      ORDER BY ${orderBy}, a.id ASC
      LIMIT ? OFFSET ?
    `;

    const rows = (await db.prepare(resultsSql).bind(...params, String(pageSize), String(offset)).all<any>())?.results ?? [];

    return json({
      articles: rows.map((r: any) => ({
        id: r.id,
        title: r.title || "Untitled",
        slug: r.slug || "",
        status: r.status,
        views: r.views || 0,
        publishedAt: r.published_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        category: r.categoryName ? { id: r.categoryId || null, name: r.categoryName, slug: r.categorySlug } : null,
        author: r.authorName || r.author_name || "Unattributed",
        authorId: r.author_id,
        assignedReporter: r.assignedReporterName ? { id: r.assignedReporterId, name: r.assignedReporterName } : null,
        reviewingEditor: r.reviewingEditorName ? { id: r.reviewingEditorId, name: r.reviewingEditorName } : null,
        publisher: "Unrecorded",
        assignmentStatus: r.assignmentStatus,
      })),
      count: totalCount,
      statusCounts,
      page,
      pageSize,
      totalPages: Math.ceil(totalCount / pageSize),
    });
  }

  return notFound();
}
