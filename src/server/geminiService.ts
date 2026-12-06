import { GoogleGenAI, Type } from "@google/genai";
import { SUPPORTED_LANGUAGES, type Article, type StorySlide, type SupportedLanguage } from "../shared/types";

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 8);
}

export function resolveGeminiModel(): string {
  const raw = process.env.GEMINI_MODEL?.trim().toLowerCase();
  if (!raw) return "gemini-4-hydrogen";
  // Block prohibited/deprecated 1.5 and 2.0 models and normalize common lite aliases
  if (/^gemini-(1\.5|2\.0|pro$)/.test(raw)) return "gemini-4-hydrogen";
  if (raw === "gemini-3.5-flash-lite" || raw === "flash lite" || raw === "gemini lite") {
    return "gemini-3.1-flash-lite";
  }
  if (raw === "gemini-4-hydrogen" || raw === "gemini-3.1-flash-lite") {
    return raw;
  }
  return "gemini-4-hydrogen";
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in server secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export async function embedTextsWithGemini(texts: string[]): Promise<Array<number[] | undefined>> {
  if (!texts.length || !hasGeminiApiKey()) {
    return texts.map(() => undefined);
  }
  const ai = getGeminiClient();
  const embeddings: Array<number[] | undefined> = [];
  const batchSize = 16;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize).map((t) => t.slice(0, 6000));
    try {
      const result = await ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: batch,
      });
      const vectors = Array.isArray(result.embeddings) ? result.embeddings : [];
      for (let j = 0; j < batch.length; j += 1) {
        const vec = vectors[j]?.values;
        embeddings.push(Array.isArray(vec) && vec.length > 0 ? vec : undefined);
      }
    } catch (err) {
      console.warn("[Gemini Embedding] Fallback to lexical scoring:", err instanceof Error ? err.message : err);
      for (let j = 0; j < batch.length; j += 1) {
        embeddings.push(undefined);
      }
    }
  }
  return embeddings;
}

export async function enhanceArticleWithAI(title: string, content: string): Promise<{
  shortBrief: string;
  whyItMatters: string;
  keyHighlights: string[];
  keyTakeaways: string[];
  hindiTitle: string;
  hindiExcerpt: string;
}> {
  const ai = getGeminiClient();
  const plainText = content.replace(/<[^>]+>/g, " ").slice(0, 4000);
  const response = await ai.models.generateContent({
    model: resolveGeminiModel(),
    contents: `Analyze this Nation Path India news article and return structured editorial intelligence and Hindi translation.\nTitle: ${title}\nBody: ${plainText}`,
    config: {
      systemInstruction:
        "You are an independent senior editor at Nation Path India. Produce concise, factual, neutral editorial intelligence without hype.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          shortBrief: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
          keyHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
          hindiTitle: { type: Type.STRING },
          hindiExcerpt: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim());
  return {
    shortBrief: parsed.shortBrief || "",
    whyItMatters: parsed.whyItMatters || "",
    keyHighlights: Array.isArray(parsed.keyHighlights) ? parsed.keyHighlights : [],
    keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways : [],
    hindiTitle: parsed.hindiTitle || title,
    hindiExcerpt: parsed.hindiExcerpt || "",
  };
}

export async function translateArticleContent(input: {
  title: string;
  excerpt: string;
  content: string;
  shortBrief?: string;
  whyItMatters?: string;
  targetLanguage: SupportedLanguage;
}): Promise<{
  language: SupportedLanguage;
  title: string;
  excerpt: string;
  content: string;
  shortBrief?: string;
  whyItMatters?: string;
  isMachineTranslated: boolean;
  modelUsed: string;
}> {
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === input.targetLanguage) || SUPPORTED_LANGUAGES[0];
  if (!hasGeminiApiKey()) {
    throw new Error("GEMINI_API_KEY is required for AI translation into " + langMeta.name);
  }
  const ai = getGeminiClient();
  const cleanHtml = input.content.slice(0, 7500);
  const response = await ai.models.generateContent({
    model: resolveGeminiModel(),
    contents: `Translate this Nation Path India journalism piece into ${langMeta.name} (${langMeta.nativeLabel}, language code '${langMeta.code}'). Preserve HTML paragraph/heading tags cleanly in content and keep proper nouns/numbers exact.\n\nTitle: ${input.title}\nExcerpt: ${input.excerpt}\nShort Brief: ${input.shortBrief || ""}\nWhy It Matters: ${input.whyItMatters || ""}\nBody HTML:\n${cleanHtml}`,
    config: {
      systemInstruction: `You are a bilingual newsroom copy editor fluent in ${langMeta.name} (${langMeta.nativeLabel}) and English. Produce accurate, journalistic ${langMeta.name} copy without altering facts or numbers.`,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          content: { type: Type.STRING },
          shortBrief: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim());
  return {
    language: input.targetLanguage,
    title: parsed.title || input.title,
    excerpt: parsed.excerpt || input.excerpt,
    content: parsed.content || input.content,
    shortBrief: parsed.shortBrief || input.shortBrief,
    whyItMatters: parsed.whyItMatters || input.whyItMatters,
    isMachineTranslated: true,
    modelUsed: "gemini-4-hydrogen",
  };
}

export async function synthesiseRagAnswer(
  query: string,
  retrievedChunks: Array<{
    documentId: string;
    documentTitle: string;
    chunkIndex: number;
    content: string;
    score: number;
  }>
): Promise<{
  answer: string;
  verifiedFacts: string[];
  unverifiedClaims: string[];
  editorialAnalysis: string;
  modelUsed: string;
}> {
  if (!retrievedChunks.length) {
    return {
      answer: "No indexed documents matched your query. Please upload or index reference sources first.",
      verifiedFacts: [],
      unverifiedClaims: ["Query has no matching evidence in the current newsroom knowledge base."],
      editorialAnalysis: "Ingest PDF, DOCX, CSV, TXT, or verified public source URLs before generating coverage.",
      modelUsed: "rag-retrieval-guardrail",
    };
  }

  const contextBlock = retrievedChunks
    .map(
      (c, i) =>
        `[Source ${i + 1}: "${c.documentTitle}", chunk #${c.chunkIndex}, score=${c.score.toFixed(3)}]\n${c.content}`
    )
    .join("\n\n---\n\n");

  if (!hasGeminiApiKey()) {
    const facts = retrievedChunks.slice(0, 4).map((c) => `[${c.documentTitle} #${c.chunkIndex}] ${c.content.slice(0, 220).trim()}`);
    return {
      answer: `Grounded retrieval matched ${retrievedChunks.length} source excerpts from ${new Set(retrievedChunks.map((c) => c.documentTitle)).size} indexed document(s). Configure GEMINI_API_KEY on the server for full narrative synthesis.`,
      verifiedFacts: facts,
      unverifiedClaims: ["Any context outside the matched source excerpts remains unverified."],
      editorialAnalysis: "Top matching passages returned via hybrid lexical ranking.",
      modelUsed: "lexical-rag-fallback",
    };
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: resolveGeminiModel(),
    contents: `Newsroom Query: ${query}\n\nRetrieved Knowledge Base Sources:\n${contextBlock}`,
    config: {
      systemInstruction:
        "You are an investigative fact-checking editor for Nation Path India. Answer strictly using the retrieved sources. Explicitly separate Verified Source Facts (directly stated in the cited excerpts), Unverified Claims / Open Questions (things missing or uncertain), and Editorial Analysis. Never fabricate statistics or quotes.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          verifiedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
          unverifiedClaims: { type: Type.ARRAY, items: { type: Type.STRING } },
          editorialAnalysis: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim());
  return {
    answer: parsed.answer || "",
    verifiedFacts: Array.isArray(parsed.verifiedFacts) ? parsed.verifiedFacts : [],
    unverifiedClaims: Array.isArray(parsed.unverifiedClaims) ? parsed.unverifiedClaims : [],
    editorialAnalysis: parsed.editorialAnalysis || "",
    modelUsed: "gemini-4-hydrogen",
  };
}

export async function generateRagNewsDraft(
  topic: string,
  retrievedChunks: Array<{
    documentId: string;
    documentTitle: string;
    chunkIndex: number;
    content: string;
    score: number;
  }>,
  language: SupportedLanguage = "en"
): Promise<{
  title: string;
  excerpt: string;
  content: string;
  shortBrief: string;
  whyItMatters: string;
  keyHighlights: string[];
  keyTakeaways: string[];
  tags: string[];
  citationsNote: string;
  modelUsed: string;
}> {
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];
  const contextBlock = retrievedChunks
    .map((c, i) => `[Source ${i + 1}: "${c.documentTitle}" #${c.chunkIndex}]\n${c.content}`)
    .join("\n\n---\n\n");

  if (!hasGeminiApiKey()) {
    const bulletFacts = retrievedChunks.map((c) => `<li><strong>${c.documentTitle} (#${c.chunkIndex}):</strong> ${c.content.slice(0, 260)}</li>`).join("");
    return {
      title: `Draft Report: ${topic.slice(0, 88)}`,
      excerpt: retrievedChunks[0]?.content.slice(0, 175) || topic,
      content: `<p><strong>Editorial Draft Note:</strong> Generated from ${retrievedChunks.length} indexed knowledge-base excerpts. Requires editor verification before publication.</p><ul>${bulletFacts}</ul>`,
      shortBrief: retrievedChunks[0]?.content.slice(0, 220) || topic,
      whyItMatters: "Draft compiled from uploaded newsroom briefing sources; verify attributions before approving.",
      keyHighlights: retrievedChunks.slice(0, 3).map((c) => `${c.documentTitle}: ${c.content.slice(0, 110)}`),
      keyTakeaways: ["Draft held in review queue pending desk approval."],
      tags: ["Newsroom Draft", "Source-Grounded"],
      citationsNote: `Sources: ${[...new Set(retrievedChunks.map((c) => c.documentTitle))].join(", ")}`,
      modelUsed: "lexical-draft-fallback",
    };
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: resolveGeminiModel(),
    contents: `Draft a factual newsroom article in ${langMeta.name} (${langMeta.nativeLabel}) on the topic below using ONLY the retrieved source documents.\n\nTopic / Assignment: ${topic}\n\nRetrieved Sources:\n${contextBlock}`,
    config: {
      systemInstruction:
        "You are a senior journalist at Nation Path India. Write an objective, publication-grade news draft grounded exclusively in the provided sources. Output clean HTML paragraphs (<p>, <h3>, <ul>, <li>) in 'content', cite source documents clearly, and avoid inventing details not present in the excerpts.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          content: { type: Type.STRING },
          shortBrief: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
          keyHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          citationsNote: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim());
  return {
    title: parsed.title || `Draft: ${topic}`,
    excerpt: parsed.excerpt || topic,
    content: parsed.content || `<p>${topic}</p>`,
    shortBrief: parsed.shortBrief || "",
    whyItMatters: parsed.whyItMatters || "",
    keyHighlights: Array.isArray(parsed.keyHighlights) ? parsed.keyHighlights : [],
    keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways : [],
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    citationsNote: parsed.citationsNote || "",
    modelUsed: "gemini-4-hydrogen",
  };
}

export async function checkHeadlineDuplicateWithAI(
  candidateTitle: string,
  existingArticles: Array<{ id: string; title: string; slug: string; status: string }>
): Promise<{
  hasPotentialDuplicates: boolean;
  matches: Array<{ id: string; title: string; slug: string; status: string; similarity: number; reason: string }>;
}> {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2)
    );
  const candTokens = tokenize(candidateTitle);
  const lexicalCandidates = existingArticles
    .filter((a) => a.title.trim().length > 0)
    .map((a) => {
      const t = tokenize(a.title);
      let inter = 0;
      for (const w of candTokens) if (t.has(w)) inter += 1;
      const union = candTokens.size + t.size - inter;
      const jaccard = union > 0 ? inter / union : 0;
      return { ...a, similarity: Number(jaccard.toFixed(2)) };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 8);

  const highLexical = lexicalCandidates.filter((c) => c.similarity >= 0.35);

  if (!hasGeminiApiKey()) {
    return {
      hasPotentialDuplicates: highLexical.length > 0,
      matches: highLexical.map((m) => ({
        ...m,
        reason: `Lexical headline overlap (${Math.round(m.similarity * 100)}%)`,
      })),
    };
  }

  try {
    const ai = getGeminiClient();
    const listText = lexicalCandidates.map((c) => `- [${c.id}] ${c.title}`).join("\n");
    const response = await ai.models.generateContent({
      model: resolveGeminiModel(),
      contents: `Candidate Headline: "${candidateTitle}"\n\nExisting Newsroom Headlines:\n${listText}\n\nIdentify any existing headlines that cover the same specific news story or duplicate event.`,
      config: {
        systemInstruction: "Return concise semantic duplicate matches with similarity 0..1 and a short reason.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  similarity: { type: Type.NUMBER },
                  reason: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text ?? "{}").trim()) as {
      matches?: Array<{ id: string; similarity: number; reason: string }>;
    };
    const merged = (parsed.matches || [])
      .filter((m) => (m.similarity || 0) >= 0.55)
      .map((m) => {
        const orig = lexicalCandidates.find((c) => c.id === m.id);
        return orig
          ? {
              id: orig.id,
              title: orig.title,
              slug: orig.slug,
              status: orig.status,
              similarity: Number(m.similarity.toFixed(2)),
              reason: m.reason || "Semantic topic overlap",
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const finalMatches =
      merged.length > 0
        ? merged
        : highLexical.map((m) => ({ ...m, reason: `Lexical headline overlap (${Math.round(m.similarity * 100)}%)` }));

    return {
      hasPotentialDuplicates: finalMatches.length > 0,
      matches: finalMatches,
    };
  } catch {
    return {
      hasPotentialDuplicates: highLexical.length > 0,
      matches: highLexical.map((m) => ({ ...m, reason: `Lexical headline overlap (${Math.round(m.similarity * 100)}%)` })),
    };
  }
}

export async function generateStorySlidesFromArticle(article: Article): Promise<Omit<StorySlide, "id">[]> {
  const ai = getGeminiClient();
  const plainText = article.content.replace(/<[^>]+>/g, " ").slice(0, 3500);
  const response = await ai.models.generateContent({
    model: resolveGeminiModel(),
    contents: `Convert this Nation Path India article into a punchy 4-slide visual Insta-Type News Story.\nTitle: ${article.title}\nExcerpt: ${article.excerpt}\nBody: ${plainText}`,
    config: {
      systemInstruction:
        "Produce crisp, scannable vertical news slides (max 10 words headline, max 24 words caption per slide).",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            kicker: { type: Type.STRING },
            headline: { type: Type.STRING },
            caption: { type: Type.STRING },
          },
        },
      },
    },
  });

  const rawSlides = JSON.parse((response.text ?? "[]").trim()) as Array<{
    kicker?: string;
    headline?: string;
    caption?: string;
  }>;

  const palette = ["#163C80", "#0B1220", "#1E3A8A", "#8B6A25"];
  return rawSlides.slice(0, 5).map((s, idx) => ({
    slideOrder: idx + 1,
    mediaType: idx === 0 && article.primaryImage ? "image" : "gradient",
    mediaUrl: idx === 0 ? article.primaryImage : undefined,
    bgColor: palette[idx % palette.length],
    kicker: s.kicker || article.category?.name?.toUpperCase() || "NEWS BRIEF",
    headline: s.headline || article.title.slice(0, 60),
    caption: s.caption || article.excerpt.slice(0, 120),
    ctaLabel: idx === rawSlides.length - 1 ? "Read Full Story" : undefined,
    ctaUrl: idx === rawSlides.length - 1 ? `/news/${article.category?.slug || "india"}/${article.slug}` : undefined,
    durationMs: 6000,
  }));
}

export async function enrichAstroReportWithAI(input: {
  fullName: string;
  ascendant: string;
  moonSign: string;
  nakshatra: string;
  reportTitle: string;
  summary: string;
  keyFindings: string[];
}): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: resolveGeminiModel(),
    contents: `Write a deeply insightful, grounded Vedic Jyotish interpretation (140-180 words) for:\nName: ${input.fullName}\nAscendant: ${input.ascendant}\nMoon Sign: ${input.moonSign}\nNakshatra: ${input.nakshatra}\nReport Focus: ${input.reportTitle}\nCalculated Summary: ${input.summary}\nFindings: ${input.keyFindings.join("; ")}`,
    config: {
      systemInstruction:
        "You are a classical Parashara Vedic astrologer for NationPath Astro Intelligence. Be clear, constructive, specific to the calculated placements, and avoid fatalism.",
    },
  });
  return (response.text ?? "").trim();
}
