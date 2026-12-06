import React, { useState } from "react";
import {
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  Globe,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  SUPPORTED_LANGUAGES,
  type ArticleComment,
  type AuditLogEntry,
  type Category,
  type RagChunk,
  type RagDocument,
  type RagQueryResult,
  type SupportedLanguage,
  type TavilyResearchResultItem,
} from "../../shared/types";

export function RagKnowledgeDeskModule({
  documents,
  categories,
  token,
  showToast,
  reload,
}: {
  documents: RagDocument[];
  categories: Category[];
  token: string;
  showToast: (m: string) => void;
  reload: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [sourceType, setSourceType] = useState<RagDocument["sourceType"]>("text");
  const [language, setLanguage] = useState<SupportedLanguage>("en");
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug || "india");
  const [tagsText, setTagsText] = useState("policy, briefing");
  const [rawText, setRawText] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [fileName, setFileName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [submittingDoc, setSubmittingDoc] = useState(false);

  // Chunks inspector
  const [inspectDoc, setInspectDoc] = useState<RagDocument | null>(null);
  const [chunks, setChunks] = useState<RagChunk[]>([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  // Research Q&A
  const [question, setQuestion] = useState("");
  const [queryLang, setQueryLang] = useState<SupportedLanguage>("en");
  const [queryResult, setQueryResult] = useState<RagQueryResult | null>(null);
  const [querying, setQuerying] = useState(false);

  // Draft generation
  const [draftTopic, setDraftTopic] = useState("");
  const [draftCategorySlug, setDraftCategorySlug] = useState(categories[0]?.slug || "india");
  const [draftLang, setDraftLang] = useState<SupportedLanguage>("en");
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [createdDraftInfo, setCreatedDraftInfo] = useState<{ title: string; slug: string } | null>(
    null
  );

  // Tavily Live Web Research
  const [tavilyQuery, setTavilyQuery] = useState("");
  const [tavilyTopic, setTavilyTopic] = useState<"news" | "general">("news");
  const [tavilyAutoIndex, setTavilyAutoIndex] = useState(true);
  const [tavilyLoading, setTavilyLoading] = useState(false);
  const [tavilyResponse, setTavilyResponse] = useState<{
    answer?: string;
    results: TavilyResearchResultItem[];
    indexedDocumentId?: string;
  } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".pdf")) setSourceType("pdf");
    else if (lower.endsWith(".docx")) setSourceType("docx");
    else if (lower.endsWith(".csv")) setSourceType("csv");
    else setSourceType("text");

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFileBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const ingestDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("Provide a document title before indexing.");
      return;
    }
    setSubmittingDoc(true);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/rag/documents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          sourceType,
          language,
          categorySlug,
          tags,
          rawText: sourceType === "text" || sourceType === "csv" ? rawText : undefined,
          fileBase64: fileBase64 || undefined,
          sourceUrl: sourceType === "url" ? sourceUrl.trim() : undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        showToast(
          `Indexed "${json.document?.title}" (${json.document?.chunkCount || 0} chunks).`
        );
        setTitle("");
        setRawText("");
        setFileBase64("");
        setFileName("");
        setSourceUrl("");
        await reload();
      } else {
        showToast(json.error || "Failed to index RAG source.");
      }
    } catch {
      showToast("Network error indexing document.");
    } finally {
      setSubmittingDoc(false);
    }
  };

  const viewChunks = async (doc: RagDocument) => {
    setInspectDoc(doc);
    setLoadingChunks(true);
    try {
      const res = await fetch(`/api/admin/rag/documents/${doc.id}/chunks`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setChunks(json.chunks || []);
      }
    } finally {
      setLoadingChunks(false);
    }
  };

  const reindexDoc = async (doc: RagDocument) => {
    const res = await fetch(`/api/admin/rag/documents/${doc.id}/reindex`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (res.ok) {
      showToast(`Re-indexed ${doc.title} (${json.document?.chunkCount || 0} chunks).`);
      await reload();
    } else {
      showToast(json.error || "Re-index failed.");
    }
  };

  const deleteDoc = async (doc: RagDocument) => {
    const res = await fetch(`/api/admin/rag/documents/${doc.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      if (inspectDoc?.id === doc.id) {
        setInspectDoc(null);
        setChunks([]);
      }
      showToast(`Deleted "${doc.title}" from RAG Knowledge Base.`);
      await reload();
    }
  };

  const runResearchQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setQuerying(true);
    try {
      const res = await fetch("/api/admin/rag/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: question.trim(), language: queryLang }),
      });
      const json = await res.json();
      if (res.ok) {
        setQueryResult(json.result);
      } else {
        showToast(json.error || "Query failed.");
      }
    } finally {
      setQuerying(false);
    }
  };

  const generateGroundedDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTopic.trim()) return;
    setGeneratingDraft(true);
    setCreatedDraftInfo(null);
    try {
      const res = await fetch("/api/admin/rag/generate-draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          topic: draftTopic.trim(),
          categorySlug: draftCategorySlug,
          language: draftLang,
        }),
      });
      const json = await res.json();
      if (res.ok && json.article) {
        setCreatedDraftInfo({ title: json.article.title, slug: json.article.slug });
        setDraftTopic("");
        showToast(`Created grounded DRAFT "${json.article.title}" in Article Studio.`);
        await reload();
      } else {
        showToast(json.error || "Failed to generate grounded draft.");
      }
    } finally {
      setGeneratingDraft(false);
    }
  };

  const runTavilyResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tavilyQuery.trim().length < 3) {
      showToast("Enter at least 3 characters for live web research.");
      return;
    }
    setTavilyLoading(true);
    try {
      const res = await fetch("/api/admin/rag/tavily-research", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          query: tavilyQuery.trim(),
          topic: tavilyTopic,
          maxResults: 5,
          autoIndex: tavilyAutoIndex,
          categorySlug,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setTavilyResponse({
          answer: json.answer,
          results: json.results || [],
          indexedDocumentId: json.indexedDocumentId,
        });
        if (json.indexedDocumentId) {
          showToast("Live web citations fetched and auto-indexed into RAG Knowledge Base.");
          await reload();
        } else {
          showToast(`Found ${(json.results || []).length} live web sources.`);
        }
      } else {
        showToast(json.error || "Tavily web research failed.");
      }
    } catch {
      showToast("Network error running Tavily web research.");
    } finally {
      setTavilyLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* INGESTION FORM */}
      <form onSubmit={ingestDocument} className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--admin-text)] flex items-center gap-2">
              <Database size={18} className="text-[var(--admin-primary)]" />
              AI Newsroom & RAG Knowledge Base
            </h2>
            <p className="text-xs text-[var(--admin-text-muted)]">
              Ingest TXT, CSV, PDF, DOCX, or public URLs with vector + lexical hybrid search and strict human-draft editorial guardrails.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-semibold text-[#163C80]">
            {documents.length} Sources Indexed
          </span>
        </div>

        <div className="grid sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Source Document Title *"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value as RagDocument["sourceType"])}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="text">Raw Text / Transcript</option>
            <option value="csv">CSV Dataset</option>
            <option value="pdf">PDF Document</option>
            <option value="docx">Word (.docx)</option>
            <option value="url">Public Web URL</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.code.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <select
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                Desk: {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags (comma-separated)"
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
          <label className="cursor-pointer rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#163C80] inline-flex items-center justify-center gap-1.5 hover:border-[#163C80]">
            <Upload size={14} />
            <span className="truncate">{fileName || "Upload TXT / CSV / PDF / DOCX"}</span>
            <input
              type="file"
              accept=".txt,.csv,.pdf,.docx,text/plain,text/csv,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {sourceType === "url" ? (
          <input
            type="url"
            required
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://pib.gov.in/... (public HTTPS/HTTP URL — internal IPs blocked)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
        ) : (
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={
              fileBase64
                ? `Loaded file "${fileName}". Optional additional notes or leave as-is to extract from file.`
                : "Paste verified press release, parliamentary transcript, CSV rows, or research notes..."
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono"
          />
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submittingDoc}
            className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold hover:bg-[#0f295c] disabled:opacity-50"
          >
            {submittingDoc ? "Chunking & Embedding..." : "Index into RAG Knowledge Base"}
          </button>
        </div>
      </form>

      {/* INDEXED SOURCES TABLE */}
      <div className="admin-card p-6 space-y-4">
        <h3 className="text-base font-bold text-[var(--admin-text)]">
          Indexed Verification Sources ({documents.length})
        </h3>
        {documents.length === 0 ? (
          <p className="text-xs text-[var(--admin-text-muted)]">
            No RAG documents indexed yet. Upload a press release, CSV dataset, PDF, DOCX, or URL above.
          </p>
        ) : (
          <div className="space-y-2.5">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono uppercase font-semibold text-[#163C80]">
                      {doc.sourceType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono uppercase">
                      {doc.language}
                    </span>
                    <span
                      className={`font-semibold ${
                        doc.status === "indexed"
                          ? "text-emerald-700"
                          : doc.status === "failed"
                          ? "text-red-600"
                          : "text-amber-600"
                      }`}
                    >
                      {doc.status.toUpperCase()}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {doc.chunkCount} chunks · {doc.charCount.toLocaleString("en-IN")} chars
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-[var(--admin-text)] mt-1 truncate">
                    {doc.title}
                  </p>
                  {doc.sourceUrl && (
                    <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                      <Globe size={11} /> {doc.sourceUrl}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => viewChunks(doc)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:border-[#163C80]"
                  >
                    Chunks
                  </button>
                  <button
                    type="button"
                    onClick={() => reindexDoc(doc)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold inline-flex items-center gap-1 hover:border-[#163C80]"
                  >
                    <RefreshCw size={12} /> Re-index
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc)}
                    className="p-1.5 rounded-lg border border-red-200 text-red-600 bg-white hover:bg-red-50"
                    aria-label="Delete RAG document"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {inspectDoc && (
          <div className="mt-4 p-4 rounded-xl border border-[#163C80]/30 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#163C80] flex items-center gap-1.5">
                <FileText size={14} /> Chunks for {inspectDoc.title}
              </h4>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            {loadingChunks ? (
              <p className="text-xs text-slate-500">Loading chunks...</p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-2">
                {chunks.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <span className="font-mono text-[10px] font-semibold text-[#EA661B] mr-2">
                      #{c.chunkIndex + 1} · ~{c.tokenEstimate} tokens
                      {c.embedding && c.embedding.length > 0 ? ` · ${c.embedding.length}-dim vector` : ""}
                    </span>
                    <p className="text-slate-700 mt-1 whitespace-pre-wrap">{c.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* LIVE WEB RESEARCH (TAVILY AI) */}
      <div className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--admin-text)] flex items-center gap-2">
              <Globe size={16} className="text-[#163C80]" />
              Live Web Research &amp; Fact-Check (Tavily AI)
            </h3>
            <p className="text-xs text-[var(--admin-text-muted)]">
              Search live news &amp; official sources in real time and optionally auto-index cited briefs into the RAG Knowledge Base.
            </p>
          </div>
        </div>

        <form onSubmit={runTavilyResearch} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-center">
          <input
            type="text"
            required
            value={tavilyQuery}
            onChange={(e) => setTavilyQuery(e.target.value)}
            placeholder="e.g. RBI repo rate decision April 2026 official press release..."
            className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
          <select
            value={tavilyTopic}
            onChange={(e) => setTavilyTopic(e.target.value as "news" | "general")}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="news">Topic: Breaking News</option>
            <option value="general">Topic: General Web</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={tavilyAutoIndex}
              onChange={(e) => setTavilyAutoIndex(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Auto-index into RAG</span>
          </label>
          <button
            type="submit"
            disabled={tavilyLoading}
            className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold hover:bg-[#0f295c] disabled:opacity-50"
          >
            {tavilyLoading ? "Researching..." : "Search Live Web"}
          </button>
        </form>

        {tavilyResponse && (
          <div className="space-y-3 pt-3 border-t border-slate-200 text-xs">
            {tavilyResponse.indexedDocumentId && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                Auto-indexed into RAG Knowledge Base ({tavilyResponse.indexedDocumentId}).
              </div>
            )}
            {tavilyResponse.answer && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-bold text-[#163C80]">Tavily Executive Summary</p>
                <p className="text-slate-700 leading-relaxed">{tavilyResponse.answer}</p>
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-3">
              {tavilyResponse.results.map((item, idx) => (
                <div
                  key={`${item.url}-${idx}`}
                  className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#163C80] hover:underline inline-flex items-center gap-1"
                    >
                      <span>{item.title}</span>
                      <ExternalLink size={11} className="shrink-0" />
                    </a>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {item.score}
                    </span>
                  </div>
                  <p className="text-slate-600 line-clamp-3 leading-relaxed">{item.content}</p>
                  {item.publishedDate && (
                    <p className="text-[10px] font-mono text-slate-400">{item.publishedDate}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* RESEARCH Q&A + DRAFT GENERATOR GRID */}
      <div className="grid xl:grid-cols-2 gap-6">
        {/* RESEARCH Q&A */}
        <div className="admin-card p-6 space-y-4">
          <h3 className="text-base font-bold text-[var(--admin-text)] flex items-center gap-2">
            <Search size={16} className="text-[#163C80]" />
            Grounded Research Q&A (Citations + Fact Separation)
          </h3>
          <form onSubmit={runResearchQuery} className="space-y-3">
            <textarea
              rows={3}
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a factual research question across uploaded briefings and datasets..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={queryLang}
                onChange={(e) => setQueryLang(e.target.value as SupportedLanguage)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    Respond in {l.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={querying}
                className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold disabled:opacity-50"
              >
                {querying ? "Synthesizing..." : "Query Knowledge Base"}
              </button>
            </div>
          </form>

          {queryResult && (
            <div className="space-y-3 pt-2 border-t border-slate-200 text-xs">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Synthesis Summary</span>
                <span className="font-mono">{queryResult.modelUsed}</span>
              </div>
              <p className="text-sm text-slate-800 leading-relaxed">{queryResult.answer}</p>

              {queryResult.verifiedFacts.length > 0 && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                  <p className="font-bold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 size={13} /> Verified Source Facts
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-emerald-900">
                    {queryResult.verifiedFacts.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {queryResult.unverifiedClaims.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-1">
                  <p className="font-bold text-amber-800 flex items-center gap-1">
                    <ShieldAlert size={13} /> Unverified / External Claims Requiring Check
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                    {queryResult.unverifiedClaims.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {queryResult.editorialAnalysis && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="font-bold text-slate-700 mb-1">Editorial Analysis</p>
                  <p className="text-slate-600">{queryResult.editorialAnalysis}</p>
                </div>
              )}

              {queryResult.citations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-bold text-slate-700">Source Citations</p>
                  {queryResult.citations.map((cit, i) => (
                    <div key={i} className="p-2 rounded bg-slate-50 border border-slate-200">
                      <span className="font-semibold text-[#163C80]">
                        {cit.documentTitle} · Chunk #{cit.chunkIndex + 1} (score {cit.score})
                      </span>
                      <p className="text-slate-600 mt-0.5 line-clamp-2">{cit.snippet}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* GROUNDED ARTICLE DRAFT GENERATOR */}
        <div className="admin-card p-6 space-y-4">
          <h3 className="text-base font-bold text-[var(--admin-text)] flex items-center gap-2">
            <Sparkles size={16} className="text-[#EA661B]" />
            Generate Grounded News Draft (Always Saved as Draft)
          </h3>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Retrieves relevant knowledge base chunks and builds a structured NationPath editorial draft queued for human review before publication.
          </p>
          <form onSubmit={generateGroundedDraft} className="space-y-3">
            <input
              type="text"
              required
              value={draftTopic}
              onChange={(e) => setDraftTopic(e.target.value)}
              placeholder="Topic or headline prompt (e.g. RBI Digital Rupee Pilot Expansion)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={draftCategorySlug}
                onChange={(e) => setDraftCategorySlug(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    Desk: {c.name}
                  </option>
                ))}
              </select>
              <select
                value={draftLang}
                onChange={(e) => setDraftLang(e.target.value as SupportedLanguage)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={generatingDraft}
              className="w-full py-2.5 px-4 rounded-lg bg-[#EA661B] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {generatingDraft ? "Generating Grounded Draft..." : "Create Draft in Article Studio"}
            </button>
          </form>

          {createdDraftInfo && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
              <p className="font-bold text-emerald-800">
                Draft Queued for Editorial Review (status: draft)
              </p>
              <p className="text-emerald-900 font-semibold">{createdDraftInfo.title}</p>
              <p className="text-emerald-700 font-mono">slug: {createdDraftInfo.slug}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuditLogsAndCommentsModule({
  auditLogs,
  comments,
  token,
  showToast,
  reload,
}: {
  auditLogs: AuditLogEntry[];
  comments: ArticleComment[];
  token: string;
  showToast: (m: string) => void;
  reload: () => Promise<void>;
}) {
  const [filterText, setFilterText] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  const updateCommentStatus = async (id: string, status: ArticleComment["status"]) => {
    const res = await fetch(`/api/admin/comments/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Comment marked as ${status}.`);
      await reload();
    }
  };

  const deleteComment = async (id: string) => {
    const res = await fetch(`/api/admin/comments/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Comment permanently removed.");
      await reload();
    }
  };

  const actions = ["all", ...Array.from(new Set(auditLogs.map((l) => l.resourceType)))];
  const filteredLogs = auditLogs.filter((l) => {
    if (actionFilter !== "all" && l.resourceType !== actionFilter) return false;
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* MODERATED COMMENTS QUEUE */}
      <div className="admin-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--admin-text)]">
              Reader Comments Moderation Queue ({comments.length})
            </h2>
            <p className="text-xs text-[var(--admin-text-muted)]">
              Approve, hide, or remove reader submissions across all articles.
            </p>
          </div>
        </div>

        {comments.length === 0 ? (
          <p className="text-xs text-slate-500">No reader comments recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {comments.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#111111]">{c.authorName}</span>
                    {c.authorEmail && <span className="text-slate-500">({c.authorEmail})</span>}
                    <span
                      className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                        c.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : c.status === "hidden"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {c.status}
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {new Date(c.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{c.body}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {c.status !== "approved" && (
                    <button
                      type="button"
                      onClick={() => updateCommentStatus(c.id, "approved")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Approve
                    </button>
                  )}
                  {c.status !== "hidden" && (
                    <button
                      type="button"
                      onClick={() => updateCommentStatus(c.id, "hidden")}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      Hide
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteComment(c.id)}
                    className="p-1.5 rounded-lg border border-red-200 text-red-600 bg-white"
                    aria-label="Delete comment"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AUDIT TRAIL TABLE */}
      <div className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--admin-text)]">
              Platform Security & Editorial Audit Logs ({filteredLogs.length})
            </h2>
            <p className="text-xs text-[var(--admin-text-muted)]">
              Immutable ledger of admin actions, article publications, Supabase cloud syncs, RAG indexing, and role updates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search actor, action, summary..."
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              {actions.map((a) => (
                <option key={a} value={a}>
                  Resource: {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[520px] overflow-y-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-[11px] uppercase text-slate-500 sticky top-0">
              <tr>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Actor</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Resource</th>
                <th className="py-2.5 px-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                    {log.actorName}
                    {log.actorRole ? (
                      <span className="ml-1 font-normal text-slate-400">({log.actorRole})</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[#163C80] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-semibold text-slate-500">
                    {log.resourceType}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{log.summary}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No matching audit events recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
