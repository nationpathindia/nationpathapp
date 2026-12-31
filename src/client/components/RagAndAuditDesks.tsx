import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  FileText,
  Globe,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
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

function readRagJson<T>(res: Response): Promise<T> {
  return res.json() as Promise<T>;
}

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

  // List filters and session-scoped counters
  const [filterText, setFilterText] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | RagDocument["status"]>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [queryCount, setQueryCount] = useState(0);
  const [draftCount, setDraftCount] = useState(0);

  const filteredDocuments = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    return documents.filter((doc) => {
      if (statusFilter !== "all" && doc.status !== statusFilter) return false;
      if (categoryFilter !== "all" && doc.categorySlug !== categoryFilter) return false;
      if (!query) return true;
      return (
        doc.title.toLowerCase().includes(query) ||
        (doc.sourceUrl?.toLowerCase().includes(query) ?? false) ||
        (Array.isArray(doc.tags) ? doc.tags : []).some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }, [documents, filterText, statusFilter, categoryFilter]);

  const totalChunks = useMemo(
    () => documents.reduce((sum, doc) => sum + doc.chunkCount, 0),
    [documents]
  );
  const indexedCount = useMemo(
    () => documents.filter((doc) => doc.status === "indexed").length,
    [documents]
  );
  const failedCount = useMemo(
    () => documents.filter((doc) => doc.status === "failed").length,
    [documents]
  );
  const hasActiveFilters =
    filterText.trim().length > 0 || statusFilter !== "all" || categoryFilter !== "all";

  const scrollToIngestion = () => {
    document.getElementById("rag-ingest-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const refreshIndex = async () => {
    try {
      await reload();
      showToast("RAG index refreshed.");
    } catch {
      showToast("Failed to refresh RAG index.");
    }
  };

  const clearFilters = () => {
    setFilterText("");
    setStatusFilter("all");
    setCategoryFilter("all");
  };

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
      const json = await readRagJson<{
        document?: { title: string; chunkCount?: number };
        error?: string;
      }>(res);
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
    setChunks([]);
    setLoadingChunks(true);
    try {
      const res = await fetch(`/api/admin/rag/documents/${doc.id}/chunks`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await readRagJson<{ chunks?: RagChunk[] }>(res);
        setChunks(json.chunks || []);
      }
    } finally {
      setLoadingChunks(false);
    }
  };

  const closeInspector = () => {
    setInspectDoc(null);
    setChunks([]);
    setLoadingChunks(false);
  };

  const reindexDoc = async (doc: RagDocument) => {
    const res = await fetch(`/api/admin/rag/documents/${doc.id}/reindex`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await readRagJson<{
      document?: { chunkCount?: number };
      error?: string;
    }>(res);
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
        closeInspector();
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
      const json = await readRagJson<{ result?: RagQueryResult; error?: string }>(res);
      if (res.ok) {
        setQueryResult(json.result ?? null);
        setQueryCount((count) => count + 1);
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
      const json = await readRagJson<{
        article?: { title: string; slug: string };
        error?: string;
      }>(res);
      if (res.ok && json.article) {
        setCreatedDraftInfo({ title: json.article.title, slug: json.article.slug });
        setDraftCount((count) => count + 1);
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
      const json = await readRagJson<{
        answer?: string;
        results?: TavilyResearchResultItem[];
        indexedDocumentId?: string;
        error?: string;
      }>(res);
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
    <div className="flex flex-col gap-6">
      {/* HEADER BAR */}
      <header className="cms2-page-header">
        <div className="cms2-page-header-left">
          <p className="cms2-page-greeting">AI Newsroom Desk</p>
          <h2 className="cms2-page-title">AI Newsroom &amp; RAG Knowledge Base</h2>
          <p className="cms2-page-desc">
            Ingest TXT, CSV, PDF, DOCX, or public URLs with vector + lexical hybrid search and strict
            human-draft editorial guardrails.
          </p>
        </div>
        <div className="cms2-page-actions">
          <span className="cms2-badge origin-editorial">{documents.length} sources indexed</span>
          <button type="button" onClick={scrollToIngestion} className="cms2-btn cms2-btn-outline cms2-btn-sm">
            <Upload size={14} /> New source
          </button>
          <button type="button" onClick={refreshIndex} className="cms2-btn cms2-btn-outline cms2-btn-sm">
            <RefreshCw size={14} /> Refresh index
          </button>
        </div>
      </header>

      {/* KPI STRIP */}
      <section aria-label="RAG knowledge base metrics">
        <div className="cms2-kpi-strip">
          <div className="cms2-kpi-card">
            <div className="min-w-0">
              <p className="kpi-label">Documents indexed</p>
              <p className="kpi-value">{documents.length}</p>
              <p className="kpi-trend neutral">
                {indexedCount} indexed · {failedCount} failed
              </p>
            </div>
            <div className="kpi-icon">
              <Database size={20} />
            </div>
          </div>
          <div className="cms2-kpi-card">
            <div className="min-w-0">
              <p className="kpi-label">Chunks indexed</p>
              <p className="kpi-value">{totalChunks}</p>
              <p className="kpi-trend neutral">Vector + lexical retrievals</p>
            </div>
            <div className="kpi-icon">
              <FileText size={20} />
            </div>
          </div>
          <div className="cms2-kpi-card">
            <div className="min-w-0">
              <p className="kpi-label">Queries today</p>
              <p className="kpi-value">{queryCount}</p>
              <p className="kpi-trend neutral">Counted in this session</p>
            </div>
            <div className="kpi-icon">
              <Search size={20} />
            </div>
          </div>
          <div className="cms2-kpi-card">
            <div className="min-w-0">
              <p className="kpi-label">Drafts generated</p>
              <p className="kpi-value">{draftCount}</p>
              <p className="kpi-trend neutral">Saved as draft in Article Studio</p>
            </div>
            <div className="kpi-icon">
              <Sparkles size={20} />
            </div>
          </div>
        </div>
      </section>

      {/* INGESTION FORM */}
      <form id="rag-ingest-form" onSubmit={ingestDocument} className="cms2-card">
        <div className="cms2-card-header">
          <div>
            <h3 className="cms2-section-title">Index a new source</h3>
            <p className="cms2-section-desc">
              Add verified press releases, transcripts, datasets, or public URLs to the vector + lexical
              index.
            </p>
          </div>
          <span className="cms2-badge origin-editorial">TXT / CSV / PDF / DOCX / URL</span>
        </div>
        <div className="cms2-card-body space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-title">
                Source document title *
              </label>
              <input
                id="rag-doc-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Source Document Title *"
                className="cms2-input"
              />
            </div>
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-source-type">
                Source type
              </label>
              <select
                id="rag-doc-source-type"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as RagDocument["sourceType"])}
                className="cms2-select"
              >
                <option value="text">Raw Text / Transcript</option>
                <option value="csv">CSV Dataset</option>
                <option value="pdf">PDF Document</option>
                <option value="docx">Word (.docx)</option>
                <option value="url">Public Web URL</option>
              </select>
            </div>
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-language">
                Language
              </label>
              <select
                id="rag-doc-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="cms2-select"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-category">
                Desk
              </label>
              <select
                id="rag-doc-category"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="cms2-select"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    Desk: {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-tags">
                Tags
              </label>
              <input
                id="rag-doc-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags (comma-separated)"
                className="cms2-input"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-2">
              <span className="cms2-field-label">File upload</span>
              <label className="cms2-btn cms2-btn-outline cms2-btn-sm cursor-pointer">
                <Upload size={14} />
                <span className="truncate">
                  {fileName || "Choose TXT / CSV / PDF / DOCX"}
                </span>
                <input
                  type="file"
                  accept=".txt,.csv,.pdf,.docx,text/plain,text/csv,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submittingDoc}
                className="cms2-btn cms2-btn-primary w-full"
              >
                {submittingDoc ? "Chunking & Embedding..." : "Index into RAG Knowledge Base"}
              </button>
            </div>
          </div>

          {sourceType === "url" ? (
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-url">
                Public source URL *
              </label>
              <input
                id="rag-doc-url"
                type="url"
                required
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://pib.gov.in/... (public HTTPS/HTTP URL — internal IPs blocked)"
                className="cms2-input"
              />
            </div>
          ) : (
            <div>
              <label className="cms2-field-label" htmlFor="rag-doc-raw">
                Raw text / transcript / CSV rows
              </label>
              <textarea
                id="rag-doc-raw"
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  fileBase64
                    ? `Loaded file "${fileName}". Optional additional notes or leave as-is to extract from file.`
                    : "Paste verified press release, parliamentary transcript, CSV rows, or research notes..."
                }
                className="cms2-textarea font-mono text-xs"
              />
            </div>
          )}
        </div>
      </form>

      {/* FILTER TOOLBAR + DOCUMENT TABLE */}
      <section className="cms2-card">
        <div className="cms2-card-header">
          <div>
            <h3 className="cms2-section-title">Indexed Verification Sources</h3>
            <p className="cms2-section-desc">
              {documents.length} document{documents.length === 1 ? "" : "s"} in the knowledge base. Filter
              by status or desk to narrow the list.
            </p>
          </div>
          <span className="cms2-badge status-indexed">{documents.length} total</span>
        </div>
        <div className="cms2-card-body space-y-4">
          <div className="cms2-filter-toolbar">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search documents, URLs, tags..."
                className="cms2-input pl-8"
                aria-label="Search RAG documents"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | RagDocument["status"])}
              className="cms2-select cms2-filter-select"
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              <option value="indexed">Indexed</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="cms2-select cms2-filter-select"
              aria-label="Filter by desk"
            >
              <option value="all">All desks</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              className="cms2-btn cms2-btn-outline cms2-btn-sm"
            >
              Clear filters
            </button>
            <span className="cms2-kpi-label ml-auto">
              {filteredDocuments.length} of {documents.length}
            </span>
          </div>

          {documents.length === 0 ? (
            <div className="cms2-empty-state">
              <div className="cms2-empty-icon">
                <Upload size={32} />
              </div>
              <p className="cms2-empty-title">No RAG sources indexed yet</p>
              <p className="cms2-empty-desc">
                Upload a press release, CSV dataset, PDF, DOCX, or public URL above to start grounded
                research with citations.
              </p>
              <button
                type="button"
                onClick={scrollToIngestion}
                className="cms2-btn cms2-btn-primary cms2-btn-sm"
              >
                <Upload size={14} /> Index a source
              </button>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="cms2-empty-state">
              <div className="cms2-empty-icon">
                <Search size={32} />
              </div>
              <p className="cms2-empty-title">No documents match your filters</p>
              <p className="cms2-empty-desc">
                Try a different search term, status, or desk, or clear filters to see all indexed sources.
              </p>
              <button type="button" onClick={clearFilters} className="cms2-btn cms2-btn-outline cms2-btn-sm">
                Clear filters
              </button>
            </div>
          ) : (
            <div className="cms2-table-wrap">
              <table className="cms2-data-table">
                <thead>
                  <tr>
                    <th scope="col">Source</th>
                    <th scope="col">Status</th>
                    <th scope="col">Chunks</th>
                    <th scope="col">Uploaded</th>
                    <th scope="col" className="text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDocuments.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <div className="flex items-start gap-3">
                          <div className="cms2-image-thumb flex items-center justify-center">
                            <FileText size={18} />
                          </div>
                          <div className="min-w-0">
                            <p className="cms2-table-headline truncate" title={doc.title}>
                              {doc.title}
                            </p>
                            <p className="cms2-table-excerpt">
                              <span className="font-mono text-[11px] uppercase">{doc.sourceType}</span>
                              <span className="mx-1 text-slate-400">·</span>
                              <span>{doc.language}</span>
                              {doc.tags.length > 0 && (
                                <>
                                  <span className="mx-1 text-slate-400">·</span>
                                  <span className="truncate">{doc.tags.slice(0, 2).join(", ")}</span>
                                </>
                              )}
                            </p>
                            {doc.sourceUrl && (
                              <a
                                href={doc.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[11px] text-[var(--cms2-primary)] hover:underline"
                              >
                                <Globe size={11} className="shrink-0" />
                                <span className="truncate">{doc.sourceUrl}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`cms2-badge status-${doc.status}`}>{doc.status}</span>
                        {doc.errorMessage && (
                          <p className="cms2-field-helper mt-1" title={doc.errorMessage}>
                            {doc.errorMessage}
                          </p>
                        )}
                      </td>
                      <td>
                        <p className="font-semibold text-[var(--cms2-text)]">{doc.chunkCount}</p>
                        <p className="cms2-table-excerpt">
                          {doc.charCount.toLocaleString("en-IN")} chars
                        </p>
                      </td>
                      <td>
                        <p className="text-xs text-[var(--cms2-text-secondary)]">
                          {new Date(doc.createdAt).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                        <p className="cms2-table-excerpt">{doc.uploadedBy ?? "Unknown editor"}</p>
                      </td>
                      <td>
                        <div className="cms2-table-actions justify-end">
                          <button
                            type="button"
                            onClick={() => viewChunks(doc)}
                            className="cms2-action-btn view"
                          >
                            <FileText size={13} /> View chunks
                          </button>
                          <button
                            type="button"
                            onClick={() => reindexDoc(doc)}
                            className="cms2-action-btn edit"
                          >
                            <RefreshCw size={12} /> Re-index
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteDoc(doc)}
                            className="cms2-btn cms2-btn-danger cms2-btn-sm"
                            aria-label={`Delete ${doc.title}`}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* RAG QUERY + DRAFT GENERATOR GRID */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* RESEARCH Q&A */}
        <section className="cms2-card">
          <div className="cms2-card-header">
            <div>
              <h3 className="cms2-section-title">Grounded Research Q&amp;A</h3>
              <p className="cms2-section-desc">
                Citations + fact separation across indexed briefings and datasets.
              </p>
            </div>
            <Search size={18} className="text-[var(--cms2-primary)]" />
          </div>
          <div className="cms2-card-body space-y-4">
            <form onSubmit={runResearchQuery} className="space-y-3">
              <div>
                <label className="cms2-field-label" htmlFor="rag-question">
                  Research question *
                </label>
                <textarea
                  id="rag-question"
                  rows={3}
                  required
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a factual research question across uploaded briefings and datasets..."
                  className="cms2-textarea"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={queryLang}
                  onChange={(e) => setQueryLang(e.target.value as SupportedLanguage)}
                  className="cms2-select cms2-filter-select"
                  aria-label="Response language"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      Respond in {l.name}
                    </option>
                  ))}
                </select>
                <button type="submit" disabled={querying} className="cms2-btn cms2-btn-primary">
                  {querying ? "Synthesizing..." : "Query Knowledge Base"}
                </button>
              </div>
            </form>

            {queryResult && (
              <div className="space-y-3 border-t border-[var(--cms2-border)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="cms2-label m-0">Synthesis summary</p>
                  <span className="cms2-citation-meta">{queryResult.modelUsed}</span>
                </div>
                <p className="cms2-result-answer">{queryResult.answer}</p>

                {queryResult.verifiedFacts.length > 0 && (
                  <div className="cms2-notice-success">
                    <p className="flex items-center gap-1 font-bold">
                      <CheckCircle2 size={14} /> Verified source facts
                    </p>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {queryResult.verifiedFacts.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {queryResult.unverifiedClaims.length > 0 && (
                  <div className="cms2-notice-warning">
                    <p className="flex items-center gap-1 font-bold">
                      <ShieldAlert size={14} /> Unverified / external claims requiring check
                    </p>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {queryResult.unverifiedClaims.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {queryResult.editorialAnalysis && (
                  <div className="cms2-panel">
                    <p className="font-bold text-[var(--cms2-text)]">Editorial analysis</p>
                    <p className="cms2-result-answer mt-1">{queryResult.editorialAnalysis}</p>
                  </div>
                )}

                {queryResult.citations.length > 0 && (
                  <div className="space-y-2">
                    <p className="cms2-label m-0">Source citations</p>
                    {queryResult.citations.map((cit, i) => (
                      <div key={i} className="cms2-citation">
                        <p className="cms2-citation-title">{cit.documentTitle}</p>
                        <p className="cms2-citation-meta">
                          Chunk #{cit.chunkIndex + 1} · score {cit.score}
                        </p>
                        <p className="cms2-citation-snippet">{cit.snippet}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* GROUNDED ARTICLE DRAFT GENERATOR */}
        <section className="cms2-card">
          <div className="cms2-card-header">
            <div>
              <h3 className="cms2-section-title">Generate Grounded News Draft</h3>
              <p className="cms2-section-desc">
                Retrieves relevant knowledge-base chunks and builds a structured draft queued for
                human review before publication.
              </p>
            </div>
            <Sparkles size={18} className="text-[var(--cms2-warning)]" />
          </div>
          <div className="cms2-card-body space-y-4">
            <form onSubmit={generateGroundedDraft} className="space-y-3">
              <div>
                <label className="cms2-field-label" htmlFor="rag-draft-topic">
                  Topic or headline prompt *
                </label>
                <input
                  id="rag-draft-topic"
                  type="text"
                  required
                  value={draftTopic}
                  onChange={(e) => setDraftTopic(e.target.value)}
                  placeholder="Topic or headline prompt (e.g. RBI Digital Rupee Pilot Expansion)"
                  className="cms2-input"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="cms2-field-label" htmlFor="rag-draft-category">
                    Desk
                  </label>
                  <select
                    id="rag-draft-category"
                    value={draftCategorySlug}
                    onChange={(e) => setDraftCategorySlug(e.target.value)}
                    className="cms2-select"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        Desk: {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="cms2-field-label" htmlFor="rag-draft-language">
                    Language
                  </label>
                  <select
                    id="rag-draft-language"
                    value={draftLang}
                    onChange={(e) => setDraftLang(e.target.value as SupportedLanguage)}
                    className="cms2-select"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name} ({l.code.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button type="submit" disabled={generatingDraft} className="cms2-btn cms2-btn-primary w-full">
                {generatingDraft ? "Generating Grounded Draft..." : "Create Draft in Article Studio"}
              </button>
            </form>

            {createdDraftInfo && (
              <div className="cms2-notice-success">
                <p className="font-bold">Draft queued for editorial review (status: draft)</p>
                <p className="mt-1 font-semibold">{createdDraftInfo.title}</p>
                <p className="cms2-citation-meta">slug: {createdDraftInfo.slug}</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* LIVE WEB RESEARCH (TAVILY AI) */}
      <section className="cms2-card">
        <div className="cms2-card-header">
          <div>
            <h3 className="cms2-section-title">Live Web Research &amp; Fact-Check</h3>
            <p className="cms2-section-desc">
              Search live news &amp; official sources in real time and optionally auto-index cited
              briefs into the RAG Knowledge Base.
            </p>
          </div>
          <Globe size={18} className="text-[var(--cms2-primary)]" />
        </div>
        <div className="cms2-card-body space-y-4">
          <form onSubmit={runTavilyResearch} className="grid gap-3 md:grid-cols-12 items-center">
            <div className="md:col-span-4">
              <label className="cms2-field-label" htmlFor="tavily-query">
                Research query *
              </label>
              <input
                id="tavily-query"
                type="text"
                required
                value={tavilyQuery}
                onChange={(e) => setTavilyQuery(e.target.value)}
                placeholder="e.g. RBI repo rate decision April 2026 official press release..."
                className="cms2-input"
              />
            </div>
            <div className="md:col-span-2">
              <label className="cms2-field-label" htmlFor="tavily-topic">
                Topic
              </label>
              <select
                id="tavily-topic"
                value={tavilyTopic}
                onChange={(e) => setTavilyTopic(e.target.value as "news" | "general")}
                className="cms2-select"
              >
                <option value="news">Breaking News</option>
                <option value="general">General Web</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-end">
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--cms2-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tavilyAutoIndex}
                  onChange={(e) => setTavilyAutoIndex(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Auto-index into RAG</span>
              </label>
            </div>
            <div className="md:col-span-3">
              <button type="submit" disabled={tavilyLoading} className="cms2-btn cms2-btn-primary w-full">
                {tavilyLoading ? "Researching..." : "Search Live Web"}
              </button>
            </div>
          </form>

          {tavilyResponse && (
            <div className="space-y-3 border-t border-[var(--cms2-border)] pt-4">
              {tavilyResponse.indexedDocumentId && (
                <div className="cms2-notice-success">
                  Auto-indexed into RAG Knowledge Base ({tavilyResponse.indexedDocumentId}).
                </div>
              )}
              {tavilyResponse.answer && (
                <div className="cms2-panel">
                  <p className="font-bold text-[var(--cms2-text)]">Tavily Executive Summary</p>
                  <p className="cms2-result-answer mt-1">{tavilyResponse.answer}</p>
                </div>
              )}
              {tavilyResponse.results.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                  {tavilyResponse.results.map((item, idx) => (
                    <div key={`${item.url}-${idx}`} className="cms2-citation">
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-start gap-1 font-bold text-[var(--cms2-primary)] hover:underline"
                        >
                          <span className="cms2-citation-title">{item.title}</span>
                          <ExternalLink size={11} className="mt-0.5 shrink-0" />
                        </a>
                        <span className="cms2-citation-meta shrink-0">{item.score}</span>
                      </div>
                      <p className="cms2-citation-snippet">{item.content}</p>
                      {item.publishedDate && (
                        <p className="cms2-citation-meta mt-1">{item.publishedDate}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* CHUNK INSPECTOR MODAL */}
      {inspectDoc && (
        <div className="cms2-modal-overlay" onClick={closeInspector}>
          <div
            className="cms2-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rag-chunk-title"
          >
            <div className="cms2-modal-header">
              <h3 className="cms2-modal-title" id="rag-chunk-title">
                <FileText size={16} className="mr-2 inline-block" />
                Chunks for {inspectDoc.title}
              </h3>
              <button
                type="button"
                onClick={closeInspector}
                className="cms2-modal-close"
                aria-label="Close chunk inspector"
              >
                <X size={16} />
              </button>
            </div>
            <div className="cms2-modal-body">
              {loadingChunks ? (
                <div className="cms2-loading-state">
                  <div className="cms2-loading-spinner" />
                  <p>Loading chunks...</p>
                </div>
              ) : chunks.length === 0 ? (
                <div className="cms2-empty-state">
                  <div className="cms2-empty-icon">
                    <FileText size={28} />
                  </div>
                  <p className="cms2-empty-title">No chunks available</p>
                  <p className="cms2-empty-desc">
                    This source has no indexed chunks yet. Try re-indexing it from the source table.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {chunks.map((c) => (
                    <div key={c.id} className="cms2-panel">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="cms2-chunk-index">
                          #{c.chunkIndex + 1} · ~{c.tokenEstimate} tokens
                        </span>
                        {c.embedding && c.embedding.length > 0 && (
                          <span className="cms2-badge origin-editorial">
                            {c.embedding.length}-dim vector
                          </span>
                        )}
                      </div>
                      <p className="cms2-chunk-content">{c.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="cms2-modal-footer">
              <span className="cms2-pagination-info">
                {chunks.length} chunk{chunks.length === 1 ? "" : "s"}
              </span>
              <button type="button" onClick={closeInspector} className="cms2-btn cms2-btn-outline cms2-btn-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AuditLogsAndCommentsModule({
  comments,
  token,
  showToast,
  reload,
}: {
  comments: ArticleComment[];
  token: string;
  showToast: (m: string) => void;
  reload: () => Promise<void>;
}) {
  const [filterText, setFilterText] = useState("");
  const [resourceFilter, setResourceFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(pageSize), page: String(page) });
      if (filterText.trim()) params.set("q", filterText.trim());
      if (resourceFilter.trim()) params.set("resourceType", resourceFilter.trim());
      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Audit logs request failed (${res.status})`);
      const body = await res.json();
      setLogs(body.logs ?? []);
      setTotal(body.total ?? 0);
    } catch (e: any) {
      showToast(e?.message || "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [token, page, pageSize, filterText, resourceFilter, showToast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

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
      await loadLogs();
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
      await loadLogs();
    }
  };

  const exportCsv = async () => {
    const params = new URLSearchParams({ limit: "500", format: "csv" });
    if (filterText.trim()) params.set("q", filterText.trim());
    if (resourceFilter.trim()) params.set("resourceType", resourceFilter.trim());
    const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      showToast("Audit log export failed.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Audit log export downloaded (up to 500 rows).");
  };

  const resourceTypes = ["all", ...Array.from(new Set(logs.map((l) => l.resourceType)))];
  if (resourceFilter && !resourceTypes.includes(resourceFilter)) resourceTypes.push(resourceFilter);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const goPage = (next: number) => setPage(Math.min(pageCount, Math.max(1, next)));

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
              Platform Security & Editorial Audit Logs ({total})
            </h2>
            <p className="text-xs text-[var(--admin-text-muted)]">
              Immutable ledger of admin actions, article publications, RAG indexing, and role updates. Filtered, paginated, and CSV-exportable.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search actor, action, summary..."
                className="w-[260px] rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs"
                aria-label="Search audit logs"
              />
            </div>
            <input
              type="text"
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              placeholder="Resource type"
              className="w-[150px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              aria-label="Filter by resource type"
            />
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              aria-label="Audit log page size"
            >
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
            </select>
            <button
              type="button"
              onClick={() => void loadLogs()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <RefreshCw size={13} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => void exportCsv()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#163C80] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download size={13} /> Export CSV
            </button>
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
              {logs.map((log) => (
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
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    {loading ? "Loading audit events…" : "No matching audit events recorded."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-slate-500">
            {loading ? "Loading…" : `Showing ${start}–${end} of ${total} events`} · Page {page} of {pageCount}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goPage(page - 1)}
              disabled={page <= 1 || loading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              <ChevronLeft size={13} /> Previous
            </button>
            <button
              type="button"
              onClick={() => goPage(page + 1)}
              disabled={page >= pageCount || loading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}