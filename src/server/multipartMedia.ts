// Multipart media upload parsing for the authenticated admin media endpoint.
// The admin UI currently sends JSON { dataUrl }, but the documented workflow
// uses multipart/form-data. Accept both without changing the JSON contract.
export type MultipartMediaUpload =
  | { body: Record<string, unknown> }
  | { error: string }
  | null;

async function fileToDataUrl(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return `data:${file.type || "application/octet-stream"};base64,${btoa(binary)}`;
}

function stringField(form: FormData, key: string): string | undefined {
  const value = form.get(key);
  return typeof value === "string" ? value : undefined;
}

function numberField(form: FormData, key: string): number | undefined {
  const value = form.get(key);
  if (value === null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function parseMultipartMediaUpload(request: Request): Promise<MultipartMediaUpload> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) return null;
  const form = await request.formData().catch(() => null);
  if (!form) return { error: "Invalid multipart upload." };
  const file = form.get("file");
  if (!file || typeof (file as File).arrayBuffer !== "function") {
    return { error: "Image file required." };
  }
  const dataUrl = await fileToDataUrl(file as File);
  return {
    body: {
      dataUrl,
      title: stringField(form, "title"),
      altText: stringField(form, "altText"),
      caption: stringField(form, "caption"),
      description: stringField(form, "description"),
      credit: stringField(form, "credit"),
      width: numberField(form, "width"),
      height: numberField(form, "height"),
      folder: stringField(form, "folder") || "general",
    },
  };
}