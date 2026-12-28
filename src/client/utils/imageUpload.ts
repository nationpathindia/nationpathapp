const MAX_BYTES = Math.floor(3.8 * 1024 * 1024);
const MAX_DIMENSION = 1920;

// Public media origin that hosts R2 objects directly (no serving path in the
// app origin, so images would fail to load in the browser).
const R2_PUBLIC_ORIGIN = "media.nationpathindia.com";

/**
 * Rewrite a media URL that is served directly from the public R2 origin onto
 * same-origin proxy route so the browser never resolves the standalone media
 * host. Non-R2 URLs (local builtin, /uploads/, external HTTPS) pass through
 * unchanged. Returns the original string when the input is not a usable URL.
 */
export function mediaProxyUrl(url: string | null | undefined): string {
  const raw = (url || "").trim();
  if (!raw) return "";
  // Already a same-origin proxy path or a local asset — leave as-is.
  if (raw.startsWith("/api/media/serve/") || raw.startsWith("/uploads/") || raw.startsWith("/src/") || raw.startsWith("/assets/")) {
    return raw;
  }
  try {
    const u = new URL(raw);
    if (u.hostname === R2_PUBLIC_ORIGIN) {
      const key = u.pathname.replace(/^\/+/, "");
      return `/api/media/serve/${key}`;
    }
  } catch {
    // Not an absolute URL; fall through to passthrough.
  }
  return raw;
}

function estimatedDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read the selected image file."));
    };
    reader.onerror = () => reject(new Error("Could not read the selected image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The selected file could not be decoded as an image. Use a PNG, JPG, or WEBP photo."));
    img.src = src;
  });
}

export async function prepareImageDataUrl(file: File): Promise<string> {
  const original = await fileToDataUrl(file);
  const type = (file.type || "").toLowerCase();
  const needsConversion =
    type === "image/gif" || type === "image/heic" || type === "image/heif" || type === "image/avif";
  if (!needsConversion && estimatedDataUrlBytes(original) <= MAX_BYTES) {
    return original;
  }
  let img: HTMLImageElement;
  try {
    img = await loadImage(original);
  } catch {
    // This browser cannot decode the file (e.g. HEIC outside Safari).
    // Never send an undecodable payload to the API: fail here with a clear
    // message, unless the original is already an accepted format within
    // the server's size limit.
    const accepted = /^data:image\/(png|jpe?g|webp);base64,/i.test(original);
    if (accepted && estimatedDataUrlBytes(original) <= 8 * 1024 * 1024) return original;
    const label = type.includes("hei") ? "This HEIC/HEIF photo" : "This image";
    throw new Error(`${label} could not be read by this browser. Convert it to JPG or PNG and try again.`);
  }
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  let quality = 0.85;
  let dimensionScale = scale;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * dimensionScale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * dimensionScale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return original;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (estimatedDataUrlBytes(dataUrl) <= MAX_BYTES) return dataUrl;
    if (quality > 0.55) quality -= 0.12;
    else dimensionScale *= 0.8;
  }
  throw new Error("This image is too large even after compression. Try a smaller photo.");
}

export async function probeImageDimensions(src: string): Promise<{ width: number; height: number } | null> {
  try {
    const img = await loadImage(src);
    const width = img.naturalWidth || 0;
    const height = img.naturalHeight || 0;
    return width > 0 && height > 0 ? { width, height } : null;
  } catch {
    return null;
  }
}

export type ImageSourceKind = "empty" | "r2" | "local-default" | "local-upload" | "external";

export interface ImageSourceInfo {
  kind: ImageSourceKind;
  filename: string;
  label: string;
  isR2: boolean;
}

// User-facing description of an image URL: a readable filename plus where
// the image actually lives, so editors never have to decode a raw source
// path (e.g. /src/assets/images/...) to understand what they are seeing.
export function describeImageSource(url: string | undefined | null): ImageSourceInfo {
  const raw = (url || "").trim();
  if (!raw) return { kind: "empty", filename: "", label: "No image selected", isR2: false };
  let filename = raw.split(/[?#]/)[0].split("/").filter(Boolean).pop() || "image";
  try {
    filename = decodeURIComponent(filename);
  } catch {
    // keep the raw segment when it is not valid percent-encoding
  }
  let host = "";
  try {
    host = new URL(raw).hostname;
  } catch {
    host = "";
  }
  if (host === "media.nationpathindia.com") {
    return { kind: "r2", filename, label: "R2 media (nationpath-media)", isR2: true };
  }
  if (raw.startsWith("/src/") || raw.startsWith("/assets/") || raw.startsWith("src/")) {
    return { kind: "local-default", filename, label: "Local default image — not uploaded to R2", isR2: false };
  }
  if (raw.startsWith("/uploads/")) {
    return { kind: "local-upload", filename, label: "Local upload — not in R2", isR2: false };
  }
  if (/^https?:\/\//i.test(raw)) {
    return { kind: "external", filename, label: "External image URL", isR2: false };
  }
  return { kind: "local-default", filename, label: "Local image — not uploaded to R2", isR2: false };
}

export interface MediaUploadPayload {
  dataUrl: string;
  derivativeDataUrl?: string;
  derivativeOf?: string;
  skipDerivative?: boolean;
  title?: string;
  altText?: string;
  caption?: string;
  description?: string;
  credit?: string;
  width?: number;
  height?: number;
  folder?: string;
}

// Generate an optimized WebP derivative from the master data URL (canvas
// re-encode, max 1920px, quality 0.82). Returns null when the browser
// cannot encode WebP or cannot decode the master — the master upload then
// proceeds alone and remains the public delivery URL.
export async function prepareWebpDerivative(dataUrl: string): Promise<string | null> {
  try {
    if (/^data:image\/webp[;,]/i.test(dataUrl)) return null;
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const derivative = canvas.toDataURL("image/webp", 0.82);
    return /^data:image\/webp;base64,/i.test(derivative) ? derivative : null;
  } catch {
    return null;
  }
}

export function uploadMediaWithProgress(
  payload: MediaUploadPayload,
  token: string,
  onProgress?: (percent: number) => void
): Promise<any> {
  return (async () => {
    const withDerivative: MediaUploadPayload = { ...payload };
    if (!payload.skipDerivative && !payload.derivativeDataUrl) {
      withDerivative.derivativeDataUrl = (await prepareWebpDerivative(payload.dataUrl)) || undefined;
    }
    return uploadMediaJson(withDerivative, token, onProgress);
  })();
}

function uploadMediaJson(
  payload: MediaUploadPayload,
  token: string,
  onProgress?: (percent: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/media/upload");
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / Math.max(1, event.total)) * 100)));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload. Check the connection and retry."));
    // Keep metadata within the API schema limits so long file names or
    // article headlines can never trip server validation.
    const safePayload: MediaUploadPayload = {
      ...payload,
      title: payload.title?.slice(0, 120),
      altText: payload.altText?.slice(0, 240),
      caption: payload.caption?.slice(0, 300),
      description: payload.description?.slice(0, 500),
      credit: payload.credit?.slice(0, 120),
    };
    xhr.onload = () => {
      let json: any = {};
      try {
        json = JSON.parse(xhr.responseText || "{}");
      } catch {
        json = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(json);
      else reject(new Error(json?.error || `Upload failed (HTTP ${xhr.status}).`));
    };
    xhr.send(JSON.stringify(safePayload));
  });
}
