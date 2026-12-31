// Production D1 backend integration.
// Reuses the verified D1 repositories and route handlers from the Test Worker
// (src/server/d1/app.ts, src/server/d1/auth.ts). Supabase remains the active
// production backend; D1 is only selected when DB_BACKEND=d1 is explicitly set.
// Never falls back silently: a D1 error is returned as-is.

import { D1Database } from "./types";
import { handleArticlesApi } from "./app";
import { handleReadsApi } from "./app";
import { handleEditorialApi } from "./editorial";
import { handleContributorsApi } from "./contributors";
import { handleTeamApi } from "./team";
import { handleAuthApi } from "./auth";
import { verifyToken } from "./auth";
import { handleScheduledTick } from "./app";

export interface D1ProductionEnv {
  DB: D1Database;
  ADMIN_TOKEN?: string;
  SESSION_SECRET?: string;
  R2?: any;
}

export async function handleD1EdgeRequest(
  db: D1Database,
  request: Request,
  env: D1ProductionEnv,
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const adminExpected = env.ADMIN_TOKEN ?? "";
  const sessionSecret = env.SESSION_SECRET ?? "";

  // Media proxy: serve R2 objects same-origin so browser previews resolve
  // without a standalone media host. Handle directly here using the R2
  // binding (passed via env), instead of falling through to worker.ts.
  if (path.startsWith("/api/media/serve/")) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(JSON.stringify({ error: "Method not allowed." }), { status: 405, headers: { "Content-Type": "application/json" } });
    }
    const key = decodeURIComponent(path.slice("/api/media/serve/".length));
    const r2 = (env as { R2?: { get: (k: string) => Promise<any> } }).R2;
    if (!r2) {
      return new Response(JSON.stringify({ error: "R2 binding unavailable." }), { status: 503, headers: { "Content-Type": "application/json" } });
    }
    try {
      const obj = await r2.get(key);
      if (!obj) {
        return new Response(JSON.stringify({ error: "Media object not found." }), { status: 404, headers: { "Content-Type": "application/json" } });
      }
      const headers = new Headers();
      const et = (obj as { httpMetadata?: { contentType?: string } }).httpMetadata?.contentType;
      const contentType = et || "application/octet-stream";
      headers.set("Content-Type", contentType);
      headers.set("Cache-Control", "public, max-age=86400, immutable");
      headers.set("Access-Control-Allow-Origin", "*");
      const body = request.method === "HEAD" ? null : (obj as { body: ReadableStream }).body;
      return new Response(body, { status: 200, headers });
    } catch (err) {
      console.error("[media-proxy] R2 get failed:", key, err instanceof Error ? err.message : err);
      return new Response(JSON.stringify({ error: "Media proxy error." }), { status: 502, headers: { "Content-Type": "application/json" } });
    }
  }

  // Auth routes
  if (path.startsWith("/api/auth/")) {
    return await handleAuthApi(db, request, url, env as any);
  }

  // Scheduled publishing tick
  if (path === "/api/schedule/tick") {
    return await handleScheduledTick(db, request);
  }

  // Article API (admin + public)
  if (path.startsWith("/api/articles") || path.startsWith("/api/admin/articles")) {
    return await handleArticlesApi(db, request, url, path, adminExpected, sessionSecret);
  }

  // Editorial desks API (must be checked before general editorial prefix)
  if (path.startsWith("/api/admin/editorial-desks")) {
    return await handleReadsApi(db, request, url, path, adminExpected, sessionSecret, env);
  }

  // Editorial operations API (assignments + feedback)
  if (path.startsWith("/api/admin/editorial")) {
    return await handleEditorialApi(db, request, url, path, sessionSecret);
  }

  // Contributors Intelligence API
  if (path.startsWith("/api/admin/contributors")) {
    return await handleContributorsApi(db, request, url, path, sessionSecret);
  }

  // Editorial Team API
  if (path.startsWith("/api/admin/team")) {
    return await handleTeamApi(db, request, url, path, sessionSecret);
  }

  // D1 Usage metrics (Cloudflare provider API not available in Worker)
  if (path === "/api/admin/d1-usage") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
    let authorized = false;
    if (adminExpected && token === adminExpected) authorized = true;
    else if (sessionSecret) {
      const decoded = verifyToken(token, sessionSecret);
      if (decoded) {
        const row = await db.prepare("SELECT role FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1").bind(decoded.sub, decoded.sub).first<any>();
        if (row && (row.role === "superadmin" || row.role === "admin")) authorized = true;
      }
    }
    if (!authorized) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({
      dailyRowsRead: "Not available from provider API",
      dailyRowsWritten: "Not available from provider API",
      monthlyRowsRead: "Not available from provider API",
      monthlyRowsWritten: "Not available from provider API",
      storageConsumed: "Not available from provider API",
      monthlyAllowance: undefined,
      utilizationPct: undefined,
      updatedAt: new Date().toISOString(),
      note: "CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID / D1_DATABASE_ID not configured.",
    }), { status: 200, headers: { "content-type": "application/json" } });
  }

  // Read API (all remaining domains)
  if (path.startsWith("/api/")) {
    return await handleReadsApi(db, request, url, path, adminExpected, sessionSecret, env);
  }

  return null;
}
