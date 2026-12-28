import type { Article, MediaAsset } from "../shared/types";

// Reference safety for media assets: articles store image URLs directly
// (lead image, gallery, story/banner slots and inline <img> in content).
// Deleting or replacing an asset must account for every live reference so
// published pages never break.

// Other CMS collections that can embed a media URL directly. Structural
// (loose) typing keeps this usable from both the Worker and Express stores.
export interface OtherCmsImageCollections {
  stories?: Array<{ coverImage?: string }>;
  ads?: Array<{ imageUrl?: string }>;
  adCreatives?: Array<{ imageUrl?: string; desktopImageUrl?: string; tabletImageUrl?: string; mobileImageUrl?: string }>;
  posters?: Array<{ imageUrl?: string; carouselSlides?: Array<{ imageUrl?: string }> }>;
}

export function countOtherCmsReferences(collections: OtherCmsImageCollections, url: string): number {
  if (!url) return 0;
  let count = 0;
  for (const s of collections.stories || []) if (s?.coverImage === url) count += 1;
  for (const a of collections.ads || []) if (a?.imageUrl === url) count += 1;
  for (const c of collections.adCreatives || []) {
    if (c?.imageUrl === url) count += 1;
    if (c?.desktopImageUrl === url) count += 1;
    if (c?.tabletImageUrl === url) count += 1;
    if (c?.mobileImageUrl === url) count += 1;
  }
  for (const p of collections.posters || []) {
    if (p?.imageUrl === url) count += 1;
    if (Array.isArray(p?.carouselSlides)) count += p.carouselSlides.filter((s) => s?.imageUrl === url).length;
  }
  return count;
}

export function countAllMediaReferences(
  input: { articles: Article[] } & OtherCmsImageCollections,
  url: string
): number {
  return countMediaReferences(input.articles, url) + countOtherCmsReferences(input, url);
}

// Derive the R2 object key for a public media URL. Strict by design: the
// URL must live under the configured public base, and the key must be a
// plain relative path (no traversal, backslashes, absolute paths or
// control characters). Returns null for anything else so callers can
// refuse to touch storage instead of guessing a key.
export function deriveR2ObjectKey(url: string, publicBase: string): string | null {
  if (!url || !publicBase) return null;
  const base = publicBase.replace(/\/+$/, "");
  if (!url.startsWith(`${base}/`)) return null;
  let key = url.slice(base.length + 1);
  // Reject URL dressing that is not part of an object key our uploader
  // produces: query/hash suffixes would silently target a different
  // (non-existent) key, and encoded separators would smuggle extra
  // path segments past the segment checks below after decoding.
  if (/[?#]/.test(key) || /%2f|%5c/i.test(key)) return null;
  try {
    key = decodeURIComponent(key);
  } catch {
    return null;
  }
  if (!key || key.length > 1024) return null;
  if (key.startsWith("/") || key.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(key)) return null;
  const segments = key.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) return null;
  return key;
}

export function countMediaReferences(articles: Article[], url: string): number {
  if (!url) return 0;
  let count = 0;
  for (const a of articles) {
    if (a.primaryImage === url) count += 1;
    if (a.storyImage === url) count += 1;
    if (a.bannerImage === url) count += 1;
    if (Array.isArray(a.images)) count += a.images.filter((u) => u === url).length;
    if (a.content && a.content.includes(url)) count += a.content.split(url).length - 1;
  }
  return count;
}

export function replaceMediaReferences(
  articles: Article[],
  oldUrl: string,
  newUrl: string
): { articlesUpdated: number; referencesReplaced: number } {
  let articlesUpdated = 0;
  let referencesReplaced = 0;
  if (!oldUrl || !newUrl || oldUrl === newUrl) return { articlesUpdated, referencesReplaced };
  for (const a of articles) {
    let touched = false;
    if (a.primaryImage === oldUrl) { a.primaryImage = newUrl; touched = true; referencesReplaced += 1; }
    if (a.storyImage === oldUrl) { a.storyImage = newUrl; touched = true; referencesReplaced += 1; }
    if (a.bannerImage === oldUrl) { a.bannerImage = newUrl; touched = true; referencesReplaced += 1; }
    if (Array.isArray(a.images) && a.images.includes(oldUrl)) {
      a.images = a.images.map((u) => (u === oldUrl ? newUrl : u));
      touched = true;
      referencesReplaced += 1;
    }
    if (a.content && a.content.includes(oldUrl)) {
      const parts = a.content.split(oldUrl);
      referencesReplaced += parts.length - 1;
      a.content = parts.join(newUrl);
      touched = true;
    }
    if (touched) {
      articlesUpdated += 1;
      a.dateModified = new Date().toISOString();
    }
  }
  return { articlesUpdated, referencesReplaced };
}

// ---------------------------------------------------------------------------
// Extended media metadata / content-addressed duplicate protection
// ---------------------------------------------------------------------------

export function normalizeMediaDerivativeUrls(
  asset: Pick<MediaAsset, "derivativeUrl" | "derivativeUrls">
): string[] {
  const urls = Array.isArray(asset.derivativeUrls) ? [...asset.derivativeUrls] : [];
  if (asset.derivativeUrl && !urls.includes(asset.derivativeUrl)) urls.unshift(asset.derivativeUrl);
  return urls.filter((url) => Boolean(url));
}

export function collectMediaObjectUrls(asset: MediaAsset): string[] {
  return [...new Set([asset.url, asset.derivativeUrl, asset.originalUrl, ...(asset.derivativeUrls || [])].filter((u): u is string => Boolean(u)))];
}

export async function computeMediaContentHash(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = new Uint8Array(data instanceof Uint8Array ? data : data);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function computeMediaContentHashFromDataUrl(dataUrl: string): Promise<string> {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("Invalid data URL.");
  if (!/^data:[^,]*;base64/i.test(dataUrl.slice(0, comma))) throw new Error("Only base64 data URLs are supported.");
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return computeMediaContentHash(bytes);
}

export function findMediaAssetByContentHash(assets: MediaAsset[], contentHash: string): MediaAsset | undefined {
  if (!contentHash) return undefined;
  const normalized = contentHash.trim().toLowerCase();
  return assets.find((a) => typeof a.contentHash === "string" && a.contentHash.toLowerCase() === normalized);
}

export function findMediaAssetByR2Key(assets: MediaAsset[], r2Key: string): MediaAsset | undefined {
  if (!r2Key) return undefined;
  const normalized = r2Key.trim();
  return assets.find((a) => Boolean(a.r2Key) && a.r2Key === normalized);
}

export type MediaUploadAction = "return-existing" | "reuse-object" | "upload";

export interface MediaUploadClaimOptions {
  assets: MediaAsset[];
  data: ArrayBuffer | Uint8Array;
  /** Deterministic object key for the content hash (content-addressed). */
  keyOf: (contentHash: string) => string;
  /** R2 head/absence probe. When omitted, reuse-object cannot be detected. */
  objectExists?: (key: string) => boolean | Promise<boolean>;
}

export interface MediaUploadClaim {
  contentHash: string;
  key: string;
  existing: MediaAsset | null;
  objectExists: boolean;
  action: MediaUploadAction;
}

/**
 * Decide the server-side outcome of an upload BEFORE writing to R2.
 * - return-existing: a DB row with this content hash exists; no R2 put, no new row.
 * - reuse-object: the R2 object already exists (e.g. a previous attempt wrote it
 *   but the DB row was lost); the caller reuses the key and only inserts the row.
 * - upload: neither the row nor the object exists; the caller may put the object.
 */
export async function claimMediaUpload(options: MediaUploadClaimOptions): Promise<MediaUploadClaim> {
  const contentHash = await computeMediaContentHash(options.data);
  const key = options.keyOf(contentHash);
  const existing = findMediaAssetByContentHash(options.assets, contentHash);
  if (existing) {
    return { contentHash, key, existing, objectExists: false, action: "return-existing" };
  }
  const objectExists = options.objectExists ? Boolean(await options.objectExists(key)) : false;
  return { contentHash, key, existing: null, objectExists, action: objectExists ? "reuse-object" : "upload" };
}
