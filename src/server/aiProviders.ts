import { GoogleGenAI, Type } from "@google/genai";
import type { SupportedLanguage } from "../shared/types";

export type AIProvider = "cloudflare" | "gemini";

export type AIModel =
  | "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
  | "@cf/meta/llama-3.1-8b-instruct-fp8"
  | "@cf/mistral/mistral-7b-instruct-v0.2"
  | "@cf/google/gemma-2-9b-it"
  | "@cf/microsoft/phi-3.5-mini-instruct"
  | "gemini-4-hydrogen"
  | "gemini-3.1-flash-lite";

export interface AIProviderConfig {
  provider: AIProvider;
  model: AIModel;
  apiKey?: string;
  accountId?: string;
  gatewayId?: string;
}

export interface AIGenerationRequest {
  prompt: string;
  systemInstruction?: string;
  responseSchema?: Record<string, unknown>;
  temperature?: number;
  maxTokens?: number;
}

export interface AIGenerationResult {
  text: string;
  modelUsed: string;
  providerUsed: AIProvider;
  tokensUsed?: { input: number; output: number };
  generationTimeMs: number;
  metadata?: Record<string, unknown>;
}

export interface AIProviderError extends Error {
  provider: AIProvider;
  model: AIModel;
  retryable: boolean;
  statusCode?: number;
}

export type AITaskType =
  | "article_draft"
  | "headline_options"
  | "headline_improve"
  | "introduction"
  | "short_brief"
  | "background_context"
  | "key_highlights"
  | "key_takeaways"
  | "why_it_matters"
  | "faqs"
  | "summary"
  | "translation"
  | "rewrite_clarity"
  | "grammar_structure"
  | "seo_metadata"
  | "categories_tags"
  | "social_captions"
  | "rag_draft"
  | "wire_processing"
  | "ingestion_classification";

export interface AIGenerationMetadata {
  provider: AIProvider;
  model: AIModel;
  taskType: AITaskType;
  language: SupportedLanguage;
  timestamp: string;
  articleId?: string;
  draftId?: string;
  status: "success" | "error" | "partial";
  errorMessage?: string;
  tokensUsed?: { input: number; output: number };
  generationTimeMs: number;
  promptHash: string;
}

const CLOUDFLARE_MODEL_CATALOG: Record<AIModel, { provider: "cloudflare"; name: string }> = {
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { provider: "cloudflare", name: "Llama 3.3 70B (Fast)" },
  "@cf/meta/llama-3.1-8b-instruct-fp8": { provider: "cloudflare", name: "Llama 3.1 8B" },
  "@cf/mistral/mistral-7b-instruct-v0.2": { provider: "cloudflare", name: "Mistral 7B Instruct" },
  "@cf/google/gemma-2-9b-it": { provider: "cloudflare", name: "Gemma 2 9B IT" },
  "@cf/microsoft/phi-3.5-mini-instruct": { provider: "cloudflare", name: "Phi-3.5 Mini Instruct" },
  "gemini-4-hydrogen": { provider: "cloudflare", name: "Gemini 4 Hydrogen (via Cloudflare)" },
  "gemini-3.1-flash-lite": { provider: "cloudflare", name: "Gemini 3.1 Flash Lite (via Cloudflare)" },
};

const GEMINI_MODEL_CATALOG: Record<AIModel, { provider: "gemini"; name: string }> = {
  "gemini-4-hydrogen": { provider: "gemini", name: "Gemini 4 Hydrogen" },
  "gemini-3.1-flash-lite": { provider: "gemini", name: "Gemini 3.1 Flash Lite" },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { provider: "gemini", name: "N/A" },
  "@cf/meta/llama-3.1-8b-instruct-fp8": { provider: "gemini", name: "N/A" },
  "@cf/mistral/mistral-7b-instruct-v0.2": { provider: "gemini", name: "N/A" },
  "@cf/google/gemma-2-9b-it": { provider: "gemini", name: "N/A" },
  "@cf/microsoft/phi-3.5-mini-instruct": { provider: "gemini", name: "N/A" },
};

export function getCloudflareModels(): AIModel[] {
  return [
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct-fp8",
    "@cf/mistral/mistral-7b-instruct-v0.2",
    "@cf/google/gemma-2-9b-it",
    "@cf/microsoft/phi-3.5-mini-instruct",
  ];
}

export function getGeminiModels(): AIModel[] {
  return ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
}

export function getAllAvailableModels(): AIModel[] {
  return [...getCloudflareModels(), ...getGeminiModels()];
}

export function getModelInfo(model: AIModel): { provider: AIProvider; name: string } | null {
  if (CLOUDFLARE_MODEL_CATALOG[model]) return CLOUDFLARE_MODEL_CATALOG[model];
  if (GEMINI_MODEL_CATALOG[model]) return GEMINI_MODEL_CATALOG[model];
  return null;
}

export function isModelAvailableForProvider(model: AIModel, provider: AIProvider): boolean {
  const info = getModelInfo(model);
  return info?.provider === provider;
}

export function getDefaultModelForProvider(provider: AIProvider): AIModel {
  switch (provider) {
    case "cloudflare":
      return "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
    case "gemini":
      return "gemini-4-hydrogen";
  }
}

export function hasCloudflareAIConfig(env: CloudflareEnv): boolean {
  return Boolean(env.CLOUDFLARE_ACCOUNT_ID && (env.CLOUDFLARE_AI_API_TOKEN || env.CF_AI_API_TOKEN));
}

export function hasGeminiConfig(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 8);
}

export async function generateWithCloudflareAI(
  env: CloudflareEnv,
  request: AIGenerationRequest,
  model: AIModel = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
): Promise<AIGenerationResult> {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = env.CLOUDFLARE_AI_API_TOKEN || env.CF_AI_API_TOKEN;
  const gatewayId = env.CLOUDFLARE_AI_GATEWAY_ID;

  if (!accountId || !apiToken) {
    throw createProviderError("cloudflare", model, "Cloudflare AI not configured: missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_AI_API_TOKEN", false, 503);
  }

  const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run`;
  const url = gatewayId ? `${baseUrl}/${model}@${gatewayId}` : `${baseUrl}/${model}`;

  const messages = [];
  if (request.systemInstruction) {
    messages.push({ role: "system", content: request.systemInstruction });
  }
  messages.push({ role: "user", content: request.prompt });

  const body: Record<string, unknown> = {
    messages,
    temperature: request.temperature ?? 0.7,
    max_tokens: request.maxTokens ?? 2048,
  };

  if (request.responseSchema) {
    body.response_format = { type: "json_schema", json_schema: request.responseSchema };
  }

  const startTime = Date.now();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const generationTimeMs = Date.now() - startTime;

  if (!response.ok) {
    const errorText = await response.text();
    throw createProviderError(
      "cloudflare",
      model,
      `Cloudflare AI error (${response.status}): ${errorText.slice(0, 500)}`,
      response.status >= 500,
      response.status
    );
  }

  const data = (await response.json()) as {
    result?: { response?: string; usage?: { prompt_tokens: number; completion_tokens: number } };
    success: boolean;
    errors?: Array<{ message: string }>;
  };

  if (!data.success || !data.result?.response) {
    const errorMsg = data.errors?.[0]?.message || "Unknown Cloudflare AI error";
    throw createProviderError("cloudflare", model, errorMsg, true);
  }

  return {
    text: data.result.response,
    modelUsed: model,
    providerUsed: "cloudflare",
    tokensUsed: data.result.usage
      ? { input: data.result.usage.prompt_tokens, output: data.result.usage.completion_tokens }
      : undefined,
    generationTimeMs,
    metadata: { gatewayId },
  };
}

export async function generateWithGemini(
  request: AIGenerationRequest,
  model: AIModel = "gemini-4-hydrogen"
): Promise<AIGenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw createProviderError("gemini", model, "GEMINI_API_KEY not configured", false, 503);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "nationpath-ai-writing" } },
  });

  const contents = request.systemInstruction
    ? [{ role: "user", parts: [{ text: `${request.systemInstruction}\n\n${request.prompt}` }] }]
    : [{ role: "user", parts: [{ text: request.prompt }] }];

  const startTime = Date.now();
  const config: Record<string, unknown> = {
    temperature: request.temperature ?? 0.7,
    maxOutputTokens: request.maxTokens ?? 2048,
  };

  if (request.responseSchema) {
    config.responseMimeType = "application/json";
    config.responseSchema = request.responseSchema;
  }

  const response = await ai.models.generateContent({
    model,
    contents,
    config,
  });

  const generationTimeMs = Date.now() - startTime;

  const text = response.text || "";
  if (!text) {
    throw createProviderError("gemini", model, "Empty response from Gemini", true);
  }

  return {
    text,
    modelUsed: model,
    providerUsed: "gemini",
    tokensUsed: response.usageMetadata
      ? { input: response.usageMetadata.promptTokenCount || 0, output: response.usageMetadata.candidatesTokenCount || 0 }
      : undefined,
    generationTimeMs,
  };
}

export async function generateWithFallback(
  env: CloudflareEnv,
  request: AIGenerationRequest,
  preferredProvider: AIProvider = "cloudflare",
  preferredModel?: AIModel
): Promise<AIGenerationResult> {
  const providers: Array<{ provider: AIProvider; model: AIModel }> = [];

  if (preferredProvider === "cloudflare" && hasCloudflareAIConfig(env)) {
    providers.push({
      provider: "cloudflare",
      model: preferredModel && isModelAvailableForProvider(preferredModel, "cloudflare")
        ? preferredModel
        : getDefaultModelForProvider("cloudflare"),
    });
    if (hasGeminiConfig()) {
      providers.push({
        provider: "gemini",
        model: preferredModel && isModelAvailableForProvider(preferredModel, "gemini")
          ? preferredModel
          : getDefaultModelForProvider("gemini"),
      });
    }
  } else if (preferredProvider === "gemini" && hasGeminiConfig()) {
    providers.push({
      provider: "gemini",
      model: preferredModel && isModelAvailableForProvider(preferredModel, "gemini")
        ? preferredModel
        : getDefaultModelForProvider("gemini"),
    });
    if (hasCloudflareAIConfig(env)) {
      providers.push({
        provider: "cloudflare",
        model: preferredModel && isModelAvailableForProvider(preferredModel, "cloudflare")
          ? preferredModel
          : getDefaultModelForProvider("cloudflare"),
      });
    }
  } else if (hasCloudflareAIConfig(env)) {
    providers.push({
      provider: "cloudflare",
      model: getDefaultModelForProvider("cloudflare"),
    });
    if (hasGeminiConfig()) {
      providers.push({
        provider: "gemini",
        model: getDefaultModelForProvider("gemini"),
      });
    }
  } else if (hasGeminiConfig()) {
    providers.push({
      provider: "gemini",
      model: getDefaultModelForProvider("gemini"),
    });
  }

  if (providers.length === 0) {
    throw createProviderError("gemini", "gemini-4-hydrogen", "No AI providers configured", false, 503);
  }

  let lastError: Error | null = null;
  for (const { provider, model } of providers) {
    try {
      if (provider === "cloudflare") {
        return await generateWithCloudflareAI(env, request, model);
      } else {
        return await generateWithGemini(request, model);
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const aiError = err as AIProviderError;
      if (!aiError.retryable) {
        throw err;
      }
      console.warn(`[AI Provider] ${provider}/${model} failed, trying fallback:`, aiError.message);
    }
  }

  throw lastError || new Error("All AI providers failed");
}

function createProviderError(
  provider: AIProvider,
  model: AIModel,
  message: string,
  retryable: boolean,
  statusCode?: number
): AIProviderError {
  const error = new Error(message) as AIProviderError;
  error.provider = provider;
  error.model = model;
  error.retryable = retryable;
  error.statusCode = statusCode;
  return error;
}

export function buildPromptForTask(
  taskType: AITaskType,
  params: Record<string, unknown>
): { prompt: string; systemInstruction: string; responseSchema?: Record<string, unknown> } {
  const language = (params.language as SupportedLanguage) || "en";
  const langNames: Record<SupportedLanguage, string> = {
    en: "English",
    hi: "Hindi",
    bho: "Bhojpuri",
    new: "Newari",
    mai: "Maithili",
    ne: "Nepali",
  };
  const languageName = langNames[language] || "English";

  switch (taskType) {
    case "article_draft": {
      const topic = params.topic as string;
      const sourceMaterial = params.sourceMaterial as string | undefined;
      const style = params.style as string | undefined;
      const length = params.length as string | undefined;
      const category = params.category as string | undefined;
      return {
        systemInstruction: `You are a senior journalist at NationPath India. Write factual, neutral, well-structured news articles in ${languageName}. Never invent facts, quotes, or statistics. Clearly distinguish between supplied facts and generated wording. If source material is provided, base the article on it. If only a topic is given, mark output as an unverified working draft requiring fact-checking.`,
        prompt: `Write a complete news article in ${languageName}.\n\nTopic/Headline: ${topic}\n${sourceMaterial ? `\nSource Material / Research Notes:\n${sourceMaterial}` : ""}\n${category ? `\nCategory: ${category}` : ""}\n${style ? `\nStyle/Tone: ${style}` : ""}\n${length ? `\nTarget Length: ${length}` : ""}\n\nRequirements:\n- Factual, neutral, journalistic tone\n- Inverted pyramid structure (lead, body, context)\n- Preserve all proper nouns, numbers, and dates exactly\n- If source material provided, attribute facts to sources\n- If no source material, clearly mark as unverified draft\n- Include headline, excerpt, and full body with HTML paragraph tags`,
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
            verificationStatus: { type: Type.STRING },
          },
          required: ["title", "excerpt", "content"],
        },
      };
    }

    case "headline_options": {
      const topic = params.topic as string;
      const currentHeadline = params.currentHeadline as string | undefined;
      return {
        systemInstruction: `You are a senior copy editor at NationPath India. Generate compelling, accurate headline options in ${languageName}. Never sensationalize or misrepresent.`,
        prompt: `Generate 8 headline options for a NationPath India article in ${languageName}.\n\n${currentHeadline ? `Current headline: ${currentHeadline}\n` : ""}Topic: ${topic}\n\nRequirements:\n- Mix of straightforward, descriptive, and engaging variants\n- All factually accurate to the topic\n- SEO-friendly (50-60 chars ideal)\n- No clickbait, no invented claims\n- Return as JSON array of objects with "headline" and "style" fields`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headlines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  style: { type: Type.STRING },
                  seoScore: { type: Type.NUMBER },
                },
                required: ["headline", "style"],
              },
            },
          },
          required: ["headlines"],
        },
      };
    }

    case "headline_improve": {
      const currentHeadline = params.currentHeadline as string;
      const instruction = params.instruction as string | undefined;
      return {
        systemInstruction: `You are a senior copy editor at NationPath India. Improve the given headline in ${languageName} while preserving factual accuracy.`,
        prompt: `Improve this headline: "${currentHeadline}"\n${instruction ? `\nInstruction: ${instruction}` : ""}\n\nRequirements:\n- Maintain factual accuracy\n- Improve clarity, impact, or SEO as requested\n- Return 3 improved variants with rationale`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            variants: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  changeType: { type: Type.STRING },
                },
                required: ["headline", "rationale"],
              },
            },
          },
          required: ["variants"],
        },
      };
    }

    case "introduction": {
      const topic = params.topic as string;
      const context = params.context as string | undefined;
      return {
        systemInstruction: `You are a senior journalist at NationPath India. Write a compelling, factual article introduction (lead) in ${languageName}. Follow inverted pyramid: most critical facts first.`,
        prompt: `Write an article introduction (lead paragraph) in ${languageName}.\n\nTopic: ${topic}\n${context ? `\nContext: ${context}` : ""}\n\nRequirements:\n- 2-3 paragraphs max\n- Answer who, what, when, where, why in first paragraph\n- Neutral, journalistic tone\n- No speculation or opinion\n- Return as JSON with "introduction" field`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            introduction: { type: Type.STRING },
            leadType: { type: Type.STRING },
          },
          required: ["introduction"],
        },
      };
    }

    case "short_brief": {
      const articleContent = params.articleContent as string;
      return {
        systemInstruction: `You are a senior editor at NationPath India. Write a concise 30-second brief in ${languageName} that captures the essential story.`,
        prompt: `Write a 30-second brief (2-3 sentences, ~50 words) in ${languageName} for this article:\n\n${articleContent.slice(0, 3000)}\n\nRequirements:\n- Essential facts only\n- Neutral tone\n- No speculation\n- Return as JSON with "shortBrief" field`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            shortBrief: { type: Type.STRING },
          },
          required: ["shortBrief"],
        },
      };
    }

    case "background_context": {
      const articleContent = params.articleContent as string;
      const topic = params.topic as string;
      return {
        systemInstruction: `You are a senior journalist at NationPath India. Write background context in ${languageName} that explains the broader significance and history behind the story.`,
        prompt: `Write background context in ${languageName} for this topic: ${topic}\n\nArticle excerpt:\n${articleContent.slice(0, 2000)}\n\nRequirements:\n- Historical and contextual facts only\n- Explain why this matters now\n- Cite sources if mentioned in article\n- Neutral, explanatory tone\n- Return as JSON with "background" field`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            background: { type: Type.STRING },
            keyEvents: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["background"],
        },
      };
    }

    case "key_highlights": {
      const articleContent = params.articleContent as string;
      return {
        systemInstruction: `You are a senior editor at NationPath India. Extract 5-7 key highlights in ${languageName} as bullet points.`,
        prompt: `Extract key highlights in ${languageName} from this article:\n\n${articleContent.slice(0, 3000)}\n\nRequirements:\n- 5-7 bullet points\n- Each highlight one concise sentence\n- Factual, from the article only\n- No analysis or opinion\n- Return as JSON with "keyHighlights" array`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            keyHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["keyHighlights"],
        },
      };
    }

    case "key_takeaways": {
      const articleContent = params.articleContent as string;
      return {
        systemInstruction: `You are a senior editor at NationPath India. Extract 4-6 key takeaways in ${languageName} - what the reader should remember.`,
        prompt: `Extract key takeaways in ${languageName} from this article:\n\n${articleContent.slice(0, 3000)}\n\nRequirements:\n- 4-6 takeaways\n- Actionable or insightful\n- Derived from article facts\n- Neutral tone\n- Return as JSON with "keyTakeaways" array`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["keyTakeaways"],
        },
      };
    }

    case "why_it_matters": {
      const articleContent = params.articleContent as string;
      const topic = params.topic as string;
      return {
        systemInstruction: `You are a senior journalist at NationPath India. Write a "Why It Matters" analysis in ${languageName} explaining the broader implications and significance.`,
        prompt: `Write a "Why It Matters" analysis in ${languageName} for: ${topic}\n\nArticle excerpt:\n${articleContent.slice(0, 2000)}\n\nRequirements:\n- Broader implications and significance\n- Impact on stakeholders/citizens\n- Context within larger trends\n- Neutral, analytical tone\n- No speculation presented as fact\n- Return as JSON with "whyItMatters" field`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            whyItMatters: { type: Type.STRING },
            stakeholderImpact: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["whyItMatters"],
        },
      };
    }

    case "faqs": {
      const articleContent = params.articleContent as string;
      const topic = params.topic as string;
      return {
        systemInstruction: `You are a senior editor at NationPath India. Generate 5-8 FAQs in ${languageName} that address reader questions about the topic.`,
        prompt: `Generate FAQs in ${languageName} for: ${topic}\n\nArticle excerpt:\n${articleContent.slice(0, 2000)}\n\nRequirements:\n- 5-8 questions real readers would ask\n- Answers based on article facts only\n- Mark unknowns as "Information not available in current report"\n- Neutral, helpful tone\n- Return as JSON with "faqs" array of {question, answer}`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            faqs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ["question", "answer"],
              },
            },
          },
          required: ["faqs"],
        },
      };
    }

    case "summary": {
      const articleContent = params.articleContent as string;
      return {
        systemInstruction: `You are a senior editor at NationPath India. Write a concise summary in ${languageName}.`,
        prompt: `Write a concise summary in ${languageName} of this article:\n\n${articleContent.slice(0, 4000)}\n\nRequirements:\n- 3-5 sentences\n- Key facts only\n- Neutral tone\n- Return as JSON with "summary" field`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            wordCount: { type: Type.NUMBER },
          },
          required: ["summary"],
        },
      };
    }

    case "translation": {
      const articleContent = params.articleContent as string;
      const targetLanguage = params.targetLanguage as SupportedLanguage;
      const targetLangName = langNames[targetLanguage] || "English";
      return {
        systemInstruction: `You are a bilingual newsroom copy editor fluent in ${targetLangName} and English. Translate accurately preserving facts, numbers, proper nouns, and HTML structure.`,
        prompt: `Translate this NationPath India article into ${targetLangName}:\n\n${articleContent.slice(0, 5000)}\n\nRequirements:\n- Preserve HTML paragraph/heading tags\n- Keep proper nouns, numbers, dates exact\n- Maintain journalistic tone\n- Return as JSON with translated fields`,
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
          },
        },
      };
    }

    case "rewrite_clarity": {
      const selectedText = params.selectedText as string;
      const instruction = params.instruction as string | undefined;
      return {
        systemInstruction: `You are a senior copy editor at NationPath India. Rewrite the selected text for clarity and readability in ${languageName} without changing meaning or facts.`,
        prompt: `Rewrite for clarity in ${languageName}:\n\n${selectedText}\n${instruction ? `\nInstruction: ${instruction}` : ""}\n\nRequirements:\n- Preserve all facts, numbers, proper nouns exactly\n- Improve flow, clarity, readability\n- Maintain journalistic tone\n- Return as JSON with "rewrittenText" field`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rewrittenText: { type: Type.STRING },
            changesMade: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["rewrittenText"],
        },
      };
    }

    case "grammar_structure": {
      const selectedText = params.selectedText as string;
      return {
        systemInstruction: `You are a senior copy editor at NationPath India. Fix grammar, punctuation, and structure issues in ${languageName} without changing meaning.`,
        prompt: `Fix grammar and structure in ${languageName}:\n\n${selectedText}\n\nRequirements:\n- Fix grammar, punctuation, syntax errors\n- Improve sentence structure and flow\n- Preserve all facts and meaning exactly\n- Return as JSON with "correctedText" and "corrections" array`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            correctedText: { type: Type.STRING },
            corrections: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["correctedText"],
        },
      };
    }

    case "seo_metadata": {
      const articleContent = params.articleContent as string;
      const title = params.title as string;
      return {
        systemInstruction: `You are an SEO specialist at NationPath India. Generate optimized SEO title and meta description in ${languageName}.`,
        prompt: `Generate SEO metadata in ${languageName} for:\n\nTitle: ${title}\nContent excerpt: ${articleContent.slice(0, 1500)}\n\nRequirements:\n- SEO title: 50-60 chars, keyword-front-loaded\n- Meta description: 150-160 chars, compelling, includes keyword\n- Return as JSON with "seoTitle" and "seoDescription"`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            seoTitle: { type: Type.STRING },
            seoDescription: { type: Type.STRING },
            focusKeyword: { type: Type.STRING },
          },
          required: ["seoTitle", "seoDescription"],
        },
      };
    }

    case "categories_tags": {
      const articleContent = params.articleContent as string;
      const title = params.title as string;
      return {
        systemInstruction: `You are a newsroom taxonomist at NationPath India. Suggest relevant categories and tags for this article.`,
        prompt: `Suggest categories and tags for:\n\nTitle: ${title}\nContent: ${articleContent.slice(0, 2000)}\n\nAvailable categories: India, Politics, Economy, Technology, World, Sports, Entertainment, Science, Health, Education, Astrology, Elections\n\nRequirements:\n- 1-2 primary categories\n- 5-10 relevant tags\n- Return as JSON with "categories" and "tags" arrays`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            categories: { type: Type.ARRAY, items: { type: Type.STRING } },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["categories", "tags"],
        },
      };
    }

    case "social_captions": {
      const articleContent = params.articleContent as string;
      const title = params.title as string;
      return {
        systemInstruction: `You are a social media editor at NationPath India. Generate platform-optimized captions in ${languageName}.`,
        prompt: `Generate social media captions in ${languageName} for:\n\nTitle: ${title}\nExcerpt: ${articleContent.slice(0, 500)}\n\nRequirements:\n- Twitter/X: 280 chars, hashtags, engaging\n- LinkedIn: Professional, 1-2 paragraphs\n- Facebook: Engaging, community-focused\n- Instagram: Visual-focused, hashtags\n- Return as JSON with platform-specific fields`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            twitter: { type: Type.STRING },
            linkedin: { type: Type.STRING },
            facebook: { type: Type.STRING },
            instagram: { type: Type.STRING },
            hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["twitter", "linkedin", "facebook", "instagram", "hashtags"],
        },
      };
    }

    case "rag_draft": {
      const topic = params.topic as string;
      const context = params.context as string;
      return {
        systemInstruction: `You are a senior journalist at NationPath India. Write a grounded news article in ${languageName} using ONLY the provided source material. Never invent facts. Cite sources inline.`,
        prompt: `Write a grounded news article in ${languageName} using only these sources:\n\nTopic: ${topic}\n\nSource Material:\n${context}\n\nRequirements:\n- Every claim must trace to a source\n- Cite sources as [Source X] inline\n- Mark gaps as "Information not available in sources"\n- Neutral, factual tone\n- Return as JSON with full article structure`,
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
            citationsNote: { type: Type.STRING },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            verificationStatus: { type: Type.STRING },
          },
          required: ["title", "excerpt", "content"],
        },
      };
    }

    case "wire_processing": {
      const wireTitle = params.wireTitle as string;
      const wireDescription = params.wireDescription as string;
      const sourceName = params.sourceName as string;
      return {
        systemInstruction: `You are a senior newsroom editor at NationPath India. Process this agency wire dispatch into a publishable breaking news article in ${languageName}. Preserve all facts from the wire. Add context only from general knowledge, clearly marked.`,
        prompt: `Process this agency wire dispatch into a breaking news article in ${languageName}:\n\nSource: ${sourceName}\nWire Headline: ${wireTitle}\nWire Text: ${wireDescription}\n\nRequirements:\n- Convert wire style to NationPath editorial style\n- Preserve all facts, numbers, quotes exactly\n- Add minimal context only if widely known\n- Mark any added context as "[Context: ...]"\n- Breaking news format: lead, details, context\n- Return as JSON with full article structure`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            excerpt: { type: Type.STRING },
            content: { type: Type.STRING },
            shortBrief: { type: Type.STRING },
            keyHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
            keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
            sourceDesk: {
              type: Type.OBJECT,
              properties: {
                attribution: { type: Type.STRING },
                verifiedBy: { type: Type.STRING },
              },
              required: ["attribution", "verifiedBy"],
            },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            breaking: { type: Type.BOOLEAN },
          },
          required: ["title", "excerpt", "content"],
        },
      };
    }

    case "ingestion_classification": {
      const title = params.title as string;
      const description = params.description as string;
      const sourceCategory = params.sourceCategory as string | undefined;
      const sourceSubcategory = params.sourceSubcategory as string | undefined;
      const sourceName = params.sourceName as string | undefined;
      const isPib = sourceName && sourceName.toLowerCase().includes("pib");
      return {
        systemInstruction: `You are a newsroom classifier at NationPath India. Classify this incoming content for editorial routing with confidence scores. For PIB (Press Information Bureau) content, identify the issuing ministry/department and classify by actual subject matter, not just the source default.`,
        prompt: `Classify this content for editorial routing:

Title: ${title}
Description: ${description}
${sourceName ? `Source: ${sourceName}` : ""}
${sourceCategory ? `Source Default Category: ${sourceCategory}` : ""}
${sourceSubcategory ? `Source Default Subcategory: ${sourceSubcategory}` : ""}
${isPib ? "\nIMPORTANT: This is from PIB (Press Information Bureau). Identify the issuing ministry/department from the content and classify by ACTUAL SUBJECT MATTER, not just 'India'. PIB covers all government domains." : ""}

Categories & Subcategories:
- India: States & Governance, Supreme Court & Law, Rail Highways & Cities, Social Policy & Welfare
- International: Indo-Pacific & Neighbourhood, Global Diplomacy & Summits, Geoeconomics & Trade
- Politics: Parliament & Judiciary, Campaigns & Elections, Cabinet & Federalism
- Economy: RBI Banking & Markets, Industry & Manufacturing, Budget Tax & Startups
- Defence: Border & Security, DRDO & Aerospace, Maritime & Defence Exports
- Technology: AI & Sovereign Compute, Semiconductors & Telecom, DPI & Cybersecurity
- Sports: Indian Cricket, Olympics & Athletics, Chess Football & Leagues
- Education: Universities & Research, Competitive Exams & Admissions, EdTech & Skill India
- Health: Public Health & Hospitals, Medical Research & Pharma, Nutrition & Preventive Care
- Science: Space & ISRO, Physics Biotech & Ocean, Astronomy & Ephemeris
- Environment: Clean Energy & Grid, Climate Monsoon & Water, Forests & Wildlife
- Automobile: EV Mobility, Passenger & Commercial Vehicles, Battery Supply Chains
- Entertainment: Indian Cinema, Regional Storytelling, OTT Originals
- Lifestyle: Modern Living & Design, Indian Culinary Craft, Mindful Routines
- Travel: Heritage Circuits & Destinations, Aviation Connectivity, Eco-Tourism
- Culture: Classical Arts & Literature, Spiritual Traditions, Archaeological Heritage
- Trending: High-Velocity Stories, Viral Explainers, Citizen Discourse

Priority: 1-100 (breaking 90+, major 70-89, routine 40-69, feature <40)
Urgency: breaking, major, routine, feature
Confidence: 0-100

Return JSON with: category, subcategory, priority, tags, urgency, confidence, suggestedDesk`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            subcategory: { type: Type.STRING },
            priority: { type: Type.NUMBER },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            urgency: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            suggestedDesk: { type: Type.STRING },
          },
          required: ["category", "priority", "urgency", "confidence"],
        },
      };
    }

    default:
      return {
        systemInstruction: `You are a helpful assistant at NationPath India. Respond in ${languageName}.`,
        prompt: JSON.stringify(params),
      };
  }
}

export interface CloudflareEnv {
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_AI_API_TOKEN?: string;
  CF_AI_API_TOKEN?: string;
  CLOUDFLARE_AI_GATEWAY_ID?: string;
  GEMINI_API_KEY?: string;
}