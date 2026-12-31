// Author identity reconciliation (D1).
//
// The `authors` table has its own id namespace (e.g. "auth-editor-1") with a
// separate `user_id` that links to `users.id`. Articles historically stored
// `author_id` as a users.id (from the editorial team dropdown) in some cases,
// while the public profile / leaderboards join `authors.id = articles.author_id`.
// This helper resolves an author reference to the canonical authors.id so that
// article attribution, public author profiles and contributor leaderboards agree.
//
// Rules:
//   - Never create duplicate author rows. Resolution is by users.id → authors.user_id,
//     or authors.id passthrough.
//   - External/guest authors have no users.id and no authors.id (author_id null);
//     they are represented by author_name text only and are never auto-created.
//   - A users.id with no authors row is kept as-is (author_id = users.id) but the
//     writer sets author_name from the user, and lookups use the OR-join, so
//     historical attribution is preserved without duplicating an author row.

export type AuthorRefKind = "internal_authors" | "internal_users" | "external" | "none";

export interface AuthorRef {
  authorId: string | null;   // canonical authors.id when resolvable, else users.id (internal) or null
  authorName: string | null;
  kind: AuthorRefKind;
}

/**
 * Resolve an article author reference (author_id + author_name) to a canonical
 * author. `rawAuthorId` may be an authors.id, a users.id, or null (external).
 */
export async function resolveAuthorRef(
  db: any,
  rawAuthorId: string | null | undefined,
  rawAuthorName?: string | null
): Promise<AuthorRef> {
  const raw = rawAuthorId ?? null;

  // External/guest or none: no internal id.
  if (!raw) {
    return { authorId: null, authorName: rawAuthorName ?? null, kind: "external" };
  }

  // Already an authors.id?
  const byAuthorsId = await db.prepare("SELECT id, name FROM authors WHERE id=?").bind(raw).first<{ id: string; name: string }>();
  if (byAuthorsId) {
    return { authorId: byAuthorsId.id, authorName: byAuthorsId.name, kind: "internal_authors" };
  }

  // Maybe a users.id → resolve via authors.user_id.
  const byUserId = await db.prepare("SELECT id, name FROM authors WHERE user_id=? LIMIT 1").bind(raw).first<{ id: string; name: string }>();
  if (byUserId) {
    return { authorId: byUserId.id, authorName: byUserId.name, kind: "internal_users" };
  }

  // users.id with no authors row: keep it but normalize author_name to the user
  // name so historical attribution remains correct; lookups use the OR-join.
  const user = await db.prepare("SELECT id, name FROM users WHERE id=?").bind(raw).first<{ id: string; name: string }>();
  if (user) {
    return { authorId: user.id, authorName: rawAuthorName ?? user.name, kind: "internal_users" };
  }

  // Unknown id but a name was provided (e.g. external byline with stray id): treat as external by name.
  return { authorId: null, authorName: rawAuthorName ?? null, kind: "external" };
}

/**
 * Robust SQL join that matches authors whether articles.author_id stores an
 * authors.id or a users.id. Use in reporter breakdowns / leaderboards.
 */
export const AUTHOR_JOIN = "LEFT JOIN authors u ON u.id = a.author_id OR u.user_id = a.author_id";

/**
 * Backfill helper: return the canonical authors.id for a users.id, or null if
 * the user has no authors row (used by reconciliation scripts).
 */
export async function authorsIdForUserId(db: any, userId: string): Promise<string | null> {
  const row = await db.prepare("SELECT id FROM authors WHERE user_id=? LIMIT 1").bind(userId).first<{ id: string }>();
  return row?.id ?? null;
}
