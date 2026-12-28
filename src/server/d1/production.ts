// Production D1 backend integration.
// Reuses the verified D1 repositories and route handlers from the Test Worker
// (src/server/d1/app.ts, src/server/d1/auth.ts). Supabase remains the active
// production backend; D1 is only selected when DB_BACKEND=d1 is explicitly set.
// Never falls back silently: a D1 error is returned as-is.

import { D1Database } from "./types";
import { handleArticlesApi } from "./app";
import { handleReadsApi } from "./app";
import { handleAuthApi } from "./auth";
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

  // Read API (all remaining domains)
  if (path.startsWith("/api/")) {
    return await handleReadsApi(db, request, url, path, adminExpected, sessionSecret, env);
  }

  return null;
}
