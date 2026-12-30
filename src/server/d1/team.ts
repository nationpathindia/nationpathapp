// Editorial Team management API (D1): team directory, roles, status.
// Reuses existing users table and Contributors Intelligence data.
// Mounted on /api/admin/team/* by production.ts and testWorker.ts.
import { D1Database } from "./types";
import { verifyToken } from "./auth";

const STAFF_ROLES = new Set(["superadmin", "admin", "editor", "reporter"]);
const EDITOR_PLUS_ROLES = new Set(["superadmin", "admin", "editor"]);
const SUPERADMIN_ROLES = new Set(["superadmin"]);
const ADMIN_PLUS_ROLES = new Set(["superadmin", "admin"]);

const ALLOWED_ROLES = new Set(["superadmin", "admin", "editor", "reporter", "user", "advertiser"]);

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
  const row = await db.prepare("SELECT id, name, email, role, is_active FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1").bind(decoded.sub, decoded.sub).first<any>();
  if (!row || row.is_active === 0 || row.is_active === false) return null;
  if (!STAFF_ROLES.has(String(row.role || ""))) return null;
  return { userId: String(row.id), role: String(row.role), userName: String(row.name || ""), email: String(row.email || "") };
}

export async function handleTeamApi(db: D1Database, req: Request, url: URL, path: string, sessionSecret = ""): Promise<Response | null> {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[1] !== "admin" || (parts[2] !== "team" && parts[2] !== "authors")) return null;

  const token = getToken(req);
  const resolved = await resolveStaff(db, sessionSecret, token);
  if (!resolved) return json({ error: "Unauthorized" }, 401);

  const isSuperAdmin = resolved.role === "superadmin";
  const isAdminPlus = ADMIN_PLUS_ROLES.has(resolved.role);
  const isEditorPlus = EDITOR_PLUS_ROLES.has(resolved.role);
  const isReporter = resolved.role === "reporter";

  const seg3 = parts[3];
  const seg4 = parts[4];

  // GET /api/admin/team — team directory
  if (parts.length === 3) {
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);
    if (!isEditorPlus) return json({ error: "Editorial team access requires editor or above." }, 403);

    const pageSize = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "20") || 20, 1), 50);
    const page = Math.max(Number(url.searchParams.get("page") ?? "1") || 1, 1);
    const offset = (page - 1) * pageSize;
    const roleFilter = url.searchParams.get("role") || undefined;
    const statusFilter = url.searchParams.get("status") || undefined;
    const search = url.searchParams.get("search") || undefined;

    let where = "WHERE 1=1";
    const params: unknown[] = [];
    if (roleFilter) { where += " AND u.role=?"; params.push(roleFilter); }
    if (statusFilter === "active") { where += " AND u.is_active=1"; }
    else if (statusFilter === "inactive") { where += " AND (u.is_active=0 OR u.is_active IS NULL)"; }
    if (search) { where += " AND (u.name LIKE ? OR u.email LIKE ?)"; params.push(`%${search}%`, `%${search}%`); }

    const countSql = `SELECT COUNT(*) AS c FROM users u ${where}`;
    const countRow = await db.prepare(countSql).bind(...params).first<{ c: number }>();
    const totalCount = countRow?.c ?? 0;

    const rows = await db.prepare(
      `SELECT u.id, u.email, u.name, u.role, u.is_active, u.created_at,
             au.slug, au.avatar, au.bio, au.user_id, au.public_profile
       FROM users u
       LEFT JOIN authors au ON au.user_id = u.id AND au.is_active = 1
       ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`
    ).bind(...params, String(pageSize), String(offset)).all<any>();

    // Enrich with editorial stats
    const userIds = (rows.results ?? []).map((r: any) => r.id);
    const articleCounts = new Map<string, number>();
    const assignmentCounts = new Map<string, number>();
    const completedCounts = new Map<string, number>();

    if (userIds.length > 0) {
      // Articles by author_name (best-effort, no FK)
      const articleRows = await db.prepare(
        `SELECT author_name, COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name IS NOT NULL GROUP BY author_name`
      ).all<any>();
      for (const r of articleRows.results ?? []) {
        articleCounts.set(r.author_name, r.c);
      }

      // Assignments by reporter_id and editor_id
      const assignRows = await db.prepare(
        `SELECT reporter_id, editor_id, status FROM editorial_assignments`
      ).all<any>();
      for (const r of assignRows.results ?? []) {
        if (r.reporter_id) {
          assignmentCounts.set(r.reporter_id, (assignmentCounts.get(r.reporter_id) || 0) + 1);
          if (r.status === "completed") completedCounts.set(r.reporter_id, (completedCounts.get(r.reporter_id) || 0) + 1);
        }
        if (r.editor_id && r.editor_id !== r.reporter_id) {
          assignmentCounts.set(r.editor_id, (assignmentCounts.get(r.editor_id) || 0) + 1);
          if (r.status === "completed") completedCounts.set(r.editor_id, (completedCounts.get(r.editor_id) || 0) + 1);
        }
      }
    }

    const team = (rows.results ?? []).map((r: any) => ({
      id: r.id,
      email: r.email,
      name: r.name || "Unnamed",
      role: r.role,
      slug: r.slug ?? null,
      avatar: r.avatar ?? null,
      bio: r.bio ?? null,
      userId: r.user_id ?? null,
      publicProfile: r.public_profile === 1 || r.public_profile === true,
      isActive: r.is_active !== 0 && r.is_active !== false,
      createdAt: r.created_at,
      articlesAuthored: articleCounts.get(r.name) ?? 0,
      activeAssignments: (assignmentCounts.get(r.id) ?? 0) - (completedCounts.get(r.id) ?? 0),
      completedAssignments: completedCounts.get(r.id) ?? 0,
    }));

    return json({
      team,
      count: totalCount,
      page,
      pageSize,
      totalPages: Math.ceil(totalCount / pageSize),
    });
  }

  // GET /api/admin/team/:id — member detail
  if (parts.length === 4 && seg3) {
    const id = seg3;
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);
    if (!isEditorPlus) return json({ error: "Editorial team access requires editor or above." }, 403);

    const member = await db.prepare("SELECT id, email, name, role, is_active, created_at, updated_at FROM users WHERE id=?").bind(id).first<any>();
    if (!member) return notFound("member not found");

    // Reporters can only view their own profile
    if (isReporter && member.id !== resolved.userId) return json({ error: "Reporters may only view their own profile." }, 403);

    // Article stats by author_name
    const articleRows = await db.prepare(
      `SELECT status, COUNT(*) AS c, COALESCE(SUM(views),0) AS v FROM articles WHERE COALESCE(is_deleted,0) != 1 AND author_name=? GROUP BY status`
    ).bind(member.name).all<any>();

    const assignmentRows = await db.prepare(
      `SELECT * FROM editorial_assignments WHERE reporter_id=? OR editor_id=? ORDER BY created_at DESC LIMIT 20`
    ).bind(id, id).all<any>();

    const countsByStatus: Record<string, number> = {};
    let published = 0, draft = 0, pending = 0;
    for (const r of articleRows.results ?? []) {
      countsByStatus[r.status] = r.c;
      if (r.status === "published" || r.status === "approved") published += r.c;
      if (r.status === "draft") draft += r.c;
      if (r.status === "pending") pending += r.c;
    }

    const activeAssignments = (assignmentRows.results ?? []).filter((a: any) => !["completed", "cancelled"].includes(a.status)).length;
    const completedAssignments = (assignmentRows.results ?? []).filter((a: any) => a.status === "completed").length;
    const overdueAssignments = (assignmentRows.results ?? []).filter((a: any) => a.deadline && new Date(a.deadline) < new Date() && !["completed", "cancelled"].includes(a.status)).length;

    // Resolve the linked author / public profile (by user_id) so the team modal can show the existing
    // account and link to /authors/:slug without creating duplicate profiles.
    const authorRow = await db.prepare("SELECT id, slug, designation, bio, avatar, user_id, public_profile FROM authors WHERE user_id=? LIMIT 1").bind(id).first<any>();
    const memberPublicProfile = !!(authorRow?.slug && (authorRow?.public_profile === 1 || authorRow?.public_profile === true));

    return json({
      member: {
        id: member.id,
        email: member.email,
        name: member.name || "Unnamed",
        role: member.role,
        slug: authorRow?.slug ?? null,
        avatar: authorRow?.avatar ?? null,
        bio: authorRow?.bio ?? null,
        designation: authorRow?.designation ?? null,
        userId: member.id,
        publicProfile: memberPublicProfile,
        hasPublicProfile: memberPublicProfile,
        isActive: member.is_active !== 0 && member.is_active !== false,
        createdAt: member.created_at,
        updatedAt: member.updated_at,
        articlesAuthored: (articleRows.results ?? []).reduce((s: number, r: any) => s + r.c, 0),
        publishedCount: published,
        draftCount: draft,
        pendingCount: pending,
        lifetimeViews: (articleRows.results ?? []).reduce((s: number, r: any) => s + (r.v || 0), 0),
        activeAssignments,
        completedAssignments,
        overdueAssignments,
        assignmentHistory: (assignmentRows.results ?? []).map((a: any) => ({
          id: a.id, articleId: a.article_id, title: a.title, reporterId: a.reporter_id, editorId: a.editor_id,
          status: a.status, priority: a.priority, deadline: a.deadline, createdAt: a.created_at, completedAt: a.completed_at,
        })),
      },
    });
  }

  // PATCH /api/admin/team/:id/role — change role (editor+ only, superadmin restrictions)
  if (parts.length === 5 && seg3 && seg4 === "role") {
    const id = seg3;
    if (req.method !== "PATCH") return json({ error: "method not allowed" }, 405);
    if (!isAdminPlus) return json({ error: "Role changes require admin or superadmin." }, 403);

    const target = await db.prepare("SELECT id, name, email, role, is_active FROM users WHERE id=?").bind(id).first<any>();
    if (!target) return notFound("member not found");

    let body: any;
    try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
    const newRole = body?.role;
    if (!newRole || !ALLOWED_ROLES.has(newRole)) return bad("valid role required");

    // Only superadmin can assign/modify superadmin role
    if (newRole === "superadmin" && !isSuperAdmin) return json({ error: "Only superadmin can assign superadmin role." }, 403);
    if (String(target.role) === "superadmin" && !isSuperAdmin) return json({ error: "Only superadmin can modify a superadmin account." }, 403);

    // Prevent self-demotion below admin
    if (resolved.userId === id && !EDITOR_PLUS_ROLES.has(newRole)) return json({ error: "Cannot demote your own account below editor." }, 403);

    const now = new Date().toISOString();
    await db.prepare("UPDATE users SET role=?, updated_at=? WHERE id=?").bind(newRole, now, id).run();

    return json({ member: { id, role: newRole, name: target.name, email: target.email } });
  }

  // PATCH /api/admin/team/:id/status — activate/deactivate (admin+ only)
  if (parts.length === 5 && seg3 && seg4 === "status") {
    const id = seg3;
    if (req.method !== "PATCH") return json({ error: "method not allowed" }, 405);
    if (!isAdminPlus) return json({ error: "Account status changes require admin or superadmin." }, 403);

    const target = await db.prepare("SELECT id, name, email, role, is_active FROM users WHERE id=?").bind(id).first<any>();
    if (!target) return notFound("member not found");

    let body: any;
    try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
    const isActive = body?.isActive;
    if (typeof isActive !== "boolean") return bad("isActive boolean required");

    // Only superadmin can deactivate a superadmin
    if (String(target.role) === "superadmin" && !isSuperAdmin && !isActive) return json({ error: "Only superadmin can deactivate a superadmin account." }, 403);

    // Cannot deactivate self
    if (resolved.userId === id && !isActive) return json({ error: "Cannot deactivate your own account." }, 403);

    const now = new Date().toISOString();
    await db.prepare("UPDATE users SET is_active=?, updated_at=? WHERE id=?").bind(isActive ? 1 : 0, now, id).run();

    return json({ member: { id, isActive, name: target.name, email: target.email, role: target.role } });
  }

  // POST /api/admin/authors — explicitly create an author profile (admin+).
  // Supports internal (linked to an existing user via userId) and external/guest
  // authors (user_id null). Article write paths never auto-create authors rows.
  if (parts.length === 3 && parts[2] === "authors" && req.method === "POST") {
    if (!isAdminPlus) return json({ error: "Author profile creation requires admin or superadmin." }, 403);
    let body: any;
    try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
    if (!body) return bad("json body required");

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return bad("name required");
    if (name.length > 120) return bad("name too long (max 120)");

    let userId: string | null = null;
    if (body.userId !== undefined && body.userId !== null && body.userId !== "") {
      const u = await db.prepare("SELECT id, name FROM users WHERE id=?").bind(String(body.userId)).first<any>();
      if (!u) return bad("userId not found");
      userId = String(u.id);
    }

    let slug = typeof body.slug === "string" && body.slug.trim() ? body.slug.trim() : "";
    if (!slug) slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "author";
    // Ensure slug uniqueness (append suffix if taken).
    const slugTaken = await db.prepare("SELECT id FROM authors WHERE slug=? LIMIT 1").bind(slug).first<any>();
    if (slugTaken) {
      for (let i = 2; i < 50; i++) {
        const cand = `${slug}-${i}`;
        const t = await db.prepare("SELECT id FROM authors WHERE slug=? LIMIT 1").bind(cand).first<any>();
        if (!t) { slug = cand; break; }
      }
    }

    const id = "auth-" + crypto.randomUUID().slice(0, 12);
    const now = new Date().toISOString();
    const designation = typeof body.designation === "string" ? body.designation.slice(0, 120) : null;
    const bio = typeof body.bio === "string" ? body.bio : null;
    const beat = typeof body.beat === "string" ? body.beat.slice(0, 80) : null;
    const avatar = typeof body.avatar === "string" ? body.avatar : null;
    const publicProfile = body.publicProfile !== undefined ? Boolean(body.publicProfile) : true;

    await db.prepare(
      `INSERT INTO authors (id, user_id, name, slug, designation, bio, beat, avatar, is_active, public_profile, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).bind(id, userId, name, slug, designation, bio, beat, avatar, publicProfile ? 1 : 0, now, now).run();

    await db.prepare(
      "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at) VALUES (?,?,?,?,?,?,?,?,NULL,?)"
    ).bind(
      "audit-" + crypto.randomUUID(),
      resolved.userId, resolved.userName, resolved.role,
      "author.profile_create", "author", id,
      `Author profile created: ${name} (${userId ? "linked" : "external"}).`,
      now
    ).run();

    return json({ author: { id, userId, name, slug, designation, bio, beat, avatar, publicProfile } }, 201);
  }

  // GET /api/admin/authors/:id — author profile (editor+). Read-only for editors/admins.
  if (parts.length === 4 && seg3 && req.method === "GET" && !seg4) {
    if (!isEditorPlus) return json({ error: "Editorial author access requires editor or above." }, 403);
    const author = await db.prepare("SELECT id, legacy_mongo_id, user_id, name, slug, designation, bio, beat, avatar, is_active, public_profile, created_at, updated_at FROM authors WHERE id=?").bind(seg3).first<any>();
    if (!author) return notFound("author not found");
    // Article counts by canonical author id (and users.id fallback).
    const articleRows = await db.prepare(
      `SELECT status, COUNT(*) AS c, COALESCE(SUM(views),0) AS v FROM articles
       WHERE COALESCE(is_deleted,0) != 1 AND (author_id=? OR author_id IN (SELECT user_id FROM authors WHERE id=?) OR author_name=?)
       GROUP BY status`
    ).bind(seg3, seg3, author.name).all<any>();
    const countsByStatus: Record<string, number> = {};
    let published = 0, draft = 0, pending = 0, lifetimeViews = 0;
    for (const r of articleRows.results ?? []) {
      countsByStatus[r.status] = r.c;
      lifetimeViews += r.v || 0;
      if (r.status === "published" || r.status === "approved") published += r.c;
      if (r.status === "draft") draft += r.c;
      if (r.status === "pending") pending += r.c;
    }
    return json({
      author: {
        id: author.id, legacyMongoId: author.legacy_mongo_id, userId: author.user_id, name: author.name, slug: author.slug,
        designation: author.designation, bio: author.bio, beat: author.beat, avatar: author.avatar,
        isActive: author.is_active !== 0 && author.is_active !== false,
        publicProfile: author.public_profile === 1 || author.public_profile === true,
        createdAt: author.created_at, updatedAt: author.updated_at,
        articleCounts: countsByStatus, publishedCount: published, draftCount: draft, pendingCount: pending, lifetimeViews,
      },
    });
  }

  // PUT /api/admin/authors/:id — update author profile fields (admin+ only) with audit log.
  if (parts.length === 4 && seg3 && req.method === "PUT" && !seg4) {
    if (!isAdminPlus) return json({ error: "Author profile editing requires admin or superadmin." }, 403);
    const target = await db.prepare("SELECT id, name, slug, designation, bio, beat, avatar, public_profile FROM authors WHERE id=?").bind(seg3).first<any>();
    if (!target) return notFound("author not found");

    let body: any;
    try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
    if (!body) return bad("json body required");

    // Allowed mutable profile fields (never id/name/slug/auth identity).
    const updates: string[] = [];
    const vals: unknown[] = [];
    const set = (col: string, val: unknown) => { updates.push(`${col}=?`); vals.push(val); };

    if (body.designation !== undefined) { if (body.designation !== null && typeof body.designation !== "string") return bad("designation must be string or null"); set("designation", body.designation); }
    if (body.bio !== undefined) { if (body.bio !== null && typeof body.bio !== "string") return bad("bio must be string or null"); set("bio", body.bio); }
    if (body.beat !== undefined) { if (body.beat !== null && typeof body.beat !== "string") return bad("beat must be string or null"); set("beat", body.beat); }
    if (body.avatar !== undefined) { if (body.avatar !== null && typeof body.avatar !== "string") return bad("avatar must be string or null"); set("avatar", body.avatar); }
    if (body.publicProfile !== undefined) { if (typeof body.publicProfile !== "boolean") return bad("publicProfile boolean required"); set("public_profile", body.publicProfile ? 1 : 0); }

    if (updates.length === 0) return bad("no updatable fields provided");

    const now = new Date().toISOString();
    updates.push("updated_at=?"); vals.push(now);
    vals.push(seg3);
    await db.prepare(`UPDATE authors SET ${updates.join(",")} WHERE id=?`).bind(...vals).run();

    // Audit log (admin profile editing).
    const summary = `Author profile updated: ${updates.filter((u) => u !== "updated_at=?" && !u.endsWith("=?")).map((u) => u.split("=")[0]).join(", ")}.`;
    await db.prepare(
      "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at) VALUES (?,?,?,?,?,?,?,?,NULL,?)"
    ).bind(
      "audit-" + crypto.randomUUID(),
      resolved.userId, resolved.userName, resolved.role,
      "author.profile_update", "author", seg3, summary, now
    ).run();

    return json({ author: { id: seg3, designation: body.designation ?? target.designation, bio: body.bio ?? target.bio, beat: body.beat ?? target.beat, avatar: body.avatar ?? target.avatar, publicProfile: body.publicProfile ?? (target.public_profile === 1) } });
  }

  // PATCH /api/admin/authors/:id/visibility — toggle public profile visibility (admin+ only)
  if (parts.length === 5 && parts[2] === "authors" && parts[4] === "visibility") {
    if (req.method !== "PATCH") return json({ error: "method not allowed" }, 405);
    if (!isAdminPlus) return json({ error: "Author visibility changes require admin or superadmin." }, 403);

    const authorId = parts[3];
    const target = await db.prepare("SELECT id, name, slug, public_profile FROM authors WHERE id=?").bind(authorId).first<any>();
    if (!target) return notFound("author not found");

    let body: any;
    try { body = await req.json().catch(() => null); } catch { return bad("invalid json"); }
    const publicProfile = body?.publicProfile;
    if (typeof publicProfile !== "boolean") return bad("publicProfile boolean required");

    const now = new Date().toISOString();
    await db.prepare("UPDATE authors SET public_profile=?, updated_at=? WHERE id=?").bind(publicProfile ? 1 : 0, now, authorId).run();
    await db
      .prepare(
        "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at) VALUES (?,?,?,?,?,?,?,?,NULL,?)"
      )
      .bind(
        "audit-" + crypto.randomUUID(),
        resolved.userId,
        resolved.userName,
        resolved.role,
        "author.visibility",
        "author",
        authorId,
        `${target.name} public profile ${publicProfile ? "enabled" : "disabled"}.`,
        now
      )
      .run();

    return json({ author: { id: authorId, name: target.name, slug: target.slug, publicProfile } });
  }

  return notFound();
}
