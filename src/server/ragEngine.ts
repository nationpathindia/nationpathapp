import crypto from "node:crypto";
import zlib from "node:zlib";
import type { RagChunk, RagDocument, SupportedLanguage } from "../shared/types";
import { embedTextsWithGemini } from "./geminiService";
import { isSafePublicHttpUrl } from "./rssAndElectionSync";

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16) || 32));
}

export function extractTextFromCsv(raw: string): string {
  const lines = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return "";

  const parseCsvLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = parseCsvLine(lines[0]);
  if (lines.length === 1) return headers.join(" | ");
  const out: string[] = [];
  for (let r = 1; r < lines.length; r += 1) {
    const row = parseCsvLine(lines[r]);
    const pairs = row
      .map((val, idx) => {
        const key = headers[idx] || `Col ${idx + 1}`;
        return val ? `${key}: ${val}` : "";
      })
      .filter(Boolean);
    if (pairs.length) out.push(pairs.join(" | "));
  }
  return out.join("\n");
}

export function extractTextFromDocxBuffer(buf: Buffer): string {
  // Pure-Node PKZIP End-Of-Central-Directory / Central-Directory scanner (no native deps)
  let eocdOffset = -1;
  for (let i = Math.max(0, buf.length - 65557); i <= buf.length - 22; i += 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
    }
  }

  const readXml = (rawXmlBuf: Buffer): string => {
    const xml = rawXmlBuf.toString("utf8");
    return decodeXmlEntities(
      xml
        .replace(/<\/w:p>/gi, "\n")
        .replace(/<w:tab\/>/gi, " ")
        .replace(/<w:br[^>]*\/>/gi, "\n")
        .replace(/<[^>]+>/g, "")
    )
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  };

  if (eocdOffset >= 0) {
    const cdOffset = buf.readUInt32LE(eocdOffset + 16);
    const totalEntries = buf.readUInt16LE(eocdOffset + 10);
    let pos = cdOffset;
    for (let idx = 0; idx < totalEntries && pos + 46 <= buf.length; idx += 1) {
      if (buf.readUInt32LE(pos) !== 0x02014b50) break;
      const compressionMethod = buf.readUInt16LE(pos + 10);
      const compressedSize = buf.readUInt32LE(pos + 20);
      const nameLen = buf.readUInt16LE(pos + 28);
      const extraLen = buf.readUInt16LE(pos + 30);
      const commentLen = buf.readUInt16LE(pos + 32);
      const localHeaderOffset = buf.readUInt32LE(pos + 42);
      const fileName = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
      pos += 46 + nameLen + extraLen + commentLen;

      if (fileName === "word/document.xml" && localHeaderOffset + 30 <= buf.length) {
        const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
        const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
        const slice = buf.subarray(dataStart, dataStart + compressedSize);
        if (compressionMethod === 0) return readXml(slice);
        if (compressionMethod === 8) return readXml(zlib.inflateRawSync(slice));
      }
    }
  }

  // Fallback: scan local file headers sequentially when compressedSize > 0
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    if (name === "word/document.xml" && compSize > 0 && dataStart + compSize <= buf.length) {
      const slice = buf.subarray(dataStart, dataStart + compSize);
      return readXml(method === 8 ? zlib.inflateRawSync(slice) : slice);
    }
    offset = dataStart + Math.max(1, compSize);
  }

  throw new Error("Could not locate word/document.xml inside the uploaded DOCX archive.");
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextTokensFromPdfStream(decoded: string): string[] {
  const chunks: string[] = [];
  const btBlocks = [...decoded.matchAll(/BT([\s\S]*?)ET/g)];
  const targets = btBlocks.length > 0 ? btBlocks.map((m) => m[1]) : [decoded];
  for (const block of targets) {
    for (const m of block.matchAll(/\(([^()]*|\\[()])*\)\s*Tj/g)) {
      const inner = m[0].replace(/\s*Tj$/, "").slice(1, -1);
      const clean = unescapePdfLiteral(inner).trim();
      if (clean) chunks.push(clean);
    }
    for (const arr of block.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const parts: string[] = [];
      for (const lit of arr[1].matchAll(/\(([^()]*|\\[()])*\)/g)) {
        parts.push(unescapePdfLiteral(lit[0].slice(1, -1)));
      }
      const joined = parts.join("").trim();
      if (joined) chunks.push(joined);
    }
  }
  return chunks;
}

export function extractTextFromPdfBuffer(buf: Buffer): string {
  const latin = buf.toString("latin1");
  const pieces: string[] = [];

  for (const match of latin.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const startIdx = (match.index ?? 0) + match[0].indexOf(match[1]);
    const rawSlice = buf.subarray(startIdx, startIdx + match[1].length);
    let textStream = "";
    try {
      textStream = zlib.inflateSync(rawSlice).toString("latin1");
    } catch {
      try {
        textStream = zlib.inflateRawSync(rawSlice).toString("latin1");
      } catch {
        textStream = rawSlice.toString("latin1");
      }
    }
    pieces.push(...extractTextTokensFromPdfStream(textStream));
  }

  if (!pieces.length) {
    pieces.push(...extractTextTokensFromPdfStream(latin));
  }

  const combined = pieces.join(" ").replace(/\s+/g, " ").trim();
  if (combined.length >= 20) return combined;

  // Fallback printable ASCII runs for simple PDFs
  const asciiRuns = latin.match(/[A-Za-z0-9 ,.;:'"!?%₹/-]{18,}/g) || [];
  const filtered = asciiRuns.filter(
    (s) => !/(endobj|stream|FlateDecode|FontDescriptor|MediaBox|Catalog|Pages)/i.test(s)
  );
  return filtered.join("\n").trim();
}

export async function fetchAndExtractPublicUrl(url: string): Promise<{ text: string; detectedTitle?: string }> {
  if (!isSafePublicHttpUrl(url)) {
    throw new Error("Only public HTTP(S) URLs are permitted (private/loopback addresses are blocked).");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "NationPathIndiaKnowledgeBot/1.0 (+https://nationpathindia.com)",
        Accept: "text/html, text/plain, application/json;q=0.9",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Source URL returned HTTP ${res.status}`);
    }
    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > 1_500_000) {
      throw new Error("Remote source exceeds the 1.5 MB ingestion limit.");
    }
    const raw = (await res.text()).slice(0, 1_500_000);
    const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const detectedTitle = titleMatch ? decodeXmlEntities(titleMatch[1]).trim() : undefined;
    const stripped = decodeXmlEntities(
      raw
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
        .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    )
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!stripped || stripped.length < 25) {
      throw new Error("Could not extract meaningful readable text from that URL.");
    }
    return { text: stripped, detectedTitle };
  } finally {
    clearTimeout(timeout);
  }
}

export function chunkDocumentText(rawText: string, chunkSize = 750, overlap = 140): string[] {
  const clean = rawText.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const boundary = Math.max(
        clean.lastIndexOf("\n\n", end),
        clean.lastIndexOf(". ", end),
        clean.lastIndexOf("। ", end),
        clean.lastIndexOf(" ", end)
      );
      if (boundary > start + Math.floor(chunkSize * 0.5)) {
        end = boundary + 1;
      }
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 120);
  }
  return chunks;
}

export async function ingestRagDocument(input: {
  title: string;
  sourceType: RagDocument["sourceType"];
  sourceUrl?: string;
  categorySlug?: string;
  language?: SupportedLanguage;
  tags?: string[];
  uploadedBy?: string;
  rawText?: string;
  fileBase64?: string;
}): Promise<{ document: RagDocument; chunks: RagChunk[]; extractedText: string }> {
  let extractedText = input.rawText?.trim() || "";
  let finalTitle = input.title.trim();

  if (input.sourceType === "url") {
    if (!input.sourceUrl) throw new Error("sourceUrl is required for URL ingestion.");
    const fetched = await fetchAndExtractPublicUrl(input.sourceUrl);
    extractedText = fetched.text;
    if (!finalTitle && fetched.detectedTitle) finalTitle = fetched.detectedTitle.slice(0, 120);
  } else if (input.fileBase64) {
    const cleanB64 = input.fileBase64.replace(/^data:[^;]+;base64,/, "");
    const buf = Buffer.from(cleanB64, "base64");
    if (buf.length > 6_000_000) {
      throw new Error("Uploaded document exceeds 6 MB limit.");
    }
    if (input.sourceType === "pdf") {
      extractedText = extractTextFromPdfBuffer(buf);
    } else if (input.sourceType === "docx") {
      extractedText = extractTextFromDocxBuffer(buf);
    } else if (input.sourceType === "csv") {
      extractedText = extractTextFromCsv(buf.toString("utf8"));
    } else {
      extractedText = buf.toString("utf8").trim();
    }
  } else if (input.sourceType === "csv" && extractedText) {
    extractedText = extractTextFromCsv(extractedText);
  }

  if (!extractedText || extractedText.length < 15) {
    throw new Error("Document contained insufficient extractable text (min 15 characters required).");
  }

  const docId = `ragdoc-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const pieceTexts = chunkDocumentText(extractedText);
  const embeddings = await embedTextsWithGemini(pieceTexts);

  const chunks: RagChunk[] = pieceTexts.map((text, idx) => ({
    id: `ragchk-${crypto.randomUUID().slice(0, 8)}`,
    documentId: docId,
    documentTitle: finalTitle || "Untitled Source",
    chunkIndex: idx + 1,
    content: text,
    tokenEstimate: Math.max(1, Math.ceil(text.split(/\s+/).length * 1.3)),
    embedding: embeddings[idx],
    metadata: {
      sourceType: input.sourceType,
      sourceUrl: input.sourceUrl,
      categorySlug: input.categorySlug,
      language: input.language || "en",
    },
    createdAt: now,
  }));

  const document: RagDocument = {
    id: docId,
    title: finalTitle || "Untitled Source",
    sourceType: input.sourceType,
    sourceUrl: input.sourceUrl,
    categorySlug: input.categorySlug,
    language: input.language || "en",
    tags: input.tags || [],
    status: "indexed",
    chunkCount: chunks.length,
    charCount: extractedText.length,
    uploadedBy: input.uploadedBy,
    createdAt: now,
    updatedAt: now,
  };

  return { document, chunks, extractedText };
}

export async function reindexExistingRagChunks(
  doc: RagDocument,
  existingChunks: RagChunk[]
): Promise<{ document: RagDocument; chunks: RagChunk[] }> {
  const combined = existingChunks
    .filter((c) => c.documentId === doc.id)
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((c) => c.content)
    .join("\n\n");
  if (!combined) {
    throw new Error("No cached text chunks found to re-index for this document.");
  }
  const pieceTexts = chunkDocumentText(combined);
  const embeddings = await embedTextsWithGemini(pieceTexts);
  const now = new Date().toISOString();

  const updatedChunks: RagChunk[] = pieceTexts.map((text, idx) => ({
    id: `ragchk-${crypto.randomUUID().slice(0, 8)}`,
    documentId: doc.id,
    documentTitle: doc.title,
    chunkIndex: idx + 1,
    content: text,
    tokenEstimate: Math.max(1, Math.ceil(text.split(/\s+/).length * 1.3)),
    embedding: embeddings[idx],
    metadata: {
      sourceType: doc.sourceType,
      sourceUrl: doc.sourceUrl,
      categorySlug: doc.categorySlug,
      language: doc.language,
    },
    createdAt: now,
  }));

  const updatedDoc: RagDocument = {
    ...doc,
    status: "indexed",
    chunkCount: updatedChunks.length,
    charCount: combined.length,
    updatedAt: now,
  };

  return { document: updatedDoc, chunks: updatedChunks };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

export async function searchRagChunks(
  chunks: RagChunk[],
  query: string,
  topK = 6,
  filterDocumentIds?: string[]
): Promise<Array<RagChunk & { score: number }>> {
  const pool =
    filterDocumentIds && filterDocumentIds.length > 0
      ? chunks.filter((c) => filterDocumentIds.includes(c.documentId))
      : chunks;
  if (!pool.length) return [];

  const [queryEmbedding] = await embedTextsWithGemini([query]);
  const queryTerms = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
  const uniqueTerms = [...new Set(queryTerms)];

  return pool
    .map((chunk) => {
      const hay = `${chunk.documentTitle} ${chunk.content}`.toLowerCase();
      let hits = 0;
      for (const term of uniqueTerms) {
        if (hay.includes(term)) hits += 1;
      }
      const lexicalScore = uniqueTerms.length > 0 ? hits / uniqueTerms.length : 0;
      const vectorScore =
        queryEmbedding && chunk.embedding ? Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding)) : 0;
      const combined =
        queryEmbedding && chunk.embedding ? vectorScore * 0.72 + lexicalScore * 0.28 : lexicalScore;
      return { ...chunk, score: Number(combined.toFixed(4)) };
    })
    .filter((c) => c.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
