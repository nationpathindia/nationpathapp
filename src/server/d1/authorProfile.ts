 // Shared author-profile helpers (D1).
 //
 // Keeps the public/self-service/admin author profiles on one serialization
 // contract and enforces the permission split:
 //   - superadmin: manage any author
 //   - admin: manage editorial-linked and organisational/external authors
 //   - any authenticated user: manage only their own linked author (self-service)
 // Author rows are never auto-created from article write paths.

import { D1Database } from "./types";

export const EDITORIAL_ROLES = new Set(["superadmin", "admin", "editor", "reporter"]);

export interface AuthorProfileInput {
  id?: string | null;
  userId?: string | null;
  name?: string | null;
  slug?: string | null;
  designation?: string | null;
  bio?: string | null;
  expertise?: string | null;
  location?: string | null;
  socialLinks?: unknown;
  avatar?: string | null;
  beat?: string | null;
  publicProfile?: boolean | null;
  isActive?: boolean | null;
}

export function parseSocialLinks(raw: string | null | undefined): Record<string, string> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return null;
  }
}

export function normalizeSocialLinks(input: unknown): string | null {
  if (input === undefined || input === null) return null;
  let obj: unknown = input;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      throw new Error("socialLinks must be a JSON object of platform -> URL");
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error("socialLinks must be a JSON object of platform -> URL");
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v === null || v === undefined) continue;
    if (typeof v !== "string") throw new Error(`socialLinks.${k} must be a URL string`);
    out[k] = v;
  }
  return JSON.stringify(out);
}

export function cleanText(value: unknown, max: number, field: string, opts: { trim?: boolean; nullable?: boolean } = {}): string | null {
  const { trim = true, nullable = true } = opts;
  if (value === undefined || value === null) {
    if (nullable) return null;
    throw new Error(`${field} is required`);
  }
  if (typeof value !== "string") throw new Error(`${field} must be a string`);
  const cleaned = trim ? value.trim() : value;
  if (cleaned.length > max) throw new Error(`${field} must be at most ${max} characters`);
  return cleaned;
}

export function cleanAvatarUrl(value: unknown, field = "avatar"): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Error(`${field} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^data:/i.test(trimmed)) throw new Error(`${field} must be a public media URL, not a data URL`);
  if (trimmed.startsWith("/api/media/serve/") || /^(https?:)?\/\//i.test(trimmed)) return trimmed;
  throw new Error(`${field} must be an http(s) or /api/media/serve/ URL`);
}

function cleanBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${field} must be a boolean`);
  return value;
}

export function serializeAuthor(a: any): any {
  if (!a) return null;
  return {
    id: a.id,
    legacyMongoId: a.legacy_mongo_id ?? null,
    userId: a.user_id ?? null,
    name: a.name,
    slug: a.slug,
    designation: a.designation ?? null,
    bio: a.bio ?? null,
    avatar: a.avatar ?? null,
    beat: a.beat ?? null,
    isActive: a.is_active !== 0 && a.is_active !== false,
    publicProfile: a.public_profile === 1 || a.public_profile === true,
    expertise: a.expertise ?? null,
    location: a.location ?? null,
    socialLinks: parseSocialLinks(a.social_links),
    createdAt: a.created_at ?? null,
    updatedAt: a.updated_at ?? null,
  };
}

export function serializeUser(u: any): any {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name ?? null,
    email: u.email ?? null,
    mobile: u.mobile ?? null,
    avatar: u.avatar ?? null,
    role: u.role ?? null,
    subscriptionTier: u.subscription_tier ?? "free",
    subscriptionExpiresAt: u.subscription_expires_at ?? null,
    isActive: u.is_active !== 0 && u.is_active !== false,
    createdAt: u.created_at ?? null,
    updatedAt: u.updated_at ?? null,
  };
}

const AUTHOR_COLUMNS =
  "id, legacy_mongo_id, user_id, name, slug, designation, bio, avatar, beat, is_active, public_profile, expertise, location, social_links, created_at, updated_at";

export async function loadAuthorById(db: D1Database, id: string): Promise<any> {
  return db.prepare(`SELECT ${AUTHOR_COLUMNS} FROM authors WHERE id=?`).bind(id).first<any>();
}

export async function loadAuthorByUserId(db: D1Database, userId: string): Promise<any> {
  return db
    .prepare(`SELECT ${AUTHOR_COLUMNS} FROM authors WHERE user_id=? ORDER BY is_active DESC, created_at DESC LIMIT 1`)
    .bind(userId)
    .first<any>();
}

export async function resolveUserRole(db: D1Database, userId: string | null | undefined): Promise<string | null> {
  if (!userId) return null;
  const row = await db.prepare("SELECT role FROM users WHERE id=? LIMIT 1").bind(userId).first<any>();
  return row?.role ?? null;
}

export function slugifyAuthorName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "author"
  );
}

export async function uniqueAuthorSlug(db: D1Database, base: string): Promise<string> {
  const cleanBase = base || "author";
  const existing = await db.prepare("SELECT id FROM authors WHERE slug=? LIMIT 1").bind(cleanBase).first<any>();
  if (!existing) return cleanBase;
  for (let i = 2; i < 100; i++) {
    const candidate = `${cleanBase}-${i}`;
    const taken = await db.prepare("SELECT id FROM authors WHERE slug=? LIMIT 1").bind(candidate).first<any>();
    if (!taken) return candidate;
  }
  return `${cleanBase}-${Date.now()}`;
}

export function ownAuthorCreateInput(input: AuthorProfileInput): AuthorProfileInput {
  const { id, userId, slug, createAuthor, fallbackName, defaultPublicProfile, ...rest } = input as any;
  void id; void userId; void slug; void createAuthor; void fallbackName; void defaultPublicProfile;
  return rest;
}

export async function createAuthorForUser(
  db: D1Database,
  userId: string,
  input: AuthorProfileInput & { fallbackName?: string | null; defaultPublicProfile?: boolean }
): Promise<any> {
  if (userId) {
    const existing = await loadAuthorByUserId(db, userId);
    if (existing) return existing;
  }

  const fallbackName = input.fallbackName ?? "";
  const name = cleanText(input.name ?? fallbackName, 120, "name", { nullable: false });
  if (!name) throw new Error("name is required");

  const requestedSlug = input.slug ? cleanText(input.slug, 120, "slug", { nullable: false }) : null;
  const slug = await uniqueAuthorSlug(db, slugifyAuthorName(requestedSlug || name));
  const id = input.id && typeof input.id === "string" && input.id.trim() ? input.id.trim() : `auth-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  const designation = input.designation === undefined ? null : cleanText(input.designation, 120, "designation");
  const bio = input.bio === undefined ? null : cleanText(input.bio, 5000, "bio", { trim: false });
  const expertise = input.expertise === undefined ? null : cleanText(input.expertise, 500, "expertise");
  const location = input.location === undefined ? null : cleanText(input.location, 200, "location");
  const avatar = input.avatar === undefined ? null : cleanAvatarUrl(input.avatar);
  const beat = input.beat === undefined ? null : cleanText(input.beat, 80, "beat");
  const socialLinks = input.socialLinks === undefined ? null : normalizeSocialLinks(input.socialLinks);
  const publicProfile = input.publicProfile === undefined ? (input.defaultPublicProfile ?? false) : cleanBoolean(input.publicProfile, "publicProfile");
  const isActive = input.isActive === undefined ? true : cleanBoolean(input.isActive, "isActive");

  await db
    .prepare(
      `INSERT INTO authors (id, legacy_mongo_id, user_id, name, slug, designation, bio, avatar, beat, is_active, public_profile, expertise, location, social_links, created_at, updated_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      userId,
      name,
      slug,
      designation,
      bio,
      avatar,
      beat,
      isActive ? 1 : 0,
      publicProfile ? 1 : 0,
      expertise,
      location,
      socialLinks,
      now,
      now
    )
    .run();

  return loadAuthorById(db, id);
}

const EDITABLE_COLUMNS: Record<string, string> = {
  designation: "designation",
  bio: "bio",
  expertise: "expertise",
  location: "location",
  socialLinks: "social_links",
  avatar: "avatar",
  beat: "beat",
  publicProfile: "public_profile",
  isActive: "is_active",
};

export async function updateAuthorFields(
  db: D1Database,
  authorId: string,
  input: AuthorProfileInput,
  opts: { allowIdentity?: boolean } = {}
): Promise<any> {
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (column: string, value: unknown) => {
    sets.push(`${column}=?`);
    vals.push(value);
  };

  for (const [inputKey, column] of Object.entries(EDITABLE_COLUMNS)) {
    if (input[inputKey as keyof AuthorProfileInput] === undefined) continue;
    const value = input[inputKey as keyof AuthorProfileInput];
    if (inputKey === "socialLinks") set(column, normalizeSocialLinks(value));
    else if (inputKey === "publicProfile") set(column, cleanBoolean(value, "publicProfile") ? 1 : 0);
    else if (inputKey === "isActive") set(column, cleanBoolean(value, "isActive") ? 1 : 0);
    else if (inputKey === "bio") set(column, cleanText(value, 5000, "bio", { trim: false }));
    else if (inputKey === "expertise") set(column, cleanText(value, 500, "expertise"));
    else if (inputKey === "location") set(column, cleanText(value, 200, "location"));
    else if (inputKey === "designation") set(column, cleanText(value, 120, "designation"));
    else if (inputKey === "avatar") set(column, cleanAvatarUrl(value));
    else if (inputKey === "beat") set(column, cleanText(value, 80, "beat"));
  }

  if (opts.allowIdentity) {
    if (input.name !== undefined) set("name", cleanText(input.name, 120, "name", { nullable: false }));
    if (input.slug !== undefined) set("slug", cleanText(input.slug, 120, "slug", { nullable: false }));
    if (input.userId !== undefined) set("user_id", input.userId ?? null);
  }

  if (sets.length === 0) return null;
  sets.push("updated_at=?");
  vals.push(new Date().toISOString());
  await db.prepare(`UPDATE authors SET ${sets.join(",")} WHERE id=?`).bind(...vals, authorId).run();
  return loadAuthorById(db, authorId);
}

export function canAdminEditAuthor(actorRole: string, targetUserId: string | null, targetUserRole: string | null): boolean {
  if (actorRole === "superadmin") return true;
  if (actorRole !== "admin") return false;
  // Organisational/external authors (no linked user) are always admin-managed.
  if (!targetUserId) return true;
  return EDITORIAL_ROLES.has(String(targetUserRole || ""));
}

export function canSelfEditAuthor(actorUserId: string, targetUserId: string | null): boolean {
  return !!targetUserId && targetUserId === actorUserId;
}