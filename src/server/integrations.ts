import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { uploadMediaToSupabaseStorage } from "./supabaseSync";

// ============================================================================
// RAZORPAY INR BILLING (₹199/mo & ₹1,999/yr)
// ============================================================================
export async function createRazorpayOrder(
  amountInr: number,
  receipt: string,
  notes: Record<string, string>
): Promise<
  | { configured: true; orderId: string; keyId: string; amountPaise: number; currency: "INR" }
  | { configured: false; orderId: string; amountPaise: number; currency: "INR" }
> {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const amountPaise = Math.round(amountInr * 100);

  if (!keyId || !keySecret) {
    return {
      configured: false,
      orderId: `ord_preview_${crypto.randomBytes(6).toString("hex")}`,
      amountPaise,
      currency: "INR",
    };
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: receipt.slice(0, 40),
      notes,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as { id: string };
  return {
    configured: true,
    orderId: data.id,
    keyId,
    amountPaise,
    currency: "INR",
  };
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) return false;
  const expectedHex = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(signature.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined
): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ============================================================================
// RESEND EMAIL DISPATCH (Newsletter Campaigns & Password Recovery)
// ============================================================================
export async function sendEmailViaResend(params: {
  to: string[];
  subject: string;
  html: string;
}): Promise<{ provider: "resend" | "stored_preview"; deliveredCount: number; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const fallbackContact = process.env.CONTACT_EMAIL?.trim() || "briefing@nationpathindia.com";
  const from = process.env.EMAIL_FROM || `Nation Path India <${fallbackContact}>`;
  const recipients = params.to.filter(Boolean).slice(0, 50);

  if (!apiKey || recipients.length === 0) {
    return { provider: "stored_preview", deliveredCount: 0 };
  }

  try {
    let deliveredCount = 0;
    for (const recipient of recipients) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [recipient],
          subject: params.subject,
          html: params.html,
        }),
      });
      if (res.ok) deliveredCount += 1;
    }
    return { provider: "resend", deliveredCount };
  } catch (err) {
    return {
      provider: "resend",
      deliveredCount: 0,
      error: err instanceof Error ? err.message : "Email dispatch failed",
    };
  }
}

// ============================================================================
// FIREBASE CLOUD MESSAGING HTTP v1 PUSH DISPATCH
// ============================================================================
function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function getGoogleAccessToken(clientEmail: string, privateKeyRaw: string): Promise<string> {
  const privateKey = privateKeyRaw.replace(/\\n/g, "\n");
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });
  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`FCM OAuth token exchange failed (${tokenRes.status}): ${errText.slice(0, 150)}`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token: string };
  return tokenJson.access_token;
}

export async function sendFcmBreakingBroadcast(params: {
  tokens: string[];
  title: string;
  body: string;
  link?: string;
}): Promise<{ provider: "fcm_v1" | "stored_preview"; sentCount: number; error?: string }> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey || params.tokens.length === 0) {
    return { provider: "stored_preview", sentCount: 0 };
  }

  try {
    const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
    let sentCount = 0;
    for (const token of params.tokens.slice(0, 100)) {
      const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: params.title,
                body: params.body,
              },
              webpush: {
                fcm_options: {
                  link: params.link || "/",
                },
              },
            },
          }),
        }
      );
      if (res.ok) sentCount += 1;
    }
    return { provider: "fcm_v1", sentCount };
  } catch (err) {
    return {
      provider: "fcm_v1",
      sentCount: 0,
      error: err instanceof Error ? err.message : "FCM broadcast error",
    };
  }
}

// ============================================================================
// CLOUDFLARE R2 MEDIA STORAGE (AWS SIGV4 OVER HTTPS)
// ============================================================================
export function r2AccountIdCandidates(): string[] {
  // R2_ACCOUNT_ID is the primary setting, but some environments only carry
  // the account ID under CLOUDFLARE_ACCOUNT_ID (the name .env.example and
  // the Workers AI config use). A wrong/stale ID in either variable makes
  // Cloudflare reject the TLS handshake for the unknown-tenant SNI host,
  // so uploads try each distinct candidate until one succeeds.
  const ids = [process.env.R2_ACCOUNT_ID?.trim(), process.env.CLOUDFLARE_ACCOUNT_ID?.trim()].filter(
    (v): v is string => Boolean(v)
  );
  return [...new Set(ids)];
}

export function isR2Configured(): boolean {
  return Boolean(
    r2AccountIdCandidates().length &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim()
  );
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

async function uploadBufferToR2WithAccount(
  accountId: string,
  keyPath: string,
  buffer: Buffer,
  contentType: string,
  accessKeyId: string,
  secretAccessKey: string,
  bucket: string,
  publicBase: string
): Promise<{ url?: string; error?: string }> {
  const cleanKey = keyPath.replace(/^\/+/, "");
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(bucket)}/${cleanKey.split("/").map(encodeURIComponent).join("/")}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";
  const payloadHash = sha256Hex(buffer);

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  try {
    const res = await fetch(`https://${host}${canonicalUri}`, {
      method: "PUT",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": contentType,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authorization,
      },
      body: new Uint8Array(buffer),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { error: `R2 PUT failed (${res.status}): ${errText.slice(0, 140)}` };
    }
    return { url: `${publicBase}/${cleanKey}` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "R2 upload failed" };
  }
}

export async function uploadBufferToR2(
  keyPath: string,
  buffer: Buffer,
  contentType: string
): Promise<{ url?: string; error?: string }> {
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const publicBase = (process.env.R2_PUBLIC_URL?.trim() || "https://media.nationpathindia.com").replace(/\/+$/, "");
  const candidates = r2AccountIdCandidates();

  if (!candidates.length || !accessKeyId || !secretAccessKey || !bucket) {
    return { error: "Cloudflare R2 credentials are not configured." };
  }

  let lastError = "R2 upload failed";
  for (const accountId of candidates) {
    const res = await uploadBufferToR2WithAccount(
      accountId,
      keyPath,
      buffer,
      contentType,
      accessKeyId,
      secretAccessKey,
      bucket,
      publicBase
    );
    if (res.url) return res;
    lastError = res.error || lastError;
  }
  return { error: lastError };
}

async function deleteObjectFromR2WithAccount(
  accountId: string,
  keyPath: string,
  accessKeyId: string,
  secretAccessKey: string,
  bucket: string
): Promise<{ ok?: boolean; error?: string }> {
  const cleanKey = keyPath.replace(/^\/+/, "");
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(bucket)}/${cleanKey.split("/").map(encodeURIComponent).join("/")}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";
  const payloadHash = sha256Hex("");

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    "DELETE",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  try {
    const res = await fetch(`https://${host}${canonicalUri}`, {
      method: "DELETE",
      signal: AbortSignal.timeout(15000),
      headers: {
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authorization,
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { error: `R2 DELETE failed (${res.status}): ${errText.slice(0, 140)}` };
    }
    return { ok: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "R2 delete failed" };
  }
}

export async function getObjectFromR2(
  keyPath: string
): Promise<{ ok?: boolean; status?: number; contentType?: string; body?: ArrayBuffer; error?: string }> {
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const candidates = r2AccountIdCandidates();

  if (!candidates.length || !accessKeyId || !secretAccessKey || !bucket) {
    return { error: "Cloudflare R2 credentials are not configured." };
  }

  const cleanKey = keyPath.replace(/^\/+/, "");
  let lastError = "R2 GET failed";
  for (const accountId of candidates) {
    const host = `${accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeURIComponent(bucket)}/${cleanKey.split("/").map(encodeURIComponent).join("/")}`;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const region = "auto";
    const service = "s3";
    const emptyHash = sha256Hex("");
    const canonicalHeaders =
      `host:${host}\n` +
      `x-amz-content-sha256:${emptyHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = ["GET", canonicalUri, "", canonicalHeaders, signedHeaders, emptyHash].join("\n");
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
    const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, service);
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");
    const authorization =
      `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;
    try {
      const res = await fetch(`https://${host}${canonicalUri}`, {
        method: "GET",
        signal: AbortSignal.timeout(15000),
        headers: {
          "x-amz-content-sha256": emptyHash,
          "x-amz-date": amzDate,
          Authorization: authorization,
        },
      });
      if (res.ok) {
        return {
          ok: true,
          status: res.status,
          contentType: res.headers.get("content-type") || undefined,
          body: await res.arrayBuffer(),
        };
      }
      lastError = `R2 GET failed (${res.status})`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : "R2 GET failed";
    }
  }
  return { error: lastError };
}

// Delete a single object from the configured R2 bucket via the
// S3-compatible API (Express/local-dev parity with the Worker R2 binding).
// Tries each configured account-ID candidate like the upload path does.
export async function deleteObjectFromR2(
  keyPath: string
): Promise<{ ok?: boolean; error?: string }> {
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const candidates = r2AccountIdCandidates();

  if (!candidates.length || !accessKeyId || !secretAccessKey || !bucket) {
    return { error: "Cloudflare R2 credentials are not configured." };
  }

  let lastError = "R2 delete failed";
  for (const accountId of candidates) {
    const res = await deleteObjectFromR2WithAccount(
      accountId,
      keyPath,
      accessKeyId,
      secretAccessKey,
      bucket
    );
    if (res.ok) return res;
    lastError = res.error || lastError;
  }
  return { error: lastError };
}

// ============================================================================
// SAFE MEDIA UPLOAD (CLOUDFLARE R2 -> SUPABASE STORAGE -> CONFINED LOCAL)
// ============================================================================
const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function storeBufferToMediaStorage(
  buffer: Buffer,
  mime: string,
  supabase: SupabaseClient<any, "cms", any> | null,
  folder = "media"
): Promise<{ url: string; storage: "r2" | "supabase" | "local" }> {
  const normalizedMime = mime.toLowerCase() === "image/jpg" ? "image/jpeg" : mime.toLowerCase();
  const ext = ALLOWED_MIME_EXT[normalizedMime];
  if (!ext) throw new Error("Unsupported image MIME type.");
  if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
    throw new Error("Image file size must be between 1 byte and 8 MB. Large phone photos are compressed automatically by the editor before upload.");
  }

  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "") || "media";
  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;

  if (isR2Configured()) {
    const r2Res = await uploadBufferToR2(`${safeFolder}/${filename}`, buffer, normalizedMime);
    if (r2Res.url) {
      return { url: r2Res.url, storage: "r2" };
    }
  }

  if (supabase) {
    const uploaded = await uploadMediaToSupabaseStorage(supabase, filename, buffer, normalizedMime);
    if (uploaded.url) {
      return { url: uploaded.url, storage: "supabase" };
    }
  }

  // Confined local fallback directory: public/uploads/
  const uploadsRoot = path.resolve(process.cwd(), "public", "uploads");
  fs.mkdirSync(uploadsRoot, { recursive: true });
  const targetPath = path.resolve(uploadsRoot, path.basename(filename));
  if (!targetPath.startsWith(uploadsRoot + path.sep)) {
    throw new Error("Upload path escaped confined directory.");
  }
  fs.writeFileSync(targetPath, buffer);
  return { url: `/uploads/${path.basename(filename)}`, storage: "local" };
}

export async function storeUploadedMedia(
  dataUrl: string,
  supabase: SupabaseClient<any, "cms", any> | null,
  folder = "media",
  derivativeDataUrl?: string
): Promise<{ url: string; storage: "r2" | "supabase" | "local"; masterUrl?: string; derivativeUrl?: string }> {
  // Some browsers/cameras report JPEG files as image/jpg; normalize to
  // image/jpeg so legitimate photos are not rejected on MIME spelling.
  const match = dataUrl.match(/^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error("Only PNG, JPEG, or WEBP base64 image uploads are accepted.");
  }
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64Clean = match[2].replace(/\s+/g, "");
  const buffer = Buffer.from(base64Clean, "base64");
  const master = await storeBufferToMediaStorage(buffer, mime, supabase, folder);
  // Optional optimized WebP derivative (generated client-side from the same
  // master). The master is always preserved; when a valid derivative is
  // supplied it becomes the public delivery URL. A malformed derivative
  // never fails the upload — the master alone remains a valid asset.
  if (derivativeDataUrl) {
    const dMatch = derivativeDataUrl.match(/^data:image\/webp;base64,([A-Za-z0-9+/=\s]+)$/i);
    if (dMatch) {
      try {
        const dBuffer = Buffer.from(dMatch[1].replace(/\s+/g, ""), "base64");
        if (dBuffer.length > 0 && dBuffer.length <= 8 * 1024 * 1024) {
          const deriv = await storeBufferToMediaStorage(dBuffer, "image/webp", supabase, folder);
          return { url: deriv.url, storage: deriv.storage, masterUrl: master.url, derivativeUrl: deriv.url };
        }
      } catch {
        // fall through to master-only delivery
      }
    }
  }
  return master;
}

const ALLOWED_STOCK_IMAGE_HOSTS = new Set([
  "images.unsplash.com",
  "plus.unsplash.com",
  "images.pexels.com",
]);

export async function importRemoteStockImageToMedia(
  imageUrl: string,
  supabase: SupabaseClient<any, "cms", any> | null,
  folder = "news"
): Promise<{ url: string; storage: "r2" | "supabase" | "local"; mimeType: string; sizeBytes: number }> {
  let parsed: URL;
  try {
    parsed = new URL(imageUrl.trim());
  } catch {
    throw new Error("Invalid stock image URL.");
  }
  if (parsed.protocol !== "https:" || !ALLOWED_STOCK_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Only verified Unsplash or Pexels HTTPS CDN URLs may be imported.");
  }

  const res = await fetch(parsed.toString(), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch stock image (${res.status}).`);
  }
  const rawContentType = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
  const mimeType = ALLOWED_MIME_EXT[rawContentType] ? rawContentType : "image/jpeg";
  const arr = await res.arrayBuffer();
  const buffer = Buffer.from(arr);
  const stored = await storeBufferToMediaStorage(buffer, mimeType, supabase, folder);
  return {
    ...stored,
    mimeType,
    sizeBytes: buffer.length,
  };
}

// ============================================================================
// IMAGE INTELLIGENCE APIs (UNSPLASH & PEXELS)
// ============================================================================
export async function searchStockImages(params: {
  provider: "unsplash" | "pexels";
  query: string;
  perPage?: number;
}): Promise<
  Array<{
    id: string;
    provider: "unsplash" | "pexels";
    title: string;
    altText: string;
    credit: string;
    thumbUrl: string;
    fullUrl: string;
    width: number;
    height: number;
    sourcePageUrl: string;
  }>
> {
  const cleanQuery = params.query.trim();
  if (!cleanQuery) return [];
  const count = Math.min(18, Math.max(1, params.perPage || 9));

  if (params.provider === "unsplash") {
    const key = process.env.UNSPLASH_ACCESS_KEY?.trim();
    if (!key) {
      throw new Error("UNSPLASH_ACCESS_KEY is not configured in server environment.");
    }
    const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(cleanQuery)}&per_page=${count}&orientation=landscape`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Client-ID ${key}`,
        "Accept-Version": "v1",
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      throw new Error(`Unsplash search failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      results?: Array<{
        id: string;
        description?: string | null;
        alt_description?: string | null;
        width?: number;
        height?: number;
        urls?: { small?: string; regular?: string };
        links?: { html?: string };
        user?: { name?: string };
      }>;
    };
    return (json.results || []).map((item) => ({
      id: `unsplash-${item.id}`,
      provider: "unsplash",
      title: (item.description || item.alt_description || cleanQuery).slice(0, 100),
      altText: item.alt_description || item.description || cleanQuery,
      credit: `${item.user?.name || "Contributor"} · Unsplash`,
      thumbUrl: item.urls?.small || item.urls?.regular || "",
      fullUrl: item.urls?.regular || item.urls?.small || "",
      width: item.width || 1200,
      height: item.height || 800,
      sourcePageUrl: item.links?.html || "https://unsplash.com",
    }));
  }

  const pexelsKey = process.env.PEXELS_API_KEY?.trim();
  if (!pexelsKey) {
    throw new Error("PEXELS_API_KEY is not configured in server environment.");
  }
  const pUrl = `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQuery)}&per_page=${count}&orientation=landscape`;
  const pRes = await fetch(pUrl, {
    headers: { Authorization: pexelsKey },
    signal: AbortSignal.timeout(9000),
  });
  if (!pRes.ok) {
    throw new Error(`Pexels search failed (${pRes.status}).`);
  }
  const pJson = (await pRes.json()) as {
    photos?: Array<{
      id: number;
      alt?: string;
      width?: number;
      height?: number;
      photographer?: string;
      url?: string;
      src?: { medium?: string; large?: string; landscape?: string };
    }>;
  };
  return (pJson.photos || []).map((item) => ({
    id: `pexels-${item.id}`,
    provider: "pexels",
    title: (item.alt || cleanQuery).slice(0, 100),
    altText: item.alt || cleanQuery,
    credit: `${item.photographer || "Contributor"} · Pexels`,
    thumbUrl: item.src?.medium || item.src?.landscape || "",
    fullUrl: item.src?.large || item.src?.landscape || "",
    width: item.width || 1200,
    height: item.height || 800,
    sourcePageUrl: item.url || "https://www.pexels.com",
  }));
}

// ============================================================================
// TAVILY REAL-TIME WEB RESEARCH & NEWS FACT-CHECK
// ============================================================================
export async function searchTavilyWeb(params: {
  query: string;
  topic?: "news" | "general";
  maxResults?: number;
}): Promise<{
  answer?: string;
  results: Array<{
    title: string;
    url: string;
    content: string;
    score: number;
    publishedDate?: string;
  }>;
}> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is not configured in server environment.");
  }
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query: params.query.trim(),
      topic: params.topic || "news",
      search_depth: "basic",
      max_results: Math.min(8, Math.max(1, params.maxResults || 5)),
      include_answer: true,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Tavily research failed (${res.status}): ${errText.slice(0, 120)}`);
  }
  const json = (await res.json()) as {
    answer?: string;
    results?: Array<{
      title?: string;
      url?: string;
      content?: string;
      score?: number;
      published_date?: string;
    }>;
  };
  return {
    answer: json.answer,
    results: (json.results || []).map((r) => ({
      title: r.title || "Untitled Web Source",
      url: r.url || "",
      content: r.content || "",
      score: typeof r.score === "number" ? Number(r.score.toFixed(3)) : 0.5,
      publishedDate: r.published_date,
    })),
  };
}

