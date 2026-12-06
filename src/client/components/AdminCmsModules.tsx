import React, { useMemo, useRef, useState } from "react";
import {
  Bell,
  CheckCircle2,
  CloudUpload,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FolderOpen,
  Globe,
  History,
  Languages,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Wand2,
} from "lucide-react";
import {
  AdsOverview,
  AstroStatus,
  PublishingTrend,
  TrafficChart,
  type DashboardPayload,
} from "./AdminDashboardWidgets";
import { MediaPickerModal } from "./MediaLibraryAndPicker";
import type { SeparateAstroAnalytics, SeparateNewsAnalytics } from "./AdminCmsSeparatedDesks";
import {
  SUPPORTED_LANGUAGES,
  type AdSlot,
  type AdvertiserRecord,
  type Article,
  type ArticleComment,
  type ArticleFaq,
  type ArticleRevision,
  type ArticleTranslation,
  type AuditLogEntry,
  type AuthUser,
  type AuthorProfile,
  type Category,
  type ElectionRecord,
  type ExpertStatement,
  type GrievanceReport,
  type IngestedFeedItem,
  type LiveEvent,
  type MagazineIssue,
  type MediaAsset,
  type NewsSource,
  type NewsStory,
  type NewsletterCampaign,
  type Poll,
  type PosterDesign,
  type RagDocument,
  type SeoSettings,
  type Subcategory,
  type SubscriptionTier,
  type SupportedLanguage,
  type TimelineEntry,
  type TopicItem,
  type UserRole,
} from "../../shared/types";

export interface AstroConfigState {
  freeChartLimitDefault: number;
  ayanamsaMode: string;
  enableAiDeepReports: boolean;
  enabledVargasMax: number;
}

export interface AstroLogItem {
  id: string;
  userId: string;
  fullName: string;
  birthPlace: string;
  createdAt: string;
}

export interface AdminOverview {
  articles: Article[];
  totalArticlesCount?: number;
  categoryCounts?: Record<string, number>;
  subcategoryCounts?: Record<string, number>;
  categories: Category[];
  subcategories: Subcategory[];
  topics: TopicItem[];
  liveEvents: LiveEvent[];
  newsSources: NewsSource[];
  ingestedFeeds: IngestedFeedItem[];
  ads: AdSlot[];
  advertisers: AdvertiserRecord[];
  polls: Poll[];
  posters: PosterDesign[];
  stories: NewsStory[];
  magazines: MagazineIssue[];
  grievances: GrievanceReport[];
  newsletterEmails: string[];
  newsletterCampaigns?: NewsletterCampaign[];
  seoSettings?: SeoSettings;
  astroConfig?: AstroConfigState;
  astroLogs?: AstroLogItem[];
  users: AuthUser[];
  newsletterCount: number;
  mediaAssets?: MediaAsset[];
  authors?: AuthorProfile[];
  articleComments?: ArticleComment[];
  auditLogs?: AuditLogEntry[];
  ragDocuments?: RagDocument[];
  separateAnalytics?: {
    news: SeparateNewsAnalytics;
    astro: SeparateAstroAnalytics;
  };
  subscriptions: Array<{
    id: string;
    userId: string;
    planCode: SubscriptionTier;
    amountInr: number;
    startsAt: string;
    expiresAt: string;
  }>;
}

interface ModuleCtxProps {
  overview: AdminOverview;
  token: string;
  showToast: (msg: string) => void;
  reload: () => Promise<void>;
}

// ============================================================================
// 1. COMPLETE ARTICLE CREATION STUDIO (CORE, VISUALS, INTELLIGENCE, HINDI, SEO)
// ============================================================================
type StudioTab = "core" | "media" | "intelligence" | "placement_seo";

export function PostsManagerModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>("core");
  const [editingId, setEditingId] = useState<string | null>(null);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);

  // 1. Core & Body
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [categoryId, setCategoryId] = useState(overview.categories[0]?.id || "");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [authorName, setAuthorName] = useState("NationPath Newsroom");
  const [language, setLanguage] = useState<SupportedLanguage>("en");
  const [publishedAt, setPublishedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [scheduledAt, setScheduledAt] = useState("");
  const [status, setStatus] = useState<"approved" | "pending" | "draft" | "archived">("approved");
  const [tagsText, setTagsText] = useState("");
  const [content, setContent] = useState("");

  // 2. Visuals & Media
  const [image, setImage] = useState("/src/assets/images/hero_parliament_india_1796214376155.jpg");
  const [primaryImageAlt, setPrimaryImageAlt] = useState("");
  const [imageCredit, setImageCredit] = useState("NationPath Photo Desk");
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [newGalleryUrl, setNewGalleryUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [storyImage, setStoryImage] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [pickerTarget, setPickerTarget] = useState<"primary" | "gallery" | "inline" | "story" | "banner" | null>(null);

  // 3. Editorial Intelligence & 6-Language Translations
  const [shortBrief, setShortBrief] = useState("");
  const [background, setBackground] = useState("");
  const [whyItMatters, setWhyItMatters] = useState("");
  const [whatsNext, setWhatsNext] = useState("");
  const [highlights, setHighlights] = useState<string[]>([]);
  const [takeaways, setTakeaways] = useState<string[]>([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [expertOpinion, setExpertOpinion] = useState<ExpertStatement[]>([]);
  const [factStatus, setFactStatus] = useState("Verified");
  const [factVerdict, setFactVerdict] = useState("Multi-Source Corroborated");
  const [factNote, setFactNote] = useState("");
  const [faqItems, setFaqItems] = useState<ArticleFaq[]>([]);
  const [sourceAttribution, setSourceAttribution] = useState("NationPath Bureau Dispatch");
  const [verifiedBy, setVerifiedBy] = useState("Senior Editorial Desk");
  const [activeTransLang, setActiveTransLang] = useState<SupportedLanguage>("hi");
  const [translations, setTranslations] = useState<Partial<Record<SupportedLanguage, ArticleTranslation>>>({});
  const [revisions, setRevisions] = useState<ArticleRevision[]>([]);
  const [translatingBusy, setTranslatingBusy] = useState(false);
  const [dupBusy, setDupBusy] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<
    Array<{ id: string; title: string; slug: string; similarity: number; reason: string }>
  >([]);

  // 4. Placement & SEO
  const [breaking, setBreaking] = useState(false);
  const [flash, setFlash] = useState(false);
  const [featured, setFeatured] = useState(true);
  const [isEditorial, setIsEditorial] = useState(false);
  const [isAstrology, setIsAstrology] = useState(false);
  const [isEditorsPick, setIsEditorsPick] = useState(false);
  const [homepagePriority, setHomepagePriority] = useState(80);
  const [breakingPriority, setBreakingPriority] = useState(0);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoKeywordsText, setSeoKeywordsText] = useState("");
  const [canonicalUrl, setCanonicalUrl] = useState("");
  const [noIndex, setNoIndex] = useState(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "approved" | "pending" | "draft" | "archived">("all");
  const [query, setQuery] = useState("");

  const availableSubs = useMemo(
    () => overview.subcategories.filter((s) => s.categoryId === categoryId),
    [overview.subcategories, categoryId]
  );

  const resetForm = () => {
    setEditingId(null);
    setStudioTab("core");
    setTitle("");
    setSlug("");
    setExcerpt("");
    setSubcategoryId("");
    setAuthorName("NationPath Newsroom");
    setLanguage("en");
    setPublishedAt(new Date().toISOString().slice(0, 16));
    setScheduledAt("");
    setStatus("approved");
    setTagsText("");
    setContent("");
    setImage("/src/assets/images/hero_parliament_india_1796214376155.jpg");
    setPrimaryImageAlt("");
    setImageCredit("NationPath Photo Desk");
    setGalleryImages([]);
    setVideoUrl("");
    setStoryImage("");
    setBannerImage("");
    setShortBrief("");
    setBackground("");
    setWhyItMatters("");
    setWhatsNext("");
    setHighlights([]);
    setTakeaways([]);
    setTimeline([]);
    setExpertOpinion([]);
    setFactStatus("Verified");
    setFactVerdict("Multi-Source Corroborated");
    setFactNote("");
    setFaqItems([]);
    setSourceAttribution("NationPath Bureau Dispatch");
    setVerifiedBy("Senior Editorial Desk");
    setTranslations({});
    setRevisions([]);
    setDuplicateMatches([]);
    setSeoTitle("");
    setSeoDescription("");
    setSeoKeywordsText("");
    setCanonicalUrl("");
    setNoIndex(false);
    setBreaking(false);
    setFlash(false);
    setFeatured(true);
    setIsEditorial(false);
    setIsAstrology(false);
    setIsEditorsPick(false);
    setHomepagePriority(80);
    setBreakingPriority(0);
  };

  const loadForEdit = (art: Article) => {
    setEditingId(art.id);
    setTitle(art.title);
    setSlug(art.slug);
    setExcerpt(art.excerpt);
    setCategoryId(art.categoryId);
    setSubcategoryId(art.subcategoryId || "");
    setAuthorName(art.authorName || "NationPath Newsroom");
    setLanguage(art.language || "en");
    setPublishedAt(art.publishedAt ? art.publishedAt.slice(0, 16) : new Date().toISOString().slice(0, 16));
    setScheduledAt(art.scheduledAt ? art.scheduledAt.slice(0, 16) : "");
    setStatus((art.status === "rejected" ? "draft" : art.status) || "approved");
    setTagsText((art.tags || []).join(", "));
    setContent(art.content);
    setImage(art.primaryImage || "");
    setPrimaryImageAlt(art.primaryImageAlt || "");
    setImageCredit(art.imageCredit || "");
    setGalleryImages(art.images || []);
    setVideoUrl(art.videoUrl || "");
    setStoryImage(art.storyImage || "");
    setBannerImage(art.bannerImage || "");
    setShortBrief(art.shortBrief || "");
    setBackground(art.background || "");
    setWhyItMatters(art.whyItMatters || "");
    setWhatsNext(art.whatsNext || "");
    setHighlights(art.keyHighlights || []);
    setTakeaways(art.keyTakeaways || []);
    setTimeline(art.timeline || []);
    setExpertOpinion(art.expertOpinion || []);
    const fcFirst = Array.isArray(art.factCheck)
      ? art.factCheck[0]
      : art.factCheck && typeof art.factCheck === "object"
      ? art.factCheck
      : null;
    setFactStatus(fcFirst?.status || "Verified");
    setFactVerdict(
      fcFirst?.verdict || fcFirst?.claim || (typeof art.factCheck === "string" ? art.factCheck : "")
    );
    setFactNote(fcFirst?.note || fcFirst?.explanation || "");
    setFaqItems(art.faqItems || []);
    const sdObj = art.sourceDesk && typeof art.sourceDesk === "object" ? art.sourceDesk : null;
    setSourceAttribution(
      sdObj?.attribution || (typeof art.sourceDesk === "string" ? art.sourceDesk : "")
    );
    setVerifiedBy(sdObj?.verifiedBy || "");
    setTranslations(art.translations || {});
    setRevisions(art.revisions || []);
    setDuplicateMatches([]);
    setSeoTitle(art.seoTitle || "");
    setSeoDescription(art.seoDescription || "");
    setSeoKeywordsText((art.seoKeywords || []).join(", "));
    setCanonicalUrl(art.canonicalUrl || "");
    setNoIndex(Boolean(art.noIndex));
    setBreaking(art.breaking);
    setFlash(art.flash);
    setFeatured(art.featured);
    setIsEditorial(art.isEditorial);
    setIsAstrology(art.isAstrology);
    setIsEditorsPick(art.isEditorsPick);
    setHomepagePriority(art.homepagePriority || 50);
    setBreakingPriority(art.breakingPriority || 0);
  };

  const wrapSelection = (before: string, after: string) => {
    const el = contentRef.current;
    if (!el) {
      setContent((prev) => `${prev}\n${before}text${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || "text";
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
  };

  const handleAiEnhance = async () => {
    if (!title.trim() || !content.trim()) {
      showToast("Enter a headline and draft body first.");
      return;
    }
    setAiBusy(true);
    try {
      const res = await fetch("/api/admin/articles/ai-enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title, content }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "AI enhancement unavailable.");
        return;
      }
      if (json.excerpt) setExcerpt(json.excerpt);
      if (json.shortBrief) setShortBrief(json.shortBrief);
      if (json.whyItMatters) setWhyItMatters(json.whyItMatters);
      if (Array.isArray(json.keyHighlights)) setHighlights(json.keyHighlights);
      if (Array.isArray(json.keyTakeaways)) setTakeaways(json.keyTakeaways);
      if (!seoTitle) setSeoTitle(title.slice(0, 62));
      if (!seoDescription && json.excerpt) setSeoDescription(String(json.excerpt).slice(0, 158));
      showToast("Editorial intelligence & SEO metadata synthesized.");
    } finally {
      setAiBusy(false);
    }
  };

  const handleCheckDuplicates = async () => {
    if (!title.trim()) {
      showToast("Enter a headline to check against existing coverage.");
      return;
    }
    setDupBusy(true);
    try {
      const res = await fetch("/api/admin/articles/check-duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: title.trim(), excerpt: excerpt.trim() }),
      });
      const json = await res.json();
      if (res.ok) {
        const matches = (json.matches || []).filter(
          (m: { id: string }) => m.id !== editingId
        );
        setDuplicateMatches(matches);
        showToast(
          matches.length > 0
            ? `Found ${matches.length} potentially overlapping headline(s).`
            : "No overlapping headlines detected."
        );
      }
    } finally {
      setDupBusy(false);
    }
  };

  const handleTranslateLanguage = async (targetLang: SupportedLanguage) => {
    if (!title.trim() || !content.trim()) {
      showToast("Write the primary article headline and body first.");
      return;
    }
    setTranslatingBusy(true);
    try {
      const res = await fetch("/api/admin/articles/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title,
          excerpt: excerpt || title,
          content,
          shortBrief,
          whyItMatters,
          sourceLanguage: language,
          targetLanguage: targetLang,
        }),
      });
      const json = await res.json();
      if (res.ok && json.translation) {
        setTranslations((prev) => ({ ...prev, [targetLang]: json.translation }));
        showToast(`Translated draft prepared in ${targetLang.toUpperCase()} (${json.modelUsed}).`);
      } else {
        showToast(json.error || "Translation failed.");
      }
    } finally {
      setTranslatingBusy(false);
    }
  };

  const handleRestoreRevision = async (revisionId: string) => {
    if (!editingId) return;
    const res = await fetch(`/api/admin/articles/${editingId}/restore-revision`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ revisionId }),
    });
    const json = await res.json();
    if (res.ok && json.article) {
      loadForEdit(json.article);
      showToast("Revision restored and archived.");
      await reload();
    } else {
      showToast(json.error || "Failed to restore revision.");
    }
  };

  const handleUploadFor = (target: "primary" | "gallery" | "story" | "banner", file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dataUrl: reader.result, folder: "news", title: title || file.name }),
      });
      const json = await res.json();
      if (res.ok && json.url) {
        if (target === "primary") setImage(json.url);
        if (target === "gallery") setGalleryImages((prev) => [...prev, json.url]);
        if (target === "story") setStoryImage(json.url);
        if (target === "banner") setBannerImage(json.url);
        showToast(`Uploaded to Media Library (${json.storage}).`);
      } else {
        showToast(json.error || "Upload failed.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const keywords = seoKeywordsText.split(",").map((s) => s.trim()).filter(Boolean);
    const tags = tagsText.split(",").map((s) => s.trim()).filter(Boolean);
    const formattedContent = content.trim().startsWith("<")
      ? content
      : `<p>${content.split("\n\n").join("</p><p>")}</p>`;

    const cleanTranslations: Partial<Record<SupportedLanguage, ArticleTranslation>> = {};
    for (const [k, v] of Object.entries(translations)) {
      if (v && v.title?.trim()) {
        cleanTranslations[k as SupportedLanguage] = {
          title: v.title.trim(),
          excerpt: v.excerpt?.trim() || v.title.trim(),
          content: v.content?.trim() || formattedContent,
          shortBrief: v.shortBrief?.trim() || undefined,
          whyItMatters: v.whyItMatters?.trim() || undefined,
          isMachineTranslated: Boolean(v.isMachineTranslated),
          verifiedEditorial: Boolean(v.verifiedEditorial),
          updatedAt: v.updatedAt || new Date().toISOString(),
        };
      }
    }

    const bodyPayload = {
      title,
      slug: slug.trim() || undefined,
      excerpt: excerpt || content.replace(/<[^>]+>/g, " ").slice(0, 140),
      content: formattedContent,
      language,
      categoryId: categoryId || overview.categories[0]?.id,
      subcategoryId: subcategoryId || undefined,
      authorName: authorName.trim() || undefined,
      publishedAt: publishedAt ? new Date(publishedAt).toISOString() : undefined,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      status,
      tags: tags.length > 0 ? tags : undefined,
      primaryImage: image || undefined,
      primaryImageAlt: primaryImageAlt.trim() || undefined,
      imageCredit: imageCredit.trim() || undefined,
      images: galleryImages.length > 0 ? galleryImages : undefined,
      videoUrl: videoUrl.trim() || undefined,
      storyImage: storyImage.trim() || undefined,
      bannerImage: bannerImage.trim() || undefined,
      shortBrief: shortBrief.trim() || undefined,
      background: background.trim() || undefined,
      whyItMatters: whyItMatters.trim() || undefined,
      whatsNext: whatsNext.trim() || undefined,
      keyHighlights: highlights.filter((h) => h.trim()),
      keyTakeaways: takeaways.filter((t) => t.trim()),
      timeline: timeline.filter((t) => t.title.trim()),
      expertOpinion: expertOpinion.filter((eo) => eo.name.trim() && eo.quote.trim()),
      factCheck: factVerdict.trim() ? { status: factStatus, verdict: factVerdict, note: factNote } : undefined,
      faqItems: faqItems.filter((f) => f.question.trim() && f.answer.trim()),
      sourceDesk: sourceAttribution.trim() ? { attribution: sourceAttribution, verifiedBy: verifiedBy || "Editorial Desk" } : undefined,
      translations: Object.keys(cleanTranslations).length > 0 ? cleanTranslations : undefined,
      breaking,
      flash,
      featured,
      isEditorial,
      isAstrology,
      isEditorsPick,
      homepagePriority: Number(homepagePriority),
      breakingPriority: Number(breakingPriority),
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      seoKeywords: keywords.length > 0 ? keywords : undefined,
      canonicalUrl: canonicalUrl.trim() || undefined,
      noIndex,
    };

    const res = await fetch(editingId ? `/api/admin/articles/${editingId}` : "/api/admin/articles", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(bodyPayload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Failed to save article.");
      return;
    }

    showToast(editingId ? "Full article changes saved live." : "Article published from Studio.");
    resetForm();
    await reload();
  };

  const patchArticle = async (
    id: string,
    patch: Partial<Pick<Article, "status" | "breaking" | "flash" | "featured" | "isEditorial" | "isEditorsPick" | "isDeleted">>
  ) => {
    const res = await fetch(`/api/admin/articles/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Article updated.");
      await reload();
    }
  };

  const filteredArticles = useMemo(() => {
    return overview.articles.filter((a) => {
      if (a.isDeleted) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          a.title.toLowerCase().includes(q) ||
          (a.category?.name || "").toLowerCase().includes(q) ||
          (a.subcategory?.name || "").toLowerCase().includes(q) ||
          (a.authorName || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [overview.articles, statusFilter, query]);

  const activeCatSlug = overview.categories.find((c) => c.id === categoryId)?.slug || "india";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleSubmit} className="xl:col-span-7 admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">
              {editingId ? "Edit Complete Article Dispatch" : "Complete Article Creation Studio"}
            </h2>
            <p className="text-xs text-slate-500">
              Full editorial composition, media gallery, intelligence cards, Hindi translation & SEO.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                New Draft
              </button>
            )}
            <button
              type="button"
              disabled={aiBusy}
              onClick={handleAiEnhance}
              className="px-3 py-2 rounded-lg bg-[#EA661B] text-white text-xs font-semibold inline-flex items-center gap-1.5 min-h-[38px]"
            >
              <Wand2 size={14} />
              <span>{aiBusy ? "Synthesizing..." : "AI Enhance (Gemini)"}</span>
            </button>
          </div>
        </div>

        {/* 4 STUDIO TABS */}
        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 text-xs font-semibold">
          {(
            [
              { id: "core", label: "1. Core & Body" },
              { id: "media", label: "2. Visuals & Media" },
              { id: "intelligence", label: "3. Intelligence & 6-Lang" },
              { id: "placement_seo", label: "4. Placement & SEO" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStudioTab(t.id)}
              className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg transition ${
                studioTab === t.id ? "bg-white text-[var(--admin-primary)] shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: CORE & BODY */}
        {studioTab === "core" && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter authoritative headline *"
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium"
              />
              <button
                type="button"
                disabled={dupBusy}
                onClick={handleCheckDuplicates}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#163C80] hover:border-[#163C80] whitespace-nowrap shrink-0"
              >
                {dupBusy ? "Checking..." : "Check Duplicates"}
              </button>
            </div>
            {duplicateMatches.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                <p className="font-bold text-amber-800">Potential Overlapping Coverage:</p>
                {duplicateMatches.map((m) => (
                  <p key={m.id} className="text-amber-900">
                    · <strong>{m.title}</strong> ({m.similarity}% · {m.reason})
                  </p>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="Custom URL slug (auto-generated if blank)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags (comma separated, e.g. Parliament, Policy)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                aria-label="Primary Language"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-slate-50 font-semibold"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    Lang: {l.name}
                  </option>
                ))}
              </select>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId("");
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-slate-50"
              >
                {overview.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.status})
                  </option>
                ))}
              </select>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-slate-50"
              >
                <option value="">— Subcategory —</option>
                {availableSubs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Byline / Reporter"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-slate-50 font-semibold"
              >
                <option value="approved">Publish Live (Approved)</option>
                <option value="pending">Pending Review</option>
                <option value="draft">Save as Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Two-line newsroom deck / excerpt *"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <label className="text-[10px] font-semibold text-slate-500 flex flex-col gap-0.5">
                <span>Publish Timestamp</span>
                <input
                  type="datetime-local"
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono text-slate-800"
                />
              </label>
              <label className="text-[10px] font-semibold text-slate-500 flex flex-col gap-0.5">
                <span>Scheduled Release (Optional)</span>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono text-slate-800"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold">
                <button type="button" onClick={() => wrapSelection("<strong>", "</strong>")} className="px-2 py-1 rounded bg-white border border-slate-200">
                  Bold
                </button>
                <button type="button" onClick={() => wrapSelection("<em>", "</em>")} className="px-2 py-1 rounded bg-white border border-slate-200">
                  Italic
                </button>
                <button type="button" onClick={() => wrapSelection("<h2>", "</h2>")} className="px-2 py-1 rounded bg-white border border-slate-200">
                  H2
                </button>
                <button type="button" onClick={() => wrapSelection("<h3>", "</h3>")} className="px-2 py-1 rounded bg-white border border-slate-200">
                  H3
                </button>
                <button type="button" onClick={() => wrapSelection("<blockquote>", "</blockquote>")} className="px-2 py-1 rounded bg-white border border-slate-200">
                  Quote
                </button>
                <button type="button" onClick={() => wrapSelection("<ul>\n  <li>", "</li>\n</ul>")} className="px-2 py-1 rounded bg-white border border-slate-200">
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTarget("inline")}
                  className="px-2.5 py-1 rounded bg-[var(--admin-primary)] text-white ml-auto inline-flex items-center gap-1"
                >
                  <FolderOpen size={12} /> Insert Media Image
                </button>
              </div>
              <textarea
                ref={contentRef}
                rows={9}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write or paste full formatted HTML/text dispatch *"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-sans"
              />
            </div>
          </div>
        )}

        {/* TAB 2: VISUALS & MEDIA */}
        {studioTab === "media" && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                Primary Lead Image & Attribution
              </p>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="Lead image URL"
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget("primary")}
                  className="px-3 py-2 rounded-lg border border-[var(--admin-primary)] text-[var(--admin-primary)] bg-white font-semibold inline-flex items-center gap-1"
                >
                  <FolderOpen size={13} /> Media Library
                </button>
                <label className="px-3 py-2 rounded-lg bg-[#EA661B] text-white font-semibold cursor-pointer inline-flex items-center gap-1">
                  <Upload size={13} /> Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleUploadFor("primary", e.target.files?.[0])}
                  />
                </label>
              </div>
              {image && (
                <img src={image} alt={primaryImageAlt || title} className="h-36 w-full object-cover rounded-lg border border-slate-200" />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={primaryImageAlt}
                  onChange={(e) => setPrimaryImageAlt(e.target.value)}
                  placeholder="Image Alt Text (SEO & Accessibility)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                />
                <input
                  type="text"
                  value={imageCredit}
                  onChange={(e) => setImageCredit(e.target.value)}
                  placeholder="Photo Credit (e.g. PTI / Bureau Photo)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                Photo Gallery ({galleryImages.length})
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newGalleryUrl}
                  onChange={(e) => setNewGalleryUrl(e.target.value)}
                  placeholder="Add gallery image URL..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newGalleryUrl.trim()) {
                      setGalleryImages((prev) => [...prev, newGalleryUrl.trim()]);
                      setNewGalleryUrl("");
                    }
                  }}
                  className="px-3 py-2 rounded-lg bg-[var(--admin-primary)] text-white font-semibold"
                >
                  Add URL
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTarget("gallery")}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white font-semibold inline-flex items-center gap-1"
                >
                  <FolderOpen size={13} /> Pick Media
                </button>
              </div>
              {galleryImages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {galleryImages.map((g, i) => (
                    <div key={`${g}-${i}`} className="relative w-24 h-16 rounded border border-slate-200 overflow-hidden bg-white">
                      <img src={g} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setGalleryImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded px-1 text-[10px]"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-semibold text-slate-600 block mb-1">Video Embed URL</label>
                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="YouTube / MP4 embed URL"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 block mb-1">9:16 Story Cover</label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={storyImage}
                    onChange={(e) => setStoryImage(e.target.value)}
                    placeholder="Story image URL"
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerTarget("story")}
                    className="px-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <FolderOpen size={13} />
                  </button>
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600 block mb-1">Wide Social Banner</label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={bannerImage}
                    onChange={(e) => setBannerImage(e.target.value)}
                    placeholder="Banner URL"
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerTarget("banner")}
                    className="px-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <FolderOpen size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: EDITORIAL INTELLIGENCE, TIMELINE, FACT CHECK, FAQ & HINDI */}
        {studioTab === "intelligence" && (
          <div className="space-y-4 text-xs max-h-[540px] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <textarea
                rows={2}
                value={shortBrief}
                onChange={(e) => setShortBrief(e.target.value)}
                placeholder="Short Brief (60-second summary)"
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <textarea
                rows={2}
                value={whyItMatters}
                onChange={(e) => setWhyItMatters(e.target.value)}
                placeholder="Why It Matters (policy/citizen impact)"
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <textarea
                rows={2}
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                placeholder="Historical Background / Context"
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <textarea
                rows={2}
                value={whatsNext}
                onChange={(e) => setWhatsNext(e.target.value)}
                placeholder="What Happens Next"
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Key Highlights ({highlights.length})</span>
                  <button
                    type="button"
                    onClick={() => setHighlights((p) => [...p, ""])}
                    className="text-[var(--admin-primary)] font-semibold"
                  >
                    + Add Bullet
                  </button>
                </div>
                {highlights.map((h, i) => (
                  <div key={i} className="flex gap-1">
                    <input
                      type="text"
                      value={h}
                      onChange={(e) =>
                        setHighlights((p) => p.map((v, idx) => (idx === i ? e.target.value : v)))
                      }
                      placeholder="Highlight point..."
                      className="flex-1 rounded border border-slate-200 bg-white px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => setHighlights((p) => p.filter((_, idx) => idx !== i))}
                      className="px-2 text-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Key Takeaways ({takeaways.length})</span>
                  <button
                    type="button"
                    onClick={() => setTakeaways((p) => [...p, ""])}
                    className="text-[var(--admin-primary)] font-semibold"
                  >
                    + Add Takeaway
                  </button>
                </div>
                {takeaways.map((t, i) => (
                  <div key={i} className="flex gap-1">
                    <input
                      type="text"
                      value={t}
                      onChange={(e) =>
                        setTakeaways((p) => p.map((v, idx) => (idx === i ? e.target.value : v)))
                      }
                      placeholder="Reader takeaway..."
                      className="flex-1 rounded border border-slate-200 bg-white px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => setTakeaways((p) => p.filter((_, idx) => idx !== i))}
                      className="px-2 text-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Timeline Builder */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between items-center">
                <span className="font-bold">Story Evolution Timeline ({timeline.length})</span>
                <button
                  type="button"
                  onClick={() => setTimeline((p) => [...p, { date: "", title: "", detail: "" }])}
                  className="text-[var(--admin-primary)] font-semibold"
                >
                  + Add Milestone
                </button>
              </div>
              {timeline.map((step, i) => (
                <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    value={step.date}
                    onChange={(e) =>
                      setTimeline((p) => p.map((v, idx) => (idx === i ? { ...v, date: e.target.value } : v)))
                    }
                    placeholder="Date"
                    className="col-span-3 rounded border border-slate-200 bg-white px-2 py-1"
                  />
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) =>
                      setTimeline((p) => p.map((v, idx) => (idx === i ? { ...v, title: e.target.value } : v)))
                    }
                    placeholder="Event title"
                    className="col-span-4 rounded border border-slate-200 bg-white px-2 py-1"
                  />
                  <input
                    type="text"
                    value={step.detail}
                    onChange={(e) =>
                      setTimeline((p) => p.map((v, idx) => (idx === i ? { ...v, detail: e.target.value } : v)))
                    }
                    placeholder="Detail"
                    className="col-span-4 rounded border border-slate-200 bg-white px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => setTimeline((p) => p.filter((_, idx) => idx !== i))}
                    className="col-span-1 text-red-600 font-bold"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            {/* Expert Opinion & FAQ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Expert Statements ({expertOpinion.length})</span>
                  <button
                    type="button"
                    onClick={() => setExpertOpinion((p) => [...p, { name: "", role: "", quote: "" }])}
                    className="text-[var(--admin-primary)] font-semibold"
                  >
                    + Add Quote
                  </button>
                </div>
                {expertOpinion.map((eo, i) => (
                  <div key={i} className="space-y-1 p-2 rounded bg-white border border-slate-200">
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={eo.name}
                        onChange={(e) =>
                          setExpertOpinion((p) => p.map((v, idx) => (idx === i ? { ...v, name: e.target.value } : v)))
                        }
                        placeholder="Expert Name"
                        className="flex-1 rounded border border-slate-200 px-2 py-1"
                      />
                      <input
                        type="text"
                        value={eo.role}
                        onChange={(e) =>
                          setExpertOpinion((p) => p.map((v, idx) => (idx === i ? { ...v, role: e.target.value } : v)))
                        }
                        placeholder="Designation"
                        className="flex-1 rounded border border-slate-200 px-2 py-1"
                      />
                    </div>
                    <input
                      type="text"
                      value={eo.quote}
                      onChange={(e) =>
                        setExpertOpinion((p) => p.map((v, idx) => (idx === i ? { ...v, quote: e.target.value } : v)))
                      }
                      placeholder="Quoted statement..."
                      className="w-full rounded border border-slate-200 px-2 py-1"
                    />
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Reader FAQs ({faqItems.length})</span>
                  <button
                    type="button"
                    onClick={() => setFaqItems((p) => [...p, { question: "", answer: "" }])}
                    className="text-[var(--admin-primary)] font-semibold"
                  >
                    + Add FAQ
                  </button>
                </div>
                {faqItems.map((fq, i) => (
                  <div key={i} className="space-y-1 p-2 rounded bg-white border border-slate-200">
                    <input
                      type="text"
                      value={fq.question}
                      onChange={(e) =>
                        setFaqItems((p) => p.map((v, idx) => (idx === i ? { ...v, question: e.target.value } : v)))
                      }
                      placeholder="Question?"
                      className="w-full rounded border border-slate-200 px-2 py-1"
                    />
                    <input
                      type="text"
                      value={fq.answer}
                      onChange={(e) =>
                        setFaqItems((p) => p.map((v, idx) => (idx === i ? { ...v, answer: e.target.value } : v)))
                      }
                      placeholder="Verified answer"
                      className="w-full rounded border border-slate-200 px-2 py-1"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Fact Check & Source Verification */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <input
                type="text"
                value={factVerdict}
                onChange={(e) => setFactVerdict(e.target.value)}
                placeholder="Fact-Check Verdict"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                value={sourceAttribution}
                onChange={(e) => setSourceAttribution(e.target.value)}
                placeholder="Source Attribution"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                value={verifiedBy}
                onChange={(e) => setVerifiedBy(e.target.value)}
                placeholder="Verified By Desk"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </div>

            {/* 6-Language Translation Studio */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Languages size={14} className="text-[#163C80]" />
                  6-Language Edition Studio (AI Translate + Editorial Sign-off)
                </p>
                <button
                  type="button"
                  disabled={translatingBusy}
                  onClick={() => handleTranslateLanguage(activeTransLang)}
                  className="px-3 py-1.5 rounded-lg bg-[#163C80] text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Wand2 size={12} />
                  {translatingBusy ? "Translating..." : `AI Translate → ${activeTransLang.toUpperCase()}`}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_LANGUAGES.map((item) => {
                  const has = Boolean(translations[item.code]?.title?.trim());
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setActiveTransLang(item.code)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                        activeTransLang === item.code
                          ? "bg-[#163C80] text-white border-[#163C80]"
                          : has
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      {item.nativeLabel} ({item.code.toUpperCase()})
                    </button>
                  );
                })}
              </div>

              {(() => {
                const cur: ArticleTranslation = translations[activeTransLang] || {
                  title: "",
                  excerpt: "",
                  content: "",
                  shortBrief: "",
                  whyItMatters: "",
                  isMachineTranslated: false,
                  verifiedEditorial: false,
                };
                const patchCur = (patch: Partial<ArticleTranslation>) =>
                  setTranslations((prev) => ({
                    ...prev,
                    [activeTransLang]: { ...cur, ...patch },
                  }));
                return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500">
                        {cur.isMachineTranslated && !cur.verifiedEditorial
                          ? "Status: AI Draft (pending human verification)"
                          : cur.verifiedEditorial
                          ? "Status: Verified Editorial Translation"
                          : "Manual / Empty"}
                      </span>
                      <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                        <input
                          type="checkbox"
                          checked={Boolean(cur.verifiedEditorial)}
                          onChange={(e) => patchCur({ verifiedEditorial: e.target.checked })}
                        />
                        Mark Editorial Verified
                      </label>
                    </div>
                    <input
                      type="text"
                      value={cur.title}
                      onChange={(e) => patchCur({ title: e.target.value })}
                      placeholder={`${activeTransLang.toUpperCase()} Headline`}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={cur.excerpt}
                      onChange={(e) => patchCur({ excerpt: e.target.value })}
                      placeholder={`${activeTransLang.toUpperCase()} Excerpt`}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                    <textarea
                      rows={3}
                      value={cur.content}
                      onChange={(e) => patchCur({ content: e.target.value })}
                      placeholder={`${activeTransLang.toUpperCase()} Article Body`}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                    />
                  </div>
                );
              })()}
            </div>

            {/* Revision History & Rollback */}
            {editingId && revisions.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-bold text-slate-800 flex items-center gap-1.5">
                  <History size={14} className="text-[#163C80]" />
                  Revision History ({revisions.length})
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-2 rounded bg-white border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">
                          v{rev.version} · {rev.title}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {rev.editedBy} · {rev.status} · {new Date(rev.createdAt).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreRevision(rev.id)}
                        className="px-2.5 py-1 rounded border border-[#163C80] text-[#163C80] text-[11px] font-semibold shrink-0"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PLACEMENT & SEARCH SEO */}
        {studioTab === "placement_seo" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={breaking} onChange={(e) => setBreaking(e.target.checked)} />
                Breaking Ticker
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={flash} onChange={(e) => setFlash(e.target.checked)} />
                Flash Alert
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
                Featured Hero
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={isEditorial} onChange={(e) => setIsEditorial(e.target.checked)} />
                Editorial Desk
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={isAstrology} onChange={(e) => setIsAstrology(e.target.checked)} />
                Astrology Feed
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={isEditorsPick} onChange={(e) => setIsEditorsPick(e.target.checked)} />
                Editor&apos;s Pick
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-600 block">Homepage Priority (0–100)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={homepagePriority}
                  onChange={(e) => setHomepagePriority(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-600 block">Breaking Priority (0–100)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={breakingPriority}
                  onChange={(e) => setBreakingPriority(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--admin-primary)]">
                  Article Search & Social SEO
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {(seoTitle || title).length}/62 chars
                </span>
              </div>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="Custom SEO Title (defaults to headline)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder="Meta description (140–160 chars recommended)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={seoKeywordsText}
                  onChange={(e) => setSeoKeywordsText(e.target.value)}
                  placeholder="SEO Keywords (comma separated)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder="Optional Canonical URL"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium">
                <input type="checkbox" checked={noIndex} onChange={(e) => setNoIndex(e.target.checked)} />
                NoIndex (hide from search engines)
              </label>

              <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-0.5">
                <p className="text-[11px] text-emerald-700 font-mono truncate">
                  https://nationpathindia.com/news/{activeCatSlug}/
                  {(slug || title || "headline-slug").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 36)}
                </p>
                <p className="text-sm font-semibold text-[#1a0dab] truncate">
                  {(seoTitle || title || "Article Headline Preview").slice(0, 62)} | NationPath
                </p>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {seoDescription || excerpt || "Search snippet preview updates automatically as you draft."}
                </p>
              </div>
            </div>
          </div>
        )}

        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-[var(--admin-primary)] text-white text-sm font-semibold min-h-[44px]"
        >
          {editingId ? "Save Complete Article Updates" : "Publish Complete Article"}
        </button>
      </form>

      <section className="xl:col-span-5 admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Article Queue ({filteredArticles.length})</h2>
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
            {(["all", "approved", "pending", "draft", "archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2 py-1 rounded text-[11px] font-semibold capitalize ${
                  statusFilter === st ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by headline, reporter, category..."
            className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs"
          />
        </div>

        <div className="space-y-3 max-h-[720px] overflow-y-auto pr-1">
          {filteredArticles.map((art) => (
            <div key={art.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-[var(--admin-primary)]">
                  {art.category?.name}
                  {art.subcategory ? ` / ${art.subcategory.name}` : ""} · {art.status.toUpperCase()}
                </span>
                <span className="font-mono tabular-nums">{art.views.toLocaleString("en-IN")} views</span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{art.title}</p>
              <p className="text-[11px] text-slate-500">By {art.authorName || "Newsroom Bureau"}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => loadForEdit(art)}
                  className="px-2.5 py-1 rounded border border-[var(--admin-primary)] text-[var(--admin-primary)] bg-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 size={11} /> Edit Full Story
                </button>
                <button
                  type="button"
                  onClick={() => patchArticle(art.id, { breaking: !art.breaking })}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold"
                >
                  {art.breaking ? "Unmark Breaking" : "Mark Breaking"}
                </button>
                {art.status !== "approved" && (
                  <button
                    type="button"
                    onClick={() => patchArticle(art.id, { status: "approved" })}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                  >
                    Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => patchArticle(art.id, { isDeleted: true })}
                  className="px-2.5 py-1 rounded border border-red-200 text-red-600 bg-white text-[11px] font-semibold ml-auto"
                >
                  Archive
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        onSelect={(asset) => {
          if (pickerTarget === "primary") {
            setImage(asset.url);
            if (!primaryImageAlt) setPrimaryImageAlt(asset.altText || asset.title);
            if (!imageCredit) setImageCredit(asset.credit);
          } else if (pickerTarget === "gallery") {
            setGalleryImages((prev) => [...prev, asset.url]);
          } else if (pickerTarget === "story") {
            setStoryImage(asset.url);
          } else if (pickerTarget === "banner") {
            setBannerImage(asset.url);
          } else if (pickerTarget === "inline") {
            setContent((prev) => `${prev}\n<figure><img src="${asset.url}" alt="${asset.altText || asset.title}" /><figcaption>${asset.credit}</figcaption></figure>`);
          }
          setPickerTarget(null);
        }}
        token={token}
        showToast={showToast}
        initialAssets={overview.mediaAssets}
        defaultFolder="news"
      />
    </div>
  );
}

// ============================================================================
// 2. BREAKING & TRENDING DESK
// ============================================================================
export function BreakingTrendingModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [onlyActive, setOnlyActive] = useState(false);
  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushLink, setPushLink] = useState("/live");
  const [pushBusy, setPushBusy] = useState(false);

  const sendPushBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setPushBusy(true);
    try {
      const res = await fetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: pushTitle, body: pushBody, link: pushLink }),
      });
      const json = await res.json();
      if (res.ok) {
        setPushTitle("");
        setPushBody("");
        showToast(
          `Alert broadcast (${json.provider === "fcm_v1" ? "FCM Live" : "Preview"} · ${json.subscriberCount} subscribers).`
        );
        await reload();
      } else {
        showToast(json.error || "Push broadcast failed.");
      }
    } finally {
      setPushBusy(false);
    }
  };

  const patchArticle = async (
    id: string,
    patch: Partial<Pick<Article, "breaking" | "flash" | "featured" | "breakingPriority" | "homepagePriority">>
  ) => {
    const res = await fetch(`/api/admin/articles/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Desk priority updated.");
      await reload();
    }
  };

  const list = overview.articles.filter(
    (a) => !a.isDeleted && (!onlyActive || a.breaking || a.flash || a.featured)
  );

  return (
    <div className="space-y-6">
      <form onSubmit={sendPushBroadcast} className="admin-card p-6 space-y-3 border border-red-200 bg-rose-50/30">
        <div className="flex items-center gap-2">
          <Bell size={17} className="text-[#E11D48]" />
          <h2 className="text-base font-bold">Broadcast Breaking Web Push Alert (Firebase FCM v1)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={pushTitle}
            onChange={(e) => setPushTitle(e.target.value)}
            placeholder="Push Alert Headline..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={pushBody}
            onChange={(e) => setPushBody(e.target.value)}
            placeholder="Alert summary for mobile/desktop readers..."
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={pushLink}
              onChange={(e) => setPushLink(e.target.value)}
              placeholder="/live"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={pushBusy}
              className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {pushBusy ? "Sending..." : "Push Alert"}
            </button>
          </div>
        </div>
      </form>

      <section className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Breaking Ticker, Flash & Homepage Priority</h2>
            <p className="text-xs text-slate-500">
              Control which stories run in the live breaking ticker and top homepage slots.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
            Show Active Breaking / Featured Only
          </label>
        </div>

      <div className="divide-y divide-slate-200">
        {list.map((art) => (
          <div key={art.id} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{art.title}</p>
              <p className="text-xs text-slate-500">
                {art.category?.name} · Breaking Priority{" "}
                <span className="font-mono tabular-nums">{art.breakingPriority}</span> · Home Priority{" "}
                <span className="font-mono tabular-nums">{art.homepagePriority}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => patchArticle(art.id, { breaking: !art.breaking, breakingPriority: art.breaking ? 0 : 95 })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  art.breaking ? "bg-[#E11D48] text-white" : "border border-slate-300 bg-white"
                }`}
              >
                {art.breaking ? "Breaking ON" : "Set Breaking"}
              </button>
              <button
                type="button"
                onClick={() => patchArticle(art.id, { flash: !art.flash })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  art.flash ? "bg-[#EA661B] text-white" : "border border-slate-300 bg-white"
                }`}
              >
                {art.flash ? "Flash ON" : "Set Flash"}
              </button>
              <button
                type="button"
                onClick={() => patchArticle(art.id, { featured: !art.featured, homepagePriority: art.featured ? 50 : 95 })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  art.featured ? "bg-[#163C80] text-white" : "border border-slate-300 bg-white"
                }`}
              >
                {art.featured ? "Hero Featured" : "Promote Hero"}
              </button>
            </div>
          </div>
        ))}
      </div>
      </section>
    </div>
  );
}

// ============================================================================
// 3. LIVE COVERAGE DESK
// ============================================================================
export function LiveCoverageModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [selectedEventId, setSelectedEventId] = useState(overview.liveEvents[0]?.id || "");
  const [headline, setHeadline] = useState("");
  const [content, setContent] = useState("");
  const [type, setType] = useState<"update" | "breaking" | "analysis" | "statement" | "result" | "correction">("update");
  const [sourceName, setSourceName] = useState("NationPath Parliament Bureau");
  const [isBreaking, setIsBreaking] = useState(false);
  const [isPinned, setIsPinned] = useState(false);

  // New live desk
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newSegment, setNewSegment] = useState<LiveEvent["segment"]>("india");

  const activeEvent = overview.liveEvents.find((e) => e.id === selectedEventId) || overview.liveEvents[0];

  const handleCreateLiveDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/live", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title: newTitle, description: newDesc, segment: newSegment, status: "live" }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewTitle("");
      setNewDesc("");
      setSelectedEventId(json.liveEvent.id);
      showToast("New live coverage desk opened.");
      await reload();
    } else {
      showToast(json.error || "Failed to open live desk.");
    }
  };

  const handlePatchDesk = async (eventId: string, patch: { status?: LiveEvent["status"]; showOnHomepage?: boolean }) => {
    const res = await fetch(`/api/admin/live/${eventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Live desk status updated.");
      await reload();
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvent) return;
    const res = await fetch(`/api/admin/live/${activeEvent.id}/updates`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        headline: headline || undefined,
        content,
        type,
        isBreaking,
        isPinned,
        sourceName,
      }),
    });
    if (res.ok) {
      setHeadline("");
      setContent("");
      showToast("Verified live dispatch published.");
      await reload();
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handlePublishUpdate} className="lg:col-span-6 admin-card p-6 space-y-4">
          <h2 className="text-lg font-bold">Post Verified Live Dispatch</h2>
          <select
            value={activeEvent?.id || ""}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
          >
            {overview.liveEvents.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({ev.status.toUpperCase()})
              </option>
            ))}
          </select>

          {activeEvent && (
            <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <span className="font-semibold">Desk Status:</span>
              <select
                value={activeEvent.status}
                onChange={(e) => handlePatchDesk(activeEvent.id, { status: e.target.value as LiveEvent["status"] })}
                className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="live">LIVE</option>
                <option value="scheduled">SCHEDULED</option>
                <option value="completed">COMPLETED</option>
                <option value="draft">DRAFT</option>
              </select>
              <label className="inline-flex items-center gap-1.5 ml-auto">
                <input
                  type="checkbox"
                  checked={activeEvent.showOnHomepage}
                  onChange={(e) => handlePatchDesk(activeEvent.id, { showOnHomepage: e.target.checked })}
                />
                Show on Front Page
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
            >
              <option value="update">Update</option>
              <option value="breaking">Breaking</option>
              <option value="result">Result</option>
              <option value="statement">Official Statement</option>
              <option value="analysis">Analysis</option>
              <option value="correction">Correction</option>
            </select>
            <input
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Optional update headline..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Verified live update..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="flex gap-4 text-xs font-medium">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={isBreaking} onChange={(e) => setIsBreaking(e.target.checked)} />
              Breaking Alert
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              Pin to Top
            </label>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#E11D48] text-white text-sm font-semibold min-h-[44px]">
            Publish Live Update
          </button>
        </form>

        <div className="lg:col-span-6 space-y-6">
          <form onSubmit={handleCreateLiveDesk} className="admin-card p-6 space-y-3">
            <h3 className="text-base font-bold">Open New Live Coverage Desk</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Live blog title (e.g. Budget Session)"
                className="sm:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={newSegment}
                onChange={(e) => setNewSegment(e.target.value as LiveEvent["segment"])}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
              >
                <option value="india">India</option>
                <option value="world">World</option>
                <option value="business">Business</option>
                <option value="sports">Sports</option>
                <option value="breaking">Breaking</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short desk brief for readers..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold">
              Launch Live Desk
            </button>
          </form>

          <section className="admin-card p-6 space-y-3">
            <h2 className="text-lg font-bold">Live Timeline ({activeEvent?.updates.length || 0})</h2>
            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {(activeEvent?.updates || []).map((u) => (
                <div key={u.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                  <span className="font-mono text-[11px] font-semibold text-[#EA661B]">
                    {u.type.toUpperCase()} {u.isPinned ? "· PINNED" : ""} · {u.verificationStatus}
                  </span>
                  {u.headline && <p className="font-semibold text-sm">{u.headline}</p>}
                  <p className="text-xs text-slate-600">{u.content}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. AGENCY HUB & RSS WIRE MANAGEMENT
// ============================================================================
export function AgencyHubModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [srcName, setSrcName] = useState("");
  const [rssUrl, setRssUrl] = useState("");
  const [srcCat, setSrcCat] = useState("India");
  const [wireSource, setWireSource] = useState("PTI Wire");
  const [wireTitle, setWireTitle] = useState("");
  const [wireDesc, setWireDesc] = useState("");
  const [syncingRss, setSyncingRss] = useState(false);

  const handleSyncAllRss = async () => {
    setSyncingRss(true);
    try {
      const res = await fetch("/api/admin/sources/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(
          `Checked ${json.checkedCount} RSS wires · Added ${json.addedCount} new items.`
        );
        await reload();
      } else {
        showToast(json.error || "RSS sync failed.");
      }
    } finally {
      setSyncingRss(false);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: srcName, rssUrl, category: srcCat, region: "India", priorityWeight: 8 }),
    });
    const json = await res.json();
    if (res.ok) {
      setSrcName("");
      setRssUrl("");
      showToast("Agency RSS wire added.");
      await reload();
    } else {
      showToast(json.error || "Failed to add agency source.");
    }
  };

  const toggleSource = async (src: NewsSource) => {
    const res = await fetch(`/api/admin/sources/${src.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isActive: !src.isActive }),
    });
    if (res.ok) {
      showToast(`${src.name} ${src.isActive ? "paused" : "activated"}.`);
      await reload();
    }
  };

  const deleteSource = async (id: string) => {
    const res = await fetch(`/api/admin/sources/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("RSS source removed.");
      await reload();
    }
  };

  const handleIngestWire = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/ingestion", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ sourceName: wireSource, title: wireTitle, description: wireDesc, priorityScore: 90 }),
    });
    if (res.ok) {
      setWireTitle("");
      setWireDesc("");
      showToast("Wire item queued for desk review.");
      await reload();
    }
  };

  const handleConvertFeed = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/convert`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire converted and published as breaking news.");
      await reload();
    }
  };

  const handleDismissFeed = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/dismiss`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire item dismissed.");
      await reload();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 admin-card p-6 space-y-4">
        <h2 className="text-lg font-bold">News Agencies & RSS Wires ({overview.newsSources.length})</h2>
        <form onSubmit={handleAddSource} className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <input
            type="text"
            required
            value={srcName}
            onChange={(e) => setSrcName(e.target.value)}
            placeholder="Agency Name (e.g. ANI National)"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <input
            type="url"
            required
            value={rssUrl}
            onChange={(e) => setRssUrl(e.target.value)}
            placeholder="https://agency.example/rss.xml"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <select
              value={srcCat}
              onChange={(e) => setSrcCat(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            >
              {overview.categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold">
              Add Wire
            </button>
          </div>
        </form>

        <div className="space-y-2.5">
          {overview.newsSources.map((src) => (
            <div key={src.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{src.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{src.category} · Weight {src.priorityWeight}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleSource(src)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                    src.isActive ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {src.isActive ? "Active" : "Paused"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteSource(src.id)}
                  className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                  aria-label="Delete agency source"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="lg:col-span-7 space-y-6">
        <form onSubmit={handleIngestWire} className="admin-card p-6 space-y-3">
          <h3 className="text-base font-bold">Queue Agency Wire Dispatch</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={wireSource}
              onChange={(e) => setWireSource(e.target.value)}
              placeholder="Wire Source"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={wireTitle}
              onChange={(e) => setWireTitle(e.target.value)}
              placeholder="Wire headline..."
              className="sm:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <input
            type="text"
            required
            value={wireDesc}
            onChange={(e) => setWireDesc(e.target.value)}
            placeholder="Wire summary / PIB press release excerpt..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#EA661B] text-white text-xs font-semibold">
            Ingest Into Desk Queue
          </button>
        </form>

        <div className="admin-card p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Wire Queue ({overview.ingestedFeeds.length})</h2>
            <button
              type="button"
              disabled={syncingRss}
              onClick={handleSyncAllRss}
              className="px-3.5 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} className={syncingRss ? "animate-spin" : ""} />
              <span>{syncingRss ? "Fetching XML..." : "Sync All Active RSS Feeds"}</span>
            </button>
          </div>
          {overview.ingestedFeeds.map((feed) => (
            <div key={feed.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-[var(--admin-primary)]">
                  {feed.sourceName} · Priority {feed.priorityScore} · {feed.status.toUpperCase()}
                </span>
                <h3 className="font-semibold text-sm">{feed.title}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{feed.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={feed.status === "converted"}
                  onClick={() => handleConvertFeed(feed.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[38px] ${
                    feed.status === "converted"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-[var(--admin-primary)] text-white"
                  }`}
                >
                  {feed.status === "converted" ? "Published" : "Publish Breaking"}
                </button>
                {feed.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => handleDismissFeed(feed.id)}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 5. TAXONOMY: FULL CATEGORIES, SUBCATEGORIES (LIVE MENU + SEO) & TOPICS STUDIO
// ============================================================================
export function TaxonomyModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catColor, setCatColor] = useState("#163C80");
  const [catDesc, setCatDesc] = useState("");
  const [catSeoTitle, setCatSeoTitle] = useState("");
  const [catSeoDesc, setCatSeoDesc] = useState("");
  const [catQuery, setCatQuery] = useState("");
  const [showCatAdvanced, setShowCatAdvanced] = useState(false);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatForm, setEditCatForm] = useState({
    name: "",
    slug: "",
    color: "#163C80",
    priority: 1,
    description: "",
    seoTitle: "",
    seoDescription: "",
    showInMenu: true,
    status: "active" as "active" | "inactive",
  });

  const [subCatId, setSubCatId] = useState(overview.categories[0]?.id || "");
  const [subFilterCatId, setSubFilterCatId] = useState<string>("all");
  const [subQuery, setSubQuery] = useState("");
  const [subName, setSubName] = useState("");
  const [subSlug, setSubSlug] = useState("");
  const [subDesc, setSubDesc] = useState("");
  const [subSeoTitle, setSubSeoTitle] = useState("");
  const [subSeoDesc, setSubSeoDesc] = useState("");
  const [showSubAdvanced, setShowSubAdvanced] = useState(false);

  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubForm, setEditSubForm] = useState({
    categoryId: "",
    name: "",
    slug: "",
    priority: 1,
    description: "",
    seoTitle: "",
    seoDescription: "",
    status: "active" as "active" | "inactive",
  });

  const [topicName, setTopicName] = useState("");
  const [topicSlug, setTopicSlug] = useState("");
  const [topicTrending, setTopicTrending] = useState(true);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editTopicForm, setEditTopicForm] = useState({ name: "", slug: "", isTrending: true });
  const [reconciling, setReconciling] = useState(false);

  const sortedCategories = useMemo(
    () => [...overview.categories].sort((a, b) => a.priority - b.priority),
    [overview.categories]
  );

  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return sortedCategories;
    return sortedCategories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q)
    );
  }, [sortedCategories, catQuery]);

  const filteredSubcategories = useMemo(() => {
    const q = subQuery.trim().toLowerCase();
    return overview.subcategories.filter((s) => {
      if (subFilterCatId !== "all" && s.categoryId !== subFilterCatId) return false;
      if (!q) return true;
      const parent = overview.categories.find((c) => c.id === s.categoryId);
      return (
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        (parent?.name || "").toLowerCase().includes(q)
      );
    });
  }, [overview.subcategories, overview.categories, subFilterCatId, subQuery]);

  const menuPreviewCategories = useMemo(
    () => sortedCategories.filter((c) => c.status === "active" && c.showInMenu !== false),
    [sortedCategories]
  );

  const handleReconcileTaxonomy = async () => {
    setReconciling(true);
    try {
      const res = await fetch("/api/admin/taxonomy/reconcile", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(
          `Taxonomy synced: ${json.categoriesCount} desks, ${json.subcategoriesCount} subcategories, ${json.mappedArticlesCount} newly mapped.`
        );
        await reload();
      } else {
        showToast(json.error || "Taxonomy sync failed.");
      }
    } finally {
      setReconciling(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: catName,
        slug: catSlug.trim() || undefined,
        color: catColor,
        description: catDesc.trim() || undefined,
        seoTitle: catSeoTitle.trim() || undefined,
        seoDescription: catSeoDesc.trim() || undefined,
        showInMenu: true,
      }),
    });
    if (res.ok) {
      setCatName("");
      setCatSlug("");
      setCatDesc("");
      setCatSeoTitle("");
      setCatSeoDesc("");
      showToast("Category added & synced to Main Header Menu.");
      await reload();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Failed to add category.");
    }
  };

  const startEditCategory = (c: Category) => {
    setEditingCatId(c.id);
    setEditCatForm({
      name: c.name,
      slug: c.slug,
      color: c.color || "#163C80",
      priority: c.priority,
      description: c.description || "",
      seoTitle: c.seoTitle || "",
      seoDescription: c.seoDescription || "",
      showInMenu: c.showInMenu !== false,
      status: c.status,
    });
  };

  const saveEditCategory = async (id: string) => {
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: editCatForm.name,
        slug: editCatForm.slug,
        color: editCatForm.color,
        priority: Number(editCatForm.priority) || 1,
        description: editCatForm.description,
        seoTitle: editCatForm.seoTitle,
        seoDescription: editCatForm.seoDescription,
        showInMenu: editCatForm.showInMenu,
        status: editCatForm.status,
      }),
    });
    if (res.ok) {
      setEditingCatId(null);
      showToast("Category & linked articles updated cleanly.");
      await reload();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Update failed.");
    }
  };

  const patchCategoryQuick = async (c: Category, patch: Partial<Category>, toastMsg: string) => {
    const res = await fetch(`/api/admin/categories/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast(toastMsg);
      await reload();
    }
  };

  const swapCategoryPriority = async (cat: Category, dir: -1 | 1) => {
    const idx = sortedCategories.findIndex((x) => x.id === cat.id);
    const target = sortedCategories[idx + dir];
    if (!target) return;
    await Promise.all([
      fetch(`/api/admin/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ priority: target.priority }),
      }),
      fetch(`/api/admin/categories/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ priority: cat.priority }),
      }),
    ]);
    showToast(`Reordered ${cat.name} priority.`);
    await reload();
  };

  const deleteCategory = async (id: string) => {
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Category removed.");
      await reload();
    }
  };

  const handleCreateSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/subcategories", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        categoryId: subCatId || sortedCategories[0]?.id,
        name: subName,
        slug: subSlug.trim() || undefined,
        description: subDesc.trim() || undefined,
        seoTitle: subSeoTitle.trim() || undefined,
        seoDescription: subSeoDesc.trim() || undefined,
      }),
    });
    if (res.ok) {
      setSubName("");
      setSubSlug("");
      setSubDesc("");
      setSubSeoTitle("");
      setSubSeoDesc("");
      showToast("Subcategory added to Main Menu dropdown & Sitemap.");
      await reload();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Failed to create subcategory.");
    }
  };

  const startEditSubcategory = (s: Subcategory) => {
    setEditingSubId(s.id);
    setEditSubForm({
      categoryId: s.categoryId,
      name: s.name,
      slug: s.slug,
      priority: s.priority ?? 1,
      description: s.description || "",
      seoTitle: s.seoTitle || "",
      seoDescription: s.seoDescription || "",
      status: s.status,
    });
  };

  const saveEditSubcategory = async (id: string) => {
    const res = await fetch(`/api/admin/subcategories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        categoryId: editSubForm.categoryId,
        name: editSubForm.name,
        slug: editSubForm.slug,
        priority: Number(editSubForm.priority) || 1,
        description: editSubForm.description,
        seoTitle: editSubForm.seoTitle,
        seoDescription: editSubForm.seoDescription,
        status: editSubForm.status,
      }),
    });
    if (res.ok) {
      setEditingSubId(null);
      showToast("Subcategory updated & linked dispatches synced.");
      await reload();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Failed to update subcategory.");
    }
  };

  const toggleSubStatus = async (s: Subcategory) => {
    const nextStatus = s.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/admin/subcategories/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(`${s.name} marked ${nextStatus}.`);
      await reload();
    }
  };

  const deleteSubcategory = async (id: string) => {
    const res = await fetch(`/api/admin/subcategories/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Subcategory removed.");
      await reload();
    }
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: topicName,
        slug: topicSlug.trim() || undefined,
        isTrending: topicTrending,
      }),
    });
    if (res.ok) {
      setTopicName("");
      setTopicSlug("");
      showToast("Topic added.");
      await reload();
    }
  };

  const saveEditTopic = async (id: string) => {
    const res = await fetch(`/api/admin/topics/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(editTopicForm),
    });
    if (res.ok) {
      setEditingTopicId(null);
      showToast("Topic updated.");
      await reload();
    }
  };

  const toggleTopicTrending = async (t: TopicItem) => {
    const res = await fetch(`/api/admin/topics/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isTrending: !t.isTrending }),
    });
    if (res.ok) {
      showToast("Topic trending flag updated.");
      await reload();
    }
  };

  const deleteTopic = async (id: string) => {
    const res = await fetch(`/api/admin/topics/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Topic deleted.");
      await reload();
    }
  };

  return (
    <div className="space-y-6">
      {/* LIVE NAVIGATION & TAXONOMY HEALTH OVERVIEW */}
      <section className="admin-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Live Broadsheet Navigation & Taxonomy Sync
            </h2>
            <p className="text-xs text-slate-500">
              {menuPreviewCategories.length} active desks in top navigation ·{" "}
              {overview.subcategories.filter((s) => s.status === "active").length} active subcategories ·{" "}
              {overview.topics.filter((t) => t.isTrending).length} trending topics
            </p>
          </div>
          <button
            type="button"
            disabled={reconciling}
            onClick={handleReconcileTaxonomy}
            className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#234E9A] disabled:opacity-60"
          >
            <RefreshCw size={13} className={reconciling ? "animate-spin" : ""} />
            {reconciling ? "Syncing..." : "Sync & Auto-Map Subcategories"}
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#FAF7F1] p-3 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-max">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 pr-2">
              Live Header Strip:
            </span>
            {menuPreviewCategories.map((cat) => {
              const subCount = overview.subcategories.filter(
                (s) => s.categoryId === cat.id && s.status === "active"
              ).length;
              return (
                <span
                  key={cat.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color || "#163C80" }}
                  />
                  {cat.name}
                  <span className="text-[10px] font-mono text-slate-500 tabular-nums">({subCount})</span>
                </span>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* CATEGORIES MANAGER */}
        <section className="admin-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Main Menu Categories ({overview.categories.length})</h2>
              <p className="text-xs text-slate-500">
                Full editorial desks with priority ordering, color coding, menu visibility, and SEO metadata.
              </p>
            </div>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder="Search desks..."
                className="pl-7 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50"
              />
            </div>
          </div>

          <form onSubmit={handleCreateCategory} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New Category Name *"
                className="flex-1 min-w-[140px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              />
              <input
                type="text"
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
                placeholder="Slug (auto)"
                className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
              />
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                title="Desk accent color"
                className="w-10 h-9 rounded-lg border border-slate-200 bg-white p-1 cursor-pointer"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold"
              >
                Add Desk
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Category editorial deck description..."
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowCatAdvanced((v) => !v)}
                className="text-[11px] font-semibold text-[#163C80] hover:underline shrink-0"
              >
                {showCatAdvanced ? "Hide SEO" : "+ SEO Fields"}
              </button>
            </div>
            {showCatAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <input
                  type="text"
                  value={catSeoTitle}
                  onChange={(e) => setCatSeoTitle(e.target.value)}
                  placeholder="SEO Title (optional)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={catSeoDesc}
                  onChange={(e) => setCatSeoDesc(e.target.value)}
                  placeholder="SEO Meta Description (optional)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            )}
          </form>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {filteredCategories.map((c, idx) => {
              const subCount = overview.subcategories.filter((s) => s.categoryId === c.id).length;
              const artCount = overview.categoryCounts?.[c.id] ?? 0;
              const isEditing = editingCatId === c.id;

              return (
                <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs">
                  {!isEditing ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.color || "#163C80" }}
                          />
                          <p className="font-bold text-slate-900 text-sm">{c.name}</p>
                          <span className="font-mono text-[11px] text-slate-500">#{c.priority}</span>
                        </div>
                        <p className="text-slate-500 font-mono mt-0.5 truncate">
                          /category/{c.slug} · {subCount} subs ·{" "}
                          <span className="tabular-nums font-semibold text-slate-700">{artCount}</span> articles
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => swapCategoryPriority(c, -1)}
                          className="px-1.5 py-1 rounded border border-slate-200 bg-white text-[10px] font-bold disabled:opacity-40"
                          title="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === filteredCategories.length - 1}
                          onClick={() => swapCategoryPriority(c, 1)}
                          className="px-1.5 py-1 rounded border border-slate-200 bg-white text-[10px] font-bold disabled:opacity-40"
                          title="Move down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchCategoryQuick(
                              c,
                              { showInMenu: c.showInMenu === false },
                              `${c.name} ${c.showInMenu === false ? "shown in" : "hidden from"} top header strip.`
                            )
                          }
                          className={`px-2 py-1 rounded text-[11px] font-semibold ${
                            c.showInMenu !== false ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {c.showInMenu !== false ? "In Menu" : "Hidden"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchCategoryQuick(
                              c,
                              { status: c.status === "active" ? "inactive" : "active" },
                              `${c.name} marked ${c.status === "active" ? "inactive" : "active"}.`
                            )
                          }
                          className={`px-2 py-1 rounded text-[11px] font-semibold ${
                            c.status === "active" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {c.status === "active" ? "Active" : "Inactive"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditCategory(c)}
                          className="p-1.5 rounded border border-slate-200 text-slate-700 bg-white hover:border-[#163C80]"
                          aria-label={`Edit ${c.name}`}
                        >
                          <Edit3 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCategory(c.id)}
                          className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                          aria-label="Delete category"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 bg-white p-3 rounded-lg border border-[#163C80]/30">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={editCatForm.name}
                          onChange={(e) => setEditCatForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder="Name"
                          className="sm:col-span-2 rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={editCatForm.slug}
                          onChange={(e) => setEditCatForm((f) => ({ ...f, slug: e.target.value }))}
                          placeholder="Slug"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                        />
                        <div className="flex gap-1.5">
                          <input
                            type="number"
                            value={editCatForm.priority}
                            onChange={(e) => setEditCatForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                            className="w-16 rounded border border-slate-200 px-2 py-1.5 text-xs font-mono"
                            title="Priority"
                          />
                          <input
                            type="color"
                            value={editCatForm.color}
                            onChange={(e) => setEditCatForm((f) => ({ ...f, color: e.target.value }))}
                            className="w-9 h-8 rounded border border-slate-200 p-0.5 cursor-pointer"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        value={editCatForm.description}
                        onChange={(e) => setEditCatForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Category description"
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editCatForm.seoTitle}
                          onChange={(e) => setEditCatForm((f) => ({ ...f, seoTitle: e.target.value }))}
                          placeholder="SEO Title"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={editCatForm.seoDescription}
                          onChange={(e) => setEditCatForm((f) => ({ ...f, seoDescription: e.target.value }))}
                          placeholder="SEO Meta Description"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 font-semibold">
                            <input
                              type="checkbox"
                              checked={editCatForm.showInMenu}
                              onChange={(e) => setEditCatForm((f) => ({ ...f, showInMenu: e.target.checked }))}
                            />
                            Show in Header Menu
                          </label>
                          <select
                            value={editCatForm.status}
                            onChange={(e) =>
                              setEditCatForm((f) => ({ ...f, status: e.target.value as "active" | "inactive" }))
                            }
                            className="rounded border border-slate-200 px-2 py-1 text-xs"
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </select>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="px-3 py-1.5 rounded border border-slate-200 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditCategory(c.id)}
                            className="px-3 py-1.5 rounded bg-[#163C80] text-white text-xs font-semibold"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SUBCATEGORIES MANAGER */}
        <section className="admin-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Subcategories & Menu Dropdowns ({overview.subcategories.length})</h2>
              <p className="text-xs text-slate-500">
                Nested under parent desks in desktop popovers, mobile drawer, category tabs & sitemap.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <select
                value={subFilterCatId}
                onChange={(e) => setSubFilterCatId(e.target.value)}
                aria-label="Filter subcategories by parent desk"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-slate-50 font-semibold"
              >
                <option value="all">All 17 Desks</option>
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="search"
                value={subQuery}
                onChange={(e) => setSubQuery(e.target.value)}
                placeholder="Filter subs..."
                className="w-32 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-slate-50"
              />
            </div>
          </div>

          <form onSubmit={handleCreateSubcategory} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={subCatId}
                onChange={(e) => setSubCatId(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white font-semibold"
              >
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    Parent: {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="Subcategory Name *"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              />
              <input
                type="text"
                value={subSlug}
                onChange={(e) => setSubSlug(e.target.value)}
                placeholder="Slug (auto)"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="text"
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                placeholder="Short subcategory description..."
                className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowSubAdvanced((v) => !v)}
                className="text-[11px] font-semibold text-[#163C80] hover:underline"
              >
                {showSubAdvanced ? "Hide SEO" : "+ SEO"}
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#EA661B] text-white text-xs font-semibold">
                Add Subcategory
              </button>
            </div>
            {showSubAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={subSeoTitle}
                  onChange={(e) => setSubSeoTitle(e.target.value)}
                  placeholder="Subcategory SEO Title"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={subSeoDesc}
                  onChange={(e) => setSubSeoDesc(e.target.value)}
                  placeholder="Subcategory SEO Description"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            )}
          </form>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {filteredSubcategories.map((s) => {
              const parent = overview.categories.find((c) => c.id === s.categoryId);
              const artCount = overview.subcategoryCounts?.[s.id] ?? 0;
              const isEditing = editingSubId === s.id;

              return (
                <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs">
                  {!isEditing ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          <span className="text-[var(--admin-primary)] font-bold">{parent?.name || "Desk"}</span> /{" "}
                          {s.name}
                        </p>
                        <p className="text-slate-500 font-mono truncate">
                          /category/{parent?.slug || "national"}/{s.slug} ·{" "}
                          <span className="tabular-nums font-semibold text-slate-700">{artCount}</span> articles
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleSubStatus(s)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                            s.status === "active" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {s.status === "active" ? "Active" : "Inactive"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditSubcategory(s)}
                          className="p-1.5 rounded border border-slate-200 text-slate-700 bg-white hover:border-[#163C80]"
                          aria-label={`Edit ${s.name}`}
                        >
                          <Edit3 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSubcategory(s.id)}
                          className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                          aria-label="Delete subcategory"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 bg-white p-3 rounded-lg border border-[#EA661B]/40">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={editSubForm.categoryId}
                          onChange={(e) => setEditSubForm((f) => ({ ...f, categoryId: e.target.value }))}
                          className="rounded border border-slate-200 px-2 py-1.5 text-xs bg-slate-50 font-semibold"
                        >
                          {sortedCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editSubForm.name}
                          onChange={(e) => setEditSubForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder="Name"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={editSubForm.slug}
                          onChange={(e) => setEditSubForm((f) => ({ ...f, slug: e.target.value }))}
                          placeholder="Slug"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <input
                        type="text"
                        value={editSubForm.description}
                        onChange={(e) => setEditSubForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Subcategory description"
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editSubForm.seoTitle}
                          onChange={(e) => setEditSubForm((f) => ({ ...f, seoTitle: e.target.value }))}
                          placeholder="SEO Title"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={editSubForm.seoDescription}
                          onChange={(e) => setEditSubForm((f) => ({ ...f, seoDescription: e.target.value }))}
                          placeholder="SEO Meta Description"
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                            Order:
                            <input
                              type="number"
                              value={editSubForm.priority}
                              onChange={(e) => setEditSubForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                              className="w-14 rounded border border-slate-200 px-2 py-1 text-xs font-mono"
                            />
                          </label>
                          <select
                            value={editSubForm.status}
                            onChange={(e) =>
                              setEditSubForm((f) => ({ ...f, status: e.target.value as "active" | "inactive" }))
                            }
                            className="rounded border border-slate-200 px-2 py-1 text-xs"
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </select>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSubId(null)}
                            className="px-3 py-1.5 rounded border border-slate-200 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditSubcategory(s.id)}
                            className="px-3 py-1.5 rounded bg-[#EA661B] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* TRENDING TOPICS & EDITORIAL TAGS */}
      <section className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Trending Topics & Editorial Tags ({overview.topics.length})</h2>
            <p className="text-xs text-slate-500">
              Curated editorial topics shown on the Homepage sidebar and linked to topic archives.
            </p>
          </div>
        </div>
        <form onSubmit={handleCreateTopic} className="flex flex-wrap gap-2 max-w-2xl">
          <input
            type="text"
            required
            value={topicName}
            onChange={(e) => setTopicName(e.target.value)}
            placeholder="Topic display name (e.g. Budget 2026)"
            className="flex-1 min-w-[180px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={topicSlug}
            onChange={(e) => setTopicSlug(e.target.value)}
            placeholder="Slug (auto)"
            className="w-40 rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
          />
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold">
            <input
              type="checkbox"
              checked={topicTrending}
              onChange={(e) => setTopicTrending(e.target.checked)}
            />
            Trending
          </label>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold">
            Add Topic
          </button>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {overview.topics.map((t) => {
            const isEditing = editingTopicId === t.id;
            return (
              <div key={t.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
                {!isEditing ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{t.name}</p>
                      <span className="font-mono text-slate-500 tabular-nums">
                        #{t.slug} · {t.articleCount} articles
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleTopicTrending(t)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold ${
                          t.isTrending ? "bg-[#EA661B] text-white" : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {t.isTrending ? "Trending" : "Normal"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTopicId(t.id);
                          setEditTopicForm({ name: t.name, slug: t.slug, isTrending: t.isTrending });
                        }}
                        className="p-1 rounded border border-slate-200 text-slate-700 bg-white"
                        aria-label={`Edit ${t.name}`}
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTopic(t.id)}
                        className="p-1 rounded border border-red-200 text-red-600 bg-white"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 bg-white p-2.5 rounded-lg border border-slate-200">
                    <input
                      type="text"
                      value={editTopicForm.name}
                      onChange={(e) => setEditTopicForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={editTopicForm.slug}
                      onChange={(e) => setEditTopicForm((f) => ({ ...f, slug: e.target.value }))}
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-mono"
                    />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1 font-semibold">
                        <input
                          type="checkbox"
                          checked={editTopicForm.isTrending}
                          onChange={(e) => setEditTopicForm((f) => ({ ...f, isTrending: e.target.checked }))}
                        />
                        Trending
                      </label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingTopicId(null)}
                          className="px-2 py-1 rounded border border-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEditTopic(t.id)}
                          className="px-2.5 py-1 rounded bg-[#163C80] text-white font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 6. ELECTION MASTER
// ============================================================================
export function ElectionMasterModule({
  elections,
  token,
  showToast,
  reload,
}: {
  elections: ElectionRecord[];
  token: string;
  showToast: (m: string) => void;
  reload: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState(elections[0]?.id || "");
  const [bulkJson, setBulkJson] = useState(
    JSON.stringify(
      [
        {
          constituencyName: "Lucknow",
          constituencyCode: "UP-35",
          state: "Uttar Pradesh",
          candidateName: "Rajnath Singh",
          partyCode: "BJP",
          alliance: "NDA",
          votes: 612709,
          voteSharePct: 53.8,
          runnerUpName: "Ravidas Mehrotra",
          runnerUpParty: "SP",
          margin: 135159,
          resultStatus: "won",
        },
      ],
      null,
      2
    )
  );
  const [name, setName] = useState("");
  const [electionType, setElectionType] = useState<"vidhan_sabha" | "lok_sabha">("vidhan_sabha");
  const [newStatus, setNewStatus] = useState<"upcoming" | "live" | "completed">("upcoming");
  const [stateName, setStateName] = useState("Bihar");
  const [year, setYear] = useState(2025);
  const [totalSeats, setTotalSeats] = useState(243);
  const [majorityMark, setMajorityMark] = useState(122);

  const activeElection = elections.find((e) => e.id === selectedId) || elections[0];
  const [feedUrlInput, setFeedUrlInput] = useState(activeElection?.feedUrl || "");
  const [syncingElection, setSyncingElection] = useState(false);

  const handleCreateElection = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/elections", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name,
        electionType,
        state: stateName,
        year: Number(year),
        totalSeats: Number(totalSeats),
        majorityMark: Number(majorityMark),
        status: newStatus,
        automationEnabled: newStatus !== "completed",
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setName("");
      setSelectedId(json.election.id);
      showToast("New election cycle added to Election Hub.");
      await reload();
    }
  };

  const handlePatchElection = async (patch: {
    status?: ElectionRecord["status"];
    dataConfidence?: "official" | "projected";
    automationEnabled?: boolean;
    feedUrl?: string;
  }) => {
    if (!activeElection) return;
    const res = await fetch(`/api/admin/elections/${activeElection.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Election configuration updated.");
      await reload();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Update failed.");
    }
  };

  const handleSyncNow = async () => {
    if (!activeElection) return;
    setSyncingElection(true);
    try {
      const res = await fetch(`/api/admin/elections/${activeElection.id}/sync-now`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(
          `Election synced (${json.mode}, ${json.updatedRows} constituencies updated).`
        );
        await reload();
      } else {
        showToast(json.error || "Sync failed.");
      }
    } finally {
      setSyncingElection(false);
    }
  };

  const handleSimulateTick = async () => {
    if (!activeElection) return;
    const res = await fetch(`/api/admin/elections/${activeElection.id}/simulate-tick`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Live counting tick synced.");
      await reload();
    }
  };

  const handleImport = async () => {
    if (!activeElection) return;
    try {
      const parsed = JSON.parse(bulkJson);
      const rows = Array.isArray(parsed) ? parsed : parsed.rows;
      const res = await fetch(`/api/admin/elections/${activeElection.id}/import-results`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rows }),
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`Imported ${json.importedCount} constituency rows.`);
        await reload();
      } else {
        showToast(json.error || "Import failed.");
      }
    } catch {
      showToast("Invalid JSON format.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 space-y-6">
        <section className="admin-card p-6 space-y-4">
          <h2 className="text-lg font-bold">Election Automation Control</h2>
          <select
            value={activeElection?.id || ""}
            onChange={(e) => {
              const nextEl = elections.find((el) => el.id === e.target.value);
              setSelectedId(e.target.value);
              setFeedUrlInput(nextEl?.feedUrl || "");
            }}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
          >
            {elections.map((el) => (
              <option key={el.id} value={el.id}>
                {el.name} ({el.year}) · {el.status.toUpperCase()}
              </option>
            ))}
          </select>

          {activeElection && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2.5">
              <div className="flex justify-between">
                <span>Seats: <strong className="font-mono">{activeElection.totalSeats}</strong> (Majority {activeElection.majorityMark})</span>
                <span className="font-mono">Turnout: {activeElection.turnoutPct}%</span>
              </div>
              <p>Constituency Rows: <strong className="font-mono">{activeElection.results.length}</strong></p>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                <select
                  value={activeElection.status}
                  onChange={(e) => handlePatchElection({ status: e.target.value as ElectionRecord["status"] })}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value="live">LIVE COUNTING</option>
                  <option value="completed">COMPLETED</option>
                  <option value="upcoming">UPCOMING</option>
                </select>
                <select
                  value={activeElection.dataConfidence || "official"}
                  onChange={(e) =>
                    handlePatchElection({ dataConfidence: e.target.value as "official" | "projected" })
                  }
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value="official">Official / Verified</option>
                  <option value="projected">Projected / Trend</option>
                </select>
                <label className="inline-flex items-center gap-1.5 ml-auto font-semibold">
                  <input
                    type="checkbox"
                    checked={activeElection.automationEnabled}
                    onChange={(e) => handlePatchElection({ automationEnabled: e.target.checked })}
                  />
                  Auto-Sync Enabled
                </label>
              </div>
              <div className="flex gap-1.5 pt-1">
                <input
                  type="url"
                  value={feedUrlInput}
                  onChange={(e) => setFeedUrlInput(e.target.value)}
                  placeholder="External ECI / JSON Feed URL (Optional)"
                  className="flex-1 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handlePatchElection({ feedUrl: feedUrlInput })}
                  className="px-2.5 py-1.5 rounded bg-[var(--admin-primary)] text-white text-[11px] font-semibold"
                >
                  Save Feed
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={syncingElection}
              onClick={handleSyncNow}
              className="py-2.5 px-3 rounded-xl bg-[var(--admin-primary)] text-white text-xs font-semibold min-h-[44px] inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw size={13} className={syncingElection ? "animate-spin" : ""} />
              <span>{syncingElection ? "Syncing..." : "Sync Live Feed"}</span>
            </button>
            <button
              type="button"
              onClick={handleSimulateTick}
              className="py-2.5 px-3 rounded-xl bg-[#EA661B] text-white text-xs font-semibold min-h-[44px]"
            >
              Simulate Counting Tick
            </button>
          </div>
        </section>

        <form onSubmit={handleCreateElection} className="admin-card p-6 space-y-3">
          <h3 className="text-base font-bold">Add Historical or Upcoming Election</h3>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Bihar Vidhan Sabha Election"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={electionType}
              onChange={(e) => setElectionType(e.target.value as "vidhan_sabha" | "lok_sabha")}
              aria-label="Election Type"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="vidhan_sabha">Vidhan Sabha (State)</option>
              <option value="lok_sabha">Lok Sabha (General)</option>
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as "upcoming" | "live" | "completed")}
              aria-label="Election Status"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="upcoming">Upcoming Watch</option>
              <option value="live">Live Counting</option>
              <option value="completed">Completed Archive</option>
            </select>
            <input
              type="text"
              required
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="State / All India"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="number"
              required
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              placeholder="Year"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <input
              type="number"
              required
              value={totalSeats}
              onChange={(e) => setTotalSeats(Number(e.target.value))}
              placeholder="Total Seats"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <input
              type="number"
              required
              value={majorityMark}
              onChange={(e) => setMajorityMark(Number(e.target.value))}
              placeholder="Majority Mark"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
          </div>
          <button type="submit" className="w-full py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold">
            Create Election Cycle
          </button>
        </form>
      </div>

      <section className="lg:col-span-7 admin-card p-6 space-y-4">
        <h2 className="text-lg font-bold">Bulk Constituency JSON Importer</h2>
        <textarea
          rows={12}
          value={bulkJson}
          onChange={(e) => setBulkJson(e.target.value)}
          className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs bg-slate-50"
        />
        <button
          type="button"
          onClick={handleImport}
          className="px-5 py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-xs font-semibold min-h-[44px]"
        >
          Import Election Results
        </button>
      </section>
    </div>
  );
}

// ============================================================================
// 7. ASTRO CONTROL & LOGS
// ============================================================================
export function AstroControlModule({
  overview,
  dashboard,
  token,
  showToast,
  reload,
}: ModuleCtxProps & { dashboard: DashboardPayload | null }) {
  const cfg = overview.astroConfig || {
    freeChartLimitDefault: 1,
    ayanamsaMode: "Lahiri Sidereal (Chitrapaksha)",
    enableAiDeepReports: true,
    enabledVargasMax: 60,
  };
  const [freeLimit, setFreeLimit] = useState(cfg.freeChartLimitDefault);
  const [vargasMax, setVargasMax] = useState(cfg.enabledVargasMax);
  const [aiDeep, setAiDeep] = useState(cfg.enableAiDeepReports);

  const saveAstroCfg = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/astro/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        freeChartLimitDefault: Number(freeLimit),
        enabledVargasMax: Number(vargasMax),
        enableAiDeepReports: aiDeep,
      }),
    });
    if (res.ok) {
      showToast("Astro ephemeris & quota rules saved.");
      await reload();
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={saveAstroCfg} className="admin-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[#8B6A25]" />
            <h2 className="text-lg font-bold">Ephemeris & Free Quota Rules</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-600 block">Free Charts / Registered Email</span>
              <input
                type="number"
                min={0}
                max={10}
                value={freeLimit}
                onChange={(e) => setFreeLimit(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600 block">Max Divisional Varga (D1–D60)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={vargasMax}
                onChange={(e) => setVargasMax(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={aiDeep} onChange={(e) => setAiDeep(e.target.checked)} />
            Enable AI Deep Interpretation on 15 Intelligence Reports (Pro ₹199 / ₹1,999)
          </label>
          <button type="submit" className="px-5 py-2 rounded-xl bg-[var(--admin-primary)] text-white text-xs font-semibold">
            Save Astro Configuration
          </button>
        </form>

        <AstroStatus astro={dashboard?.astro} />
      </div>

      <section className="admin-card p-6 space-y-3">
        <h3 className="text-base font-bold">Recent Kundli Computations ({overview.astroLogs?.length || 0})</h3>
        {!overview.astroLogs || overview.astroLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No chart generations recorded in current runtime session yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-4">Profile Name</th>
                  <th className="py-2 pr-4">Birth Place</th>
                  <th className="py-2">Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.astroLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-4 font-semibold">{l.fullName}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{l.birthPlace}</td>
                    <td className="py-2.5 font-mono text-slate-500">{new Date(l.createdAt).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 8. STORIES & DIGITAL MAGAZINE
// ============================================================================
export function StoriesMagazineModule({
  overview,
  token,
  showToast,
  reload,
  openStory,
  allStories,
}: ModuleCtxProps & { openStory: (idx: number) => void; allStories: NewsStory[] }) {
  const [articleId, setArticleId] = useState(overview.articles[0]?.id || "");
  const [storyMode, setStoryMode] = useState<"evergreen" | "ephemeral_24h">("evergreen");
  const [busy, setBusy] = useState(false);

  const [magTitle, setMagTitle] = useState("");
  const [magIssue, setMagIssue] = useState("Vol. 5 · Issue 01");
  const [magHeadline, setMagHeadline] = useState("");

  const handleGenerateStory = async () => {
    if (!articleId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/stories/from-article", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ articleId, storyMode }),
      });
      if (res.ok) {
        showToast("5-slide Insta story deck published.");
        await reload();
      } else {
        showToast("Story generation failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteStory = async (id: string) => {
    const res = await fetch(`/api/admin/stories/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Story deleted.");
      await reload();
    }
  };

  const handleCreateMagazine = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/magazines", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: magTitle,
        issueNumber: magIssue,
        publishedMonth: "December 2026",
        coverHeadline: magHeadline,
      }),
    });
    if (res.ok) {
      setMagTitle("");
      setMagHeadline("");
      showToast("Digital magazine issue published.");
      await reload();
    }
  };

  const deleteMagazine = async (id: string) => {
    const res = await fetch(`/api/admin/magazines/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Magazine issue deleted.");
      await reload();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 admin-card p-6 space-y-4">
        <h2 className="text-lg font-bold">1-Click Gemini Story Builder</h2>
        <select
          value={articleId}
          onChange={(e) => setArticleId(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
        >
          {overview.articles.map((a) => (
            <option key={a.id} value={a.id}>{a.title}</option>
          ))}
        </select>
        <select
          value={storyMode}
          onChange={(e) => setStoryMode(e.target.value as typeof storyMode)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
        >
          <option value="evergreen">Evergreen Web Story</option>
          <option value="ephemeral_24h">24h Ephemeral Flash Story</option>
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={handleGenerateStory}
          className="w-full py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-sm font-semibold min-h-[44px]"
        >
          {busy ? "Generating 5-Slide Deck..." : "Generate & Publish Story"}
        </button>

        <div className="pt-4 border-t border-slate-200 space-y-2">
          <h3 className="text-xs font-bold uppercase text-slate-500">Published Magazine Issues ({overview.magazines.length})</h3>
          {overview.magazines.map((m) => (
            <div key={m.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold">{m.title}</p>
                <p className="text-slate-500">{m.issueNumber} · {m.publishedMonth}</p>
              </div>
              <button
                type="button"
                onClick={() => deleteMagazine(m.id)}
                className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="lg:col-span-7 admin-card p-6 space-y-5">
        <h2 className="text-lg font-bold">Digital Magazine & Stories ({overview.stories.length})</h2>
        <form onSubmit={handleCreateMagazine} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            required
            value={magTitle}
            onChange={(e) => setMagTitle(e.target.value)}
            placeholder="Issue Title"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={magIssue}
            onChange={(e) => setMagIssue(e.target.value)}
            placeholder="Vol / Issue"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={magHeadline}
            onChange={(e) => setMagHeadline(e.target.value)}
            placeholder="Cover Headline"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button type="submit" className="sm:col-span-3 py-2 rounded-lg bg-[#EA661B] text-white text-xs font-semibold">
            Publish Digital Magazine Issue
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {overview.stories.map((st) => {
            const idx = allStories.findIndex((s) => s.id === st.id);
            return (
              <div key={st.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#EA661B]">
                    {st.storyMode === "ephemeral_24h" ? "24h Flash" : "Web Story"} · {st.slides.length} slides
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteStory(st.id)}
                    className="p-1 rounded border border-red-200 text-red-600 bg-white"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
                <p className="text-sm font-semibold">{st.title}</p>
                <button
                  type="button"
                  onClick={() => openStory(idx >= 0 ? idx : 0)}
                  className="text-xs font-semibold text-[var(--admin-primary)] hover:underline"
                >
                  Preview Full Screen →
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 9. POLLS MANAGER
// ============================================================================
export function PollsManagerModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [question, setQuestion] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [opt3, setOpt3] = useState("");

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [opt1, opt2, opt3].map((s) => s.trim()).filter(Boolean);
    const res = await fetch("/api/admin/polls", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ question, options }),
    });
    if (res.ok) {
      setQuestion("");
      setOpt1("");
      setOpt2("");
      setOpt3("");
      showToast("New poll activated on homepage.");
      await reload();
    }
  };

  const setPollStatus = async (p: Poll, status: Poll["status"]) => {
    const res = await fetch(`/api/admin/polls/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Poll set to ${status}.`);
      await reload();
    }
  };

  const deletePoll = async (id: string) => {
    const res = await fetch(`/api/admin/polls/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Poll deleted.");
      await reload();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleCreatePoll} className="lg:col-span-5 admin-card p-6 space-y-3">
        <h2 className="text-lg font-bold">Launch New Reader Poll</h2>
        <input
          type="text"
          required
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Poll question..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          value={opt1}
          onChange={(e) => setOpt1(e.target.value)}
          placeholder="Option 1"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          value={opt2}
          onChange={(e) => setOpt2(e.target.value)}
          placeholder="Option 2"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={opt3}
          onChange={(e) => setOpt3(e.target.value)}
          placeholder="Option 3 (Optional)"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-sm font-semibold min-h-[44px]">
          Activate Poll
        </button>
      </form>

      <section className="lg:col-span-7 admin-card p-6 space-y-3">
        <h2 className="text-lg font-bold">Polls History ({overview.polls.length})</h2>
        {overview.polls.map((p) => (
          <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <span className={p.status === "active" ? "text-[#16a34a]" : "text-slate-500"}>
                {p.status.toUpperCase()}
              </span>
              <span className="font-mono tabular-nums">{p.totalVotes.toLocaleString("en-IN")} votes</span>
            </div>
            <p className="font-semibold text-sm">{p.question}</p>
            <div className="space-y-1">
              {p.options.map((o) => {
                const pct = p.totalVotes > 0 ? Math.round((o.votes / p.totalVotes) * 100) : 0;
                return (
                  <div key={o.id} className="flex items-center justify-between text-xs text-slate-600">
                    <span>{o.text}</span>
                    <span className="font-mono tabular-nums">{pct}% ({o.votes})</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              {p.status !== "active" ? (
                <button
                  type="button"
                  onClick={() => setPollStatus(p, "active")}
                  className="px-3 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                >
                  Set Active
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPollStatus(p, "closed")}
                  className="px-3 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold"
                >
                  Close Poll
                </button>
              )}
              <button
                type="button"
                onClick={() => deletePoll(p.id)}
                className="px-2.5 py-1 rounded border border-red-200 text-red-600 bg-white text-[11px] font-semibold ml-auto"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

// ============================================================================
// 10. ADVERTISEMENT & ADVERTISER MANAGEMENT
// ============================================================================
export function AdsAdvertisersModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [adTitle, setAdTitle] = useState("");
  const [adPlacement, setAdPlacement] = useState("homepage_top");
  const [adType, setAdType] = useState<"image" | "adsense">("image");
  const [adLink, setAdLink] = useState("/pricing");

  const [advName, setAdvName] = useState("");
  const [advEmail, setAdvEmail] = useState("");
  const [advBudget, setAdvBudget] = useState(50000);

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/ads", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title: adTitle, placement: adPlacement, type: adType, link: adLink }),
    });
    if (res.ok) {
      setAdTitle("");
      showToast("Ad slot created.");
      await reload();
    }
  };

  const toggleAdStatus = async (ad: AdSlot) => {
    const res = await fetch(`/api/admin/ads/${ad.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: ad.status === "active" ? "paused" : "active" }),
    });
    if (res.ok) {
      showToast("Ad slot status updated.");
      await reload();
    }
  };

  const deleteAd = async (id: string) => {
    const res = await fetch(`/api/admin/ads/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Ad slot deleted.");
      await reload();
    }
  };

  const handleAddAdvertiser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/advertisers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ companyName: advName, contactEmail: advEmail, budgetInr: Number(advBudget), activeSlots: 1 }),
    });
    const json = await res.json();
    if (res.ok) {
      setAdvName("");
      setAdvEmail("");
      showToast("Advertiser onboarded.");
      await reload();
    } else {
      showToast(json.error || "Failed to add advertiser.");
    }
  };

  const toggleAdvertiser = async (adv: AdvertiserRecord) => {
    const res = await fetch(`/api/admin/advertisers/${adv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: adv.status === "active" ? "paused" : "active" }),
    });
    if (res.ok) {
      showToast("Advertiser status updated.");
      await reload();
    }
  };

  const deleteAdvertiser = async (id: string) => {
    const res = await fetch(`/api/admin/advertisers/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Advertiser deleted.");
      await reload();
    }
  };

  const totalViews = overview.ads.reduce((s, a) => s + a.views, 0);
  const totalClicks = overview.ads.reduce((s, a) => s + a.clicks, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-6">
          <form onSubmit={handleCreateAd} className="admin-card p-6 space-y-3">
            <h2 className="text-lg font-bold">Add AdSense / Direct Sponsor Slot</h2>
            <input
              type="text"
              required
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder="Sponsor headline..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={adPlacement}
                onChange={(e) => setAdPlacement(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
              >
                <option value="homepage_top">homepage_top</option>
                <option value="homepage_mid">homepage_mid</option>
                <option value="homepage_sidebar_top">homepage_sidebar_top</option>
                <option value="homepage_bottom">homepage_bottom</option>
                <option value="article_mid">article_mid</option>
                <option value="category_top">category_top</option>
                <option value="polls_top">polls_top</option>
              </select>
              <select
                value={adType}
                onChange={(e) => setAdType(e.target.value as "image" | "adsense")}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
              >
                <option value="image">Direct Sponsor</option>
                <option value="adsense">Google AdSense</option>
              </select>
            </div>
            <input
              type="text"
              value={adLink}
              onChange={(e) => setAdLink(e.target.value)}
              placeholder="Target route (/pricing)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-sm font-semibold min-h-[44px]">
              Create Ad Slot
            </button>
          </form>

          <form onSubmit={handleAddAdvertiser} className="admin-card p-6 space-y-3">
            <h3 className="text-base font-bold">Onboard Direct Advertiser</h3>
            <input
              type="text"
              required
              value={advName}
              onChange={(e) => setAdvName(e.target.value)}
              placeholder="Company / Brand Name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                required
                value={advEmail}
                onChange={(e) => setAdvEmail(e.target.value)}
                placeholder="billing@brand.in"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={0}
                value={advBudget}
                onChange={(e) => setAdvBudget(Number(e.target.value))}
                placeholder="INR Budget"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <button type="submit" className="w-full py-2 rounded-lg bg-[#EA661B] text-white text-xs font-semibold">
              Add Advertiser Account
            </button>
          </form>
        </div>

        <section className="lg:col-span-7 space-y-6">
          <AdsOverview ads={{ activeAds: overview.ads.filter((a) => a.status === "active").length, adViews: totalViews, adClicks: totalClicks }} />

          <div className="admin-card p-6 space-y-4">
            <h2 className="text-lg font-bold">Ad Slots Inventory ({overview.ads.length})</h2>
            <div className="space-y-2.5">
              {overview.ads.map((a) => {
                const ctr = a.views > 0 ? ((a.clicks / a.views) * 100).toFixed(2) : "0.00";
                return (
                  <div key={a.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-sm">{a.title}</p>
                      <p className="text-slate-500">
                        {a.placement} · {a.type.toUpperCase()} ·{" "}
                        <span className="font-mono tabular-nums">{a.views} views · {a.clicks} clicks · {ctr}% CTR</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleAdStatus(a)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                          a.status === "active" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {a.status === "active" ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAd(a.id)}
                        className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase text-slate-500">Registered Advertisers ({overview.advertisers.length})</h3>
              {overview.advertisers.map((adv) => (
                <div key={adv.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <strong>{adv.companyName}</strong> · {adv.contactEmail}
                    <span className="block font-mono text-slate-500 tabular-nums">
                      Budget ₹{adv.budgetInr.toLocaleString("en-IN")} · {adv.activeSlots} active slots
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleAdvertiser(adv)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                        adv.status === "active" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {adv.status}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAdvertiser(adv.id)}
                      className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// 11. USERS, ROLES, ASTRO QUOTAS & REVENUE LEDGER
// ============================================================================
export function UsersRevenueModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("reporter");

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: newName, email: newEmail, mobile: newMobile || undefined, role: newRole }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewName("");
      setNewEmail("");
      setNewMobile("");
      showToast(`Created ${newRole} account (${json.user?.email}).`);
      await reload();
    } else {
      showToast(json.error || "Admin permission required or duplicate email.");
    }
  };

  const handleUpdateRole = async (userId: string, role: UserRole) => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      showToast("User role updated.");
      await reload();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Only Admin/Superadmin can update roles.");
    }
  };

  const handleResetQuota = async (userId: string) => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ freeChartsUsed: 0 }),
    });
    if (res.ok) {
      showToast("Free Astro chart quota reset to 0 used.");
      await reload();
    }
  };

  const handleSubscriptionChange = async (userId: string, tier: SubscriptionTier) => {
    const res = await fetch(`/api/admin/users/${userId}/subscription`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tier }),
    });
    if (res.ok) {
      showToast("Subscription plan updated.");
      await reload();
    }
  };

  const filteredUsers = overview.users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.mobile || "").includes(q)
      );
    }
    return true;
  });

  const totalRevenueInr = overview.subscriptions.reduce((s, sub) => s + sub.amountInr, 0);

  return (
    <div className="space-y-6">
      {/* Create / Invite Staff or Subscriber */}
      <form onSubmit={handleCreateUser} className="admin-card p-6 space-y-3">
        <div className="flex items-center gap-2">
          <UserPlus size={18} className="text-[var(--admin-primary)]" />
          <h2 className="text-lg font-bold">Add Newsroom Staff or Subscriber</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Full Name"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="email@nationpathindia.com"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newMobile}
            onChange={(e) => setNewMobile(e.target.value)}
            placeholder="Mobile (Optional)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-slate-50"
          >
            <option value="reporter">Reporter</option>
            <option value="editor">Editor</option>
            <option value="advertiser">Advertiser</option>
            <option value="admin">Admin</option>
            <option value="superadmin">Superadmin</option>
            <option value="user">Subscriber / User</option>
          </select>
          <button type="submit" className="rounded-lg bg-[var(--admin-primary)] text-white px-4 py-2 text-xs font-semibold">
            Create Account
          </button>
        </div>
      </form>

      {/* Users Table */}
      <section className="admin-card p-6 space-y-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">User & Role Directory ({filteredUsers.length})</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, mobile..."
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-slate-50"
            >
              <option value="all">All Roles</option>
              <option value="superadmin">Superadmin</option>
              <option value="admin">Admin</option>
              <option value="editor">Editor</option>
              <option value="reporter">Reporter</option>
              <option value="advertiser">Advertiser</option>
              <option value="user">Reader / User</option>
            </select>
          </div>
        </div>

        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <th className="py-2.5 pr-4">Name</th>
              <th className="py-2.5 pr-4">Email / Mobile</th>
              <th className="py-2.5 pr-4">Role</th>
              <th className="py-2.5 pr-4">Astro Free Quota</th>
              <th className="py-2.5">Plan Tier</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredUsers.map((u) => (
              <tr key={u.id}>
                <td className="py-3 pr-4 font-medium">{u.name}</td>
                <td className="py-3 pr-4 text-xs text-slate-600">
                  {u.email} {u.mobile ? `· ${u.mobile}` : ""}
                </td>
                <td className="py-3 pr-4">
                  <select
                    value={u.role}
                    onChange={(e) => handleUpdateRole(u.id, e.target.value as UserRole)}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-[var(--admin-primary)] bg-slate-50"
                  >
                    <option value="superadmin">superadmin</option>
                    <option value="admin">admin</option>
                    <option value="editor">editor</option>
                    <option value="reporter">reporter</option>
                    <option value="advertiser">advertiser</option>
                    <option value="user">user</option>
                  </select>
                </td>
                <td className="py-3 pr-4 font-mono text-xs tabular-nums">
                  <span>{u.freeChartsUsed} / {u.freeChartLimit}</span>
                  {u.freeChartsUsed > 0 && (
                    <button
                      type="button"
                      onClick={() => handleResetQuota(u.id)}
                      className="ml-2 text-[11px] font-sans font-semibold text-[#163C80] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </td>
                <td className="py-3">
                  <select
                    value={u.subscriptionTier}
                    onChange={(e) => handleSubscriptionChange(u.id, e.target.value as SubscriptionTier)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-slate-50"
                  >
                    <option value="free">Free (1 Chart)</option>
                    <option value="monthly_199">Pro Monthly (₹199)</option>
                    <option value="yearly_1999">Pro Yearly (₹1,999)</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Revenue Ledger */}
      <section className="admin-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold">INR Subscription Revenue Ledger</h3>
          <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
            Total Recorded: ₹{totalRevenueInr.toLocaleString("en-IN")}
          </span>
        </div>
        {overview.subscriptions.length === 0 ? (
          <p className="text-xs text-slate-500">No paid INR subscriptions activated yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-4">Subscription ID</th>
                  <th className="py-2 pr-4">User ID</th>
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.subscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2 pr-4 font-mono">{sub.id}</td>
                    <td className="py-2 pr-4 font-mono">{sub.userId}</td>
                    <td className="py-2 pr-4 font-semibold">{sub.planCode}</td>
                    <td className="py-2 pr-4 font-mono font-bold tabular-nums">₹{sub.amountInr.toLocaleString("en-IN")}</td>
                    <td className="py-2 font-mono text-slate-500">{new Date(sub.expiresAt).toLocaleDateString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 12. ANALYTICS & AGGREGATED REPORTER PERFORMANCE
// ============================================================================
export function AnalyticsReportersModule({
  dashboard,
  overview,
}: {
  dashboard: DashboardPayload;
  overview: AdminOverview;
}) {
  const leaderboard = useMemo(() => {
    const map = new Map<
      string,
      { author: string; count: number; totalViews: number; reactions: number; topArticle: string; topViews: number }
    >();
    for (const a of overview.articles) {
      if (a.isDeleted) continue;
      const author = a.authorName || "NationPath Bureau";
      const cur = map.get(author) || {
        author,
        count: 0,
        totalViews: 0,
        reactions: 0,
        topArticle: a.title,
        topViews: 0,
      };
      cur.count += 1;
      cur.totalViews += a.views;
      cur.reactions += a.insightful + a.important + a.surprising + a.concerning + a.likes;
      if (a.views >= cur.topViews) {
        cur.topViews = a.views;
        cur.topArticle = a.title;
      }
      map.set(author, cur);
    }
    return Array.from(map.values()).sort((x, y) => y.totalViews - x.totalViews);
  }, [overview.articles]);

  return (
    <div className="space-y-6">
      <div className="grid xl:grid-cols-2 gap-5">
        <TrafficChart
          data={dashboard.charts.dailyViews}
          data90={dashboard.charts.dailyViews90}
          lifetimeData={dashboard.charts.lifetimeViews}
        />
        <PublishingTrend
          data={dashboard.charts.publishingTrend}
          dailyData={dashboard.charts.publishingDaily}
          lifetimeData={dashboard.charts.publishingLifetime}
        />
      </div>

      <section className="admin-card p-6 space-y-4 overflow-x-auto">
        <h2 className="text-lg font-bold">Reporter & Bureau Performance Leaderboard</h2>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <th className="py-2.5 pr-4">Reporter / Bureau</th>
              <th className="py-2.5 pr-4 text-right">Articles</th>
              <th className="py-2.5 pr-4 text-right">Cumulative Views</th>
              <th className="py-2.5 pr-4 text-right">Avg Views / Post</th>
              <th className="py-2.5 pr-4 text-right">Reactions</th>
              <th className="py-2.5">Top Story</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {leaderboard.map((row) => (
              <tr key={row.author}>
                <td className="py-3 pr-4 font-semibold text-[var(--admin-primary)]">{row.author}</td>
                <td className="py-3 pr-4 text-right font-mono tabular-nums">{row.count}</td>
                <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums">
                  {row.totalViews.toLocaleString("en-IN")}
                </td>
                <td className="py-3 pr-4 text-right font-mono tabular-nums">
                  {Math.round(row.totalViews / Math.max(1, row.count)).toLocaleString("en-IN")}
                </td>
                <td className="py-3 pr-4 text-right font-mono tabular-nums">{row.reactions}</td>
                <td className="py-3 text-xs text-slate-600 max-w-xs truncate">{row.topArticle}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

// ============================================================================
// 13. NEWSLETTER CAMPAIGNS, SUBSCRIBERS & GRIEVANCE DESK
// ============================================================================
export function NewsletterGrievanceModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const [newSubEmail, setNewSubEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");

  const addSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/newsletter/subscribers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email: newSubEmail }),
    });
    if (res.ok) {
      setNewSubEmail("");
      showToast("Subscriber added.");
      await reload();
    }
  };

  const removeSubscriber = async (email: string) => {
    const res = await fetch("/api/admin/newsletter/subscribers", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email }),
    });
    if (res.ok) {
      showToast("Subscriber removed.");
      await reload();
    }
  };

  const exportCsv = () => {
    const csv = ["email", ...overview.newsletterEmails].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nationpath-newsletter-subscribers.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/newsletter/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ subject, previewText, bodyHtml }),
    });
    if (res.ok) {
      setSubject("");
      setPreviewText("");
      setBodyHtml("");
      showToast(`Editorial briefing dispatched to ${overview.newsletterEmails.length} subscribers.`);
      await reload();
    } else {
      showToast("Please complete subject, preview text, and body.");
    }
  };

  const resolveGrievance = async (id: string) => {
    const res = await fetch(`/api/admin/grievances/${id}/resolve`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Ticket marked reviewed.");
      await reload();
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Subscribers List */}
        <section className="lg:col-span-5 admin-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Subscribers ({overview.newsletterEmails.length})</h2>
            <button
              type="button"
              onClick={exportCsv}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download size={13} /> Export CSV
            </button>
          </div>
          <form onSubmit={addSubscriber} className="flex gap-2">
            <input
              type="email"
              required
              value={newSubEmail}
              onChange={(e) => setNewSubEmail(e.target.value)}
              placeholder="reader@domain.in"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <button type="submit" className="px-3 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold">
              Add
            </button>
          </form>
          <ul className="divide-y divide-slate-200 text-xs max-h-[300px] overflow-y-auto">
            {overview.newsletterEmails.map((em) => (
              <li key={em} className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono truncate">{em}</span>
                <button
                  type="button"
                  onClick={() => removeSubscriber(em)}
                  className="text-red-600 hover:underline text-[11px]"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Campaign Composer */}
        <form onSubmit={sendCampaign} className="lg:col-span-7 admin-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Send size={17} className="text-[#EA661B]" />
            <h2 className="text-lg font-bold">Dispatch Evening Editorial Briefing</h2>
          </div>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email Subject (e.g. NationPath Evening Brief: RBI Decision & LS Updates)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={previewText}
            onChange={(e) => setPreviewText(e.target.value)}
            placeholder="Inbox preheader summary..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <textarea
            rows={5}
            required
            value={bodyHtml}
            onChange={(e) => setBodyHtml(e.target.value)}
            placeholder="Briefing highlights & editorial links (HTML or plain text)..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#EA661B] text-white text-xs font-semibold min-h-[42px]">
            Send Campaign to {overview.newsletterEmails.length} Subscribers
          </button>

          {overview.newsletterCampaigns && overview.newsletterCampaigns.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <p className="text-xs font-bold uppercase text-slate-500">Sent Campaigns Archive</p>
              {overview.newsletterCampaigns.map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between gap-3">
                  <div>
                    <p className="font-semibold">{c.subject}</p>
                    <p className="text-slate-500">{c.previewText}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-emerald-700 block tabular-nums">
                      {c.provider === "resend"
                        ? `${c.deliveredCount ?? c.recipientCount} delivered`
                        : `${c.recipientCount} queued`}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-slate-500">
                      {c.provider === "resend" ? "Resend Live" : "Stored Preview"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Grievance & Corrections Desk */}
      <section className="admin-card p-6 space-y-3">
        <h2 className="text-lg font-bold">Corrections, Contact & IT Rules Grievance Desk ({overview.grievances.length})</h2>
        {overview.grievances.length === 0 ? (
          <p className="text-xs text-slate-500">No reader grievances or correction tickets submitted yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {overview.grievances.map((g) => (
              <div key={g.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-[var(--admin-primary)]">
                    {g.type.toUpperCase()} · {g.name} ({g.email})
                  </span>
                  <span className={g.status === "reviewed" ? "text-[#16a34a]" : "text-[#d97706]"}>
                    {g.status.toUpperCase()}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{g.message}</p>
                {g.status === "open" && (
                  <button
                    type="button"
                    onClick={() => resolveGrievance(g.id)}
                    className="px-3 py-1 rounded bg-[#163C80] text-white text-[11px] font-semibold"
                  >
                    Mark Reviewed
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 14. GLOBAL SEO MANAGER & SITEMAPS / ADSENSE / SUPABASE CLOUD SYNC
// ============================================================================
export function SeoAndMigratorModule({ overview, token, showToast, reload }: ModuleCtxProps) {
  const initialSeo: SeoSettings = overview.seoSettings || {
    siteTitle: "NationPath",
    titleSeparator: "|",
    defaultDescription:
      "NationPath — Independent digital newsroom delivering verified breaking news, Lok Sabha & Assembly election intelligence, and Vedic astrology D1-D60 reports.",
    defaultKeywords: ["NationPath", "India news", "Lok Sabha elections", "Vedic astrology D1-D60"],
    defaultOgImage: "/assets/aistudio/web-app-manifest-512x512_4bffd6a4.png",
    canonicalBaseUrl: "https://nationpathindia.com",
    twitterHandle: "@nationpathindia",
    googleNewsPublicationName: "NationPath",
    adsensePublisherId: "ca-pub-3337012180933768",
    googleSiteVerification: "",
    allowIndexing: true,
  };

  const [siteTitle, setSiteTitle] = useState(initialSeo.siteTitle);
  const [titleSeparator, setTitleSeparator] = useState(initialSeo.titleSeparator);
  const [defaultDescription, setDefaultDescription] = useState(initialSeo.defaultDescription);
  const [keywordsText, setKeywordsText] = useState(initialSeo.defaultKeywords.join(", "));
  const [defaultOgImage, setDefaultOgImage] = useState(initialSeo.defaultOgImage);
  const [canonicalBaseUrl, setCanonicalBaseUrl] = useState(initialSeo.canonicalBaseUrl);
  const [twitterHandle, setTwitterHandle] = useState(initialSeo.twitterHandle);
  const [googleNewsName, setGoogleNewsName] = useState(initialSeo.googleNewsPublicationName);
  const [adsenseId, setAdsenseId] = useState(initialSeo.adsensePublisherId);
  const [verification, setVerification] = useState(initialSeo.googleSiteVerification);
  const [allowIndexing, setAllowIndexing] = useState(initialSeo.allowIndexing);

  const saveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/seo", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        siteTitle,
        titleSeparator,
        defaultDescription,
        defaultKeywords: keywordsText.split(",").map((s) => s.trim()).filter(Boolean),
        defaultOgImage,
        canonicalBaseUrl,
        twitterHandle,
        googleNewsPublicationName: googleNewsName,
        adsensePublisherId: adsenseId,
        googleSiteVerification: verification,
        allowIndexing,
      }),
    });
    if (res.ok) {
      showToast("Global SEO, Canonical, OpenGraph & AdSense settings updated.");
      await reload();
    } else {
      showToast("Failed to save SEO settings.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Global SEO Manager */}
      <form onSubmit={saveSeo} className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe size={18} className="text-[var(--admin-primary)]" />
            <h2 className="text-lg font-bold">Global SEO, OpenGraph, Schema.org & Indexing Control</h2>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={allowIndexing}
              onChange={(e) => setAllowIndexing(e.target.checked)}
            />
            Allow Search Engine Indexing (robots index/follow)
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">Site Title</span>
            <input
              type="text"
              required
              value={siteTitle}
              onChange={(e) => setSiteTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">Title Separator</span>
            <input
              type="text"
              required
              value={titleSeparator}
              onChange={(e) => setTitleSeparator(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">Canonical Base URL</span>
            <input
              type="text"
              required
              value={canonicalBaseUrl}
              onChange={(e) => setCanonicalBaseUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-semibold text-slate-600 block">Default Meta Description</span>
          <textarea
            rows={2}
            required
            value={defaultDescription}
            onChange={(e) => setDefaultDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-600 block">Default Meta Keywords</span>
            <input
              type="text"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">Default OG Image URL</span>
            <input
              type="text"
              value={defaultOgImage}
              onChange={(e) => setDefaultOgImage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">Twitter / X Handle</span>
            <input
              type="text"
              value={twitterHandle}
              onChange={(e) => setTwitterHandle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">Google News Publication Name</span>
            <input
              type="text"
              value={googleNewsName}
              onChange={(e) => setGoogleNewsName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600 block">AdSense Publisher ID</span>
            <input
              type="text"
              value={adsenseId}
              onChange={(e) => setAdsenseId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-600 block">Google Search Console Verification Token</span>
            <input
              type="text"
              value={verification}
              onChange={(e) => setVerification(e.target.value)}
              placeholder="Optional Search Console token"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex flex-wrap gap-3 text-xs">
            {[
              { label: "sitemap.xml", href: "/sitemap.xml" },
              { label: "news-sitemap.xml", href: "/news-sitemap.xml" },
              { label: "rss.xml", href: "/rss.xml" },
              { label: "robots.txt", href: "/robots.txt" },
              { label: "ads.txt", href: "/ads.txt" },
            ].map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[var(--admin-primary)] font-mono font-semibold hover:underline"
              >
                {l.label} <ExternalLink size={11} />
              </a>
            ))}
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-xs font-semibold min-h-[42px]"
          >
            Save SEO & Feeds Config
          </button>
        </div>
      </form>

      {/* Supabase Cloud Sync & Cloudflare Workers Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="admin-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--admin-text)]">
              <CloudUpload size={17} className="text-[var(--admin-primary)]" />
              <span>Live Supabase Sync, Full Backup & Cloudflare Workers</span>
            </div>
            <p className="text-xs text-slate-600">
              All CMS mutations auto-sync to Supabase PostgreSQL (<code className="font-mono">cms.cms_kv_state</code> + normalized tables) and are served at the edge via <code className="font-mono">functions/[[path]].ts</code> &amp; <code className="font-mono">src/worker.ts</code>.
            </p>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch("/api/admin/cloud/sync", {
                  method: "POST",
                  headers: { Authorization: `Bearer ${token}` },
                });
                const json = await res.json();
                if (res.ok) {
                  showToast("Full CMS state pushed to Supabase PostgreSQL.");
                  await reload();
                } else {
                  showToast(json.error || "Configure SUPABASE_URL & KEY in env first.");
                }
              }}
              className="w-full py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <CloudUpload size={14} />
              <span>Push Full CMS Snapshot to Supabase Now</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch("/api/admin/export/backup", {
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (!res.ok) {
                  showToast("Unable to export backup.");
                  return;
                }
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `nationpath-backup-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                showToast("Full platform JSON backup downloaded.");
              }}
              className="w-full py-2 rounded-lg border border-[var(--admin-primary)] text-[var(--admin-primary)] bg-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Download size={14} />
              <span>Download Full Platform JSON Backup</span>
            </button>
          </div>

          <div className="admin-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--admin-text)]">
              <ShieldCheck size={17} className="text-[#16a34a]" />
              <span>Google News, AdSense & Cloudflare Readiness</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>· Dynamic <code className="font-mono">/sitemap.xml</code> includes Categories, Subcategories &amp; Articles</li>
              <li>· <code className="font-mono">/news-sitemap.xml</code>, <code className="font-mono">/rss.xml</code>, <code className="font-mono">/robots.txt</code> &amp; <code className="font-mono">/ads.txt</code> active</li>
              <li>· Schema.org <code className="font-mono">NewsArticle</code>, <code className="font-mono">BreadcrumbList</code> &amp; <code className="font-mono">CollectionPage</code> injected</li>
              <li>· MIB IT Rules 2021 &amp; Grievance Officer workflow active</li>
            </ul>
          </div>
      </div>
    </div>
  );
}

// Keep unused icon import clean if needed
export { Plus };
