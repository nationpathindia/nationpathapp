import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  FolderOpen,
  Image,
  ImagePlus,
  LayoutGrid,
  List,
  Download,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  FileImage,
  FileVideo,
  FileText,
} from "lucide-react";
import type { MediaAsset, StockImageSearchResult } from "../../shared/types";
import {
  describeImageSource,
  mediaProxyUrl,
  prepareImageDataUrl,
  probeImageDimensions,
  uploadMediaWithProgress,
} from "../utils/imageUpload";
import { ImageEditorStudio } from "./ImageEditorStudio";

type MediaFolder = MediaAsset["folder"];

const FOLDERS: Array<{ id: "all" | MediaFolder; label: string }> = [
  { id: "all", label: "All Assets" },
  { id: "news", label: "Newsroom" },
  { id: "astro", label: "Astrology" },
  { id: "ads", label: "Ads & Sponsors" },
  { id: "posters", label: "Posters" },
  { id: "stories", label: "Stories" },
  { id: "general", label: "General" },
];

const TYPE_FILTERS: Array<{ id: "all" | "image" | "video" | "file"; label: string; icon: React.ElementType }> = [
  { id: "all", label: "All Types", icon: FileImage },
  { id: "image", label: "Images", icon: FileImage },
  { id: "video", label: "Videos", icon: FileVideo },
  { id: "file", label: "Documents", icon: FileText },
];

interface UploadItem {
  key: string;
  name: string;
  progress: number;
  status: "uploading" | "done" | "error" | "skipped";
  error?: string;
  file?: File;
}

function useMediaUploadQueue(
  token: string | null,
  showToast: (msg: string) => void,
  onAssetUploaded: (asset: MediaAsset) => void,
  defaults: () => { title: string; alt: string; credit: string; folder: MediaFolder }
) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const seenRef = useRef<Set<string>>(new Set());
  const uploadingRef = useRef(false);

  const runOne = async (item: UploadItem, file: File, titleOverride?: string) => {
    const patch = (p: Partial<UploadItem>) => setItems((prev) => prev.map((it) => (it.key === item.key ? { ...it, ...p } : it)));
    try {
      const dataUrl = await prepareImageDataUrl(file);
      const dims = await probeImageDimensions(dataUrl);
      const d = defaults();
      const json: any = await uploadMediaWithProgress(
        {
          dataUrl,
          title: titleOverride || d.title || file.name.replace(/\.[^.]+$/, ""),
          altText: d.alt || titleOverride || d.title || "Editorial visual asset",
          credit: d.credit || undefined,
          width: dims?.width,
          height: dims?.height,
          folder: d.folder,
        },
        token as string,
        (pct) => patch({ progress: pct })
      );
      patch({ status: "done", progress: 100 });
      if (json?.asset) onAssetUploaded(json.asset as MediaAsset);
      else showToast(json?.error || "Upload failed.");
    } catch (err) {
      patch({ status: "error", progress: 0, error: err instanceof Error ? err.message : "Upload failed." });
    }
  };

  const start = async (files: File[]) => {
    if (!token) {
      showToast("Sign in with editorial/admin role to upload.");
      return;
    }
    if (uploadingRef.current) {
      showToast("An upload batch is already in progress.");
      return;
    }
    const fresh = files.filter((f) => f.type.startsWith("image/"));
    if (files.length !== fresh.length) showToast("Some non-image files were skipped.");
    if (!fresh.length) return;
    uploadingRef.current = true;
    const queue: UploadItem[] = [];
    for (const file of fresh) {
      const dupKey = `${file.name}:${file.size}:${file.lastModified}`;
      if (seenRef.current.has(dupKey)) {
        queue.push({ key: dupKey, name: file.name, progress: 100, status: "skipped", error: "Duplicate skipped", file });
      } else {
        seenRef.current.add(dupKey);
        queue.push({ key: dupKey, name: file.name, progress: 0, status: "uploading", file });
      }
    }
    setItems((prev) => [...queue, ...prev].slice(0, 40));
    const d0 = defaults();
    let firstTitleUsed = false;
    for (const item of queue) {
      if (item.status === "skipped" || !item.file) continue;
      patchStatus(item.key, { status: "uploading" });
      const titleOverride = !firstTitleUsed && d0.title ? d0.title : undefined;
      firstTitleUsed = true;
      await runOne(item, item.file, titleOverride);
    }
    uploadingRef.current = false;
  };

  const patchStatus = (key: string, p: Partial<UploadItem>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...p } : it)));

  const retry = async (item: UploadItem) => {
    if (!item.file || !token || uploadingRef.current) return;
    uploadingRef.current = true;
    patchStatus(item.key, { status: "uploading", progress: 0, error: undefined });
    await runOne(item, item.file);
    uploadingRef.current = false;
  };

  const uploading = items.some((i) => i.status === "uploading");
  const overall = useMemo(() => {
    const active = items.filter((i) => i.status === "uploading" || i.status === "done" || i.status === "error");
    if (!active.length) return 0;
    return Math.round(active.reduce((s, i) => s + i.progress, 0) / active.length);
  }, [items]);

  const queueList = (onRetryClose?: () => void) =>
    items.length > 0 ? (
      <div className="w-full space-y-1 pt-1">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 border-b pb-1 mb-1">
          <span>
            Upload queue — {items.filter((i) => i.status === "done").length} done
            {items.some((i) => i.status === "error") ? `, ${items.filter((i) => i.status === "error").length} failed` : ""}
            {uploading ? ` · overall ${overall}%` : ""}
          </span>
          {!uploading && (
            <button type="button" onClick={() => setItems([])} className="cms2-btn cms2-btn-outline cms2-btn-sm">
              Clear
            </button>
          )}
        </div>
        {items.slice(0, 8).map((it) => (
          <div key={it.key} className="flex items-center gap-2 text-[11px]">
            <span className="flex-1 truncate text-slate-600">{it.name}</span>
            {it.status === "uploading" && (
              <span className="flex-1 h-1.5 rounded bg-slate-200 overflow-hidden">
                <span className="block h-full bg-[#0f6b7a]" style={{ width: `${it.progress}%` }} />
              </span>
            )}
            {it.status === "done" && <span className="text-emerald-600 font-semibold">Done</span>}
            {it.status === "skipped" && <span className="text-slate-400 font-semibold">Duplicate skipped</span>}
            {it.status === "error" && (
              <>
                <span className="text-red-600 font-semibold truncate max-w-[180px]" title={it.error}>{it.error || "Failed"}</span>
                <button
                  type="button"
                  onClick={() => void retry(it).then(() => onRetryClose?.())}
                  className="inline-flex items-center gap-1 text-[#0f6b7a] font-semibold"
                >
                  <RefreshCw size={11} /> Retry
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    ) : null;

  return { items, uploading, overall, start, queueList };
}

function assetSearchText(a: MediaAsset): string {
  return [a.title, a.altText, a.credit, a.url, a.caption || "", a.description || "", a.folder]
    .join(" ")
    .toLowerCase();
}

function formatAssetMeta(asset: MediaAsset): string {
  const parts: string[] = [];
  if (asset.width && asset.height) parts.push(`${asset.width}×${asset.height}`);
  if (asset.createdAt) parts.push(new Date(asset.createdAt).toLocaleDateString("en-IN"));
  if (asset.sizeBytes) parts.push(asset.sizeBytes > 1024 * 1024 ? `${(asset.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(asset.sizeBytes / 1024))} KB`);
  return parts.join(" · ");
}

type ThumbState = "loading" | "loaded" | "error";

function MediaThumb({ asset, className }: { asset: MediaAsset; className: string }) {
  const src = mediaProxyUrl(asset.url);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${src}#${attempt}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const state: ThumbState =
    failedKey === requestKey ? "error" : loadedKey === requestKey ? "loaded" : "loading";

  return (
    <>
      {state !== "error" && (
        <img
          key={requestKey}
          src={src}
          alt={asset.altText || asset.title}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedKey(requestKey)}
          onError={() => setFailedKey(requestKey)}
          className={state === "loaded" ? className : `${className} opacity-0`}
        />
      )}
      {state === "loading" && (
        <div
          className="absolute inset-0 animate-pulse bg-slate-200 motion-reduce:animate-none"
          role="status"
          aria-label="Loading image preview"
        />
      )}
      {state === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-100 p-2 text-center">
          <Image size={18} className="text-slate-400" />
          <span className="text-[10px] font-semibold text-slate-500">Image unavailable</span>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="text-[10px] font-semibold text-[#0f6b7a] underline underline-offset-1"
          >
            Retry
          </button>
        </div>
      )}
    </>
  );
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  onSelectMany,
  token,
  showToast,
  initialAssets,
  defaultFolder = "news",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAsset) => void;
  onSelectMany?: (assets: MediaAsset[]) => void;
  token: string | null;
  showToast: (msg: string) => void;
  initialAssets?: MediaAsset[];
  defaultFolder?: MediaFolder;
}) {
  const [assets, setAssets] = useState<MediaAsset[]>(initialAssets || []);
  const [folder, setFolder] = useState<"all" | MediaFolder>("all");
  const [query, setQuery] = useState("");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>(defaultFolder);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingAsset, setEditingAsset] = useState<MediaAsset | null>(null);
  const uploadQueue = useMediaUploadQueue(
    token,
    showToast,
    (asset) => setAssets((prev) => {
      if (asset.contentHash && prev.some((a) => a.contentHash === asset.contentHash)) return prev;
      return [asset, ...prev.filter((a) => a.id !== asset.id)];
    }),
    () => ({ title: uploadTitle, alt: uploadAlt, credit: "", folder: uploadFolder })
  );

  useEffect(() => {
    if (initialAssets) setAssets(initialAssets);
  }, [initialAssets]);

  useEffect(() => {
    if (!open || !token) return;
    fetch("/api/admin/media", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: any) => {
        if (json?.mediaAssets) setAssets(json.mediaAssets);
      })
      .catch(() => {});
  }, [open, token]);

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (folder !== "all" && a.folder !== folder) return false;
      if (query.trim()) {
        return assetSearchText(a).includes(query.trim().toLowerCase());
      }
      return true;
    });
  }, [assets, folder, query]);

  if (!open) return null;

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    void uploadQueue.start(files);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="cms2-modal w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="cms2-modal-header">
          <div className="flex items-center gap-2">
            <FolderOpen size={17} className="text-[#0f6b7a]" />
            <h3 className="cms2-modal-title">Select From Media Library</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cms2-modal-close"
            aria-label="Close Media Picker"
          >
            <X size={16} />
          </button>
        </div>

        <div className="cms2-modal-body p-4 space-y-3 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search image title, alt text, credit..."
                className="cms2-input pl-8 pr-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {FOLDERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolder(f.id)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${
                    folder === f.id
                      ? "bg-[#0f6b7a] text-white border-[#0f6b7a]"
                      : "cms2-border text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t pt-2">
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="New image title (optional)"
              className="cms2-input text-sm flex-1 min-w-[150px]"
            />
            <input
              type="text"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="Alt text (accessibility/SEO)"
              className="cms2-input text-sm flex-1 min-w-[150px]"
            />
            <select
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as MediaFolder)}
              className="cms2-input text-sm px-2.5 py-1.5"
            >
              {FOLDERS.filter((f) => f.id !== "all").map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <label className="cms2-btn cms2-btn-primary cms2-btn-sm cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Upload size={13} />
              <span>{uploadQueue.uploading ? `Uploading… ${uploadQueue.overall}%` : "Upload & Add"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>
          {uploadQueue.queueList()}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filtered.length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs text-slate-500">
                No media assets match your filter. Upload a new PNG/JPG/WEBP above.
              </div>
            ) : (
              filtered.map((asset) => (
                <div
                  key={asset.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelect(asset);
                    onClose();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(asset);
                      onClose();
                    }
                  }}
                  className={`group text-left rounded-lg border bg-white transition overflow-hidden flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b7a] ${selectedIds.has(asset.id) ? "border-[#0f6b7a] ring-1 ring-[#0f6b7a] bg-[#e3f2f4]" : "cms2-border"}`}
                >
                  <div className="relative aspect-[16/9] w-full shrink-0 bg-slate-100 overflow-hidden">
                    <MediaThumb
                      asset={asset}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    {onSelectMany && (
                      <label
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-2 left-2 z-20 inline-flex items-center gap-1 rounded bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-700 shadow-sm cursor-pointer border cms2-border"
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.has(asset.id)}
                          onChange={() => toggleSelected(asset.id)}
                        />
                        Add
                      </label>
                    )}
                    <button
                      type="button"
                      aria-label="Edit image"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingAsset(asset);
                      }}
                      className="absolute top-2 right-2 z-20 p-1.5 rounded bg-white/90 text-slate-700 shadow-sm hover:text-[#0f6b7a]"
                    >
                      <ImagePlus size={12} />
                    </button>
                  </div>
                  <div className="p-2 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-900 truncate">{asset.title}</p>
                    <p className="text-[10px] font-mono text-slate-500 uppercase truncate">
                      {asset.folder} · {asset.storage}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">{formatAssetMeta(asset)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          {onSelectMany && selectedIds.size > 0 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <span className="text-xs font-semibold text-slate-700">{selectedIds.size} image(s) selected</span>
              <button
                type="button"
                onClick={() => {
                  const picked = assets.filter((a) => selectedIds.has(a.id));
                  onSelectMany(picked);
                  setSelectedIds(new Set());
                  onClose();
                }}
                className="cms2-btn cms2-btn-primary cms2-btn-sm"
              >
                Insert {selectedIds.size} selected image(s)
              </button>
            </div>
          )}
        </div>
        {editingAsset && token && (
          <ImageEditorStudio
            src={editingAsset.originalUrl || editingAsset.url}
            assetId={editingAsset.id}
            title={editingAsset.title}
            altText={editingAsset.altText}
            caption={editingAsset.caption}
            credit={editingAsset.credit}
            description={editingAsset.description}
            folder={editingAsset.folder}
            token={token}
            showToast={showToast}
            onClose={() => setEditingAsset(null)}
            onSaved={(asset) => {
              setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
              setEditingAsset(null);
            }}
          />
        )}
      </div>
    </div>
  );
}

export function MediaLibraryModule({
  mediaAssets,
  token,
  showToast,
  reload,
}: {
  mediaAssets: MediaAsset[];
  token: string;
  showToast: (msg: string) => void;
  reload: () => Promise<void>;
}) {
  const [folder, setFolder] = useState<"all" | MediaFolder>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "image" | "video" | "file">("all");
  const [query, setQuery] = useState("");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCredit, setUploadCredit] = useState("NationPath Photo Desk");
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>("news");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCredit, setEditCredit] = useState("");
  const [editFolder, setEditFolder] = useState<MediaFolder>("general");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [pendingDeleteAssets, setPendingDeleteAssets] = useState<MediaAsset[] | null>(null);
  const [deletingAssets, setDeletingAssets] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingImageAsset, setEditingImageAsset] = useState<MediaAsset | null>(null);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [moveFolder, setMoveFolder] = useState<MediaFolder>("news");
  const [moveFolderOpen, setMoveFolderOpen] = useState(false);
  const uploadFileInput = useRef<HTMLInputElement>(null);

  const uploadQueue = useMediaUploadQueue(
    token,
    showToast,
    () => {
      void reload();
    },
    () => ({ title: uploadTitle, alt: uploadAlt, credit: uploadCredit, folder: uploadFolder })
  );

  const [stockProvider, setStockProvider] = useState<"unsplash" | "pexels">("unsplash");
  const [stockQuery, setStockQuery] = useState("");
  const [stockFolder, setStockFolder] = useState<MediaFolder>("news");
  const [stockSearching, setStockSearching] = useState(false);
  const [stockResults, setStockResults] = useState<StockImageSearchResult[]>([]);
  const [importingStockId, setImportingStockId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return mediaAssets.filter((a) => {
      if (folder !== "all" && a.folder !== folder) return false;
      if (typeFilter !== "all") {
        const mime = (a.mimeType || "").toLowerCase();
        if (typeFilter === "image" && !mime.startsWith("image/")) return false;
        if (typeFilter === "video" && !mime.startsWith("video/")) return false;
        if (typeFilter === "file" && !(mime.startsWith("image/") || mime.startsWith("video/"))) return false;
      }
      if (query.trim()) {
        return assetSearchText(a).includes(query.trim().toLowerCase());
      }
      return true;
    });
  }, [mediaAssets, folder, typeFilter, query]);

  const handleStockSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stockQuery.trim().length < 2) {
      showToast("Enter at least 2 characters to search stock photos.");
      return;
    }
    setStockSearching(true);
    try {
      const res = await fetch(
        `/api/admin/media/stock-search?provider=${encodeURIComponent(stockProvider)}&q=${encodeURIComponent(stockQuery.trim())}&perPage=9`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const json: any = await res.json();
      if (res.ok) {
        setStockResults(json.results || []);
        if (!json.results?.length) showToast("No stock visuals found for this query.");
      } else {
        showToast(json.error || "Stock photo search failed.");
      }
    } catch {
      showToast("Network error searching stock photos.");
    } finally {
      setStockSearching(false);
    }
  };

  const handleImportStock = async (item: StockImageSearchResult) => {
    setImportingStockId(item.id);
    try {
      const res = await fetch("/api/admin/media/import-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          imageUrl: item.fullUrl || item.thumbUrl,
          title: item.title,
          altText: item.altText,
          credit: item.credit,
          folder: stockFolder,
        }),
      });
      const json: any = await res.json();
      if (res.ok && json.asset) {
        showToast(`Imported "${json.asset.title}" (${json.asset.storage === "r2" ? "R2 CDN" : json.asset.storage}).`);
        await reload();
      } else {
        showToast(json.error || "Failed to import stock image.");
      }
    } catch {
      showToast("Network error importing stock image.");
    } finally {
      setImportingStockId(null);
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    void uploadQueue.start(files).then(() => {
      setUploadTitle("");
      setUploadAlt("");
    });
  };

  const handleDrop = (acceptedFiles: File[]) => {
    void uploadQueue.start(acceptedFiles).then(() => {
      setUploadTitle("");
      setUploadAlt("");
    });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleReplaceFile = async (asset: MediaAsset, file: File) => {
    try {
      const dataUrl = await prepareImageDataUrl(file);
      const dims = await probeImageDimensions(dataUrl);
      const res = await fetch(`/api/admin/media/${asset.id}/replace`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dataUrl, width: dims?.width, height: dims?.height }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(`Asset replaced. ${json.referencesReplaced || 0} article reference(s) updated.`);
        await reload();
      } else {
        showToast(json?.error || "Replace failed.");
      }
    } catch {
      showToast("Could not process the replacement image.");
    }
  };

  const startEdit = (asset: MediaAsset) => {
    setEditingId(asset.id);
    setEditTitle(asset.title);
    setEditAlt(asset.altText);
    setEditCaption(asset.caption || "");
    setEditDescription(asset.description || "");
    setEditCredit(asset.credit);
    setEditFolder(asset.folder);
  };

  const saveEdit = async (id: string) => {
    const res = await fetch(`/api/admin/media/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: editTitle,
        altText: editAlt,
        caption: editCaption,
        description: editDescription,
        credit: editCredit,
        folder: editFolder,
      }),
    });
    if (res.ok) {
      setEditingId(null);
      showToast("Asset metadata updated.");
      await reload();
    } else {
      showToast("Failed to update asset metadata.");
    }
  };

  const deleteAsset = (asset: MediaAsset) => {
    setDeleteError(null);
    setPendingDeleteAssets([asset]);
  };

  const confirmDeleteAssets = async () => {
    const targets = pendingDeleteAssets;
    if (!targets?.length || deletingAssets) return;
    setDeletingAssets(true);
    setDeleteError(null);
    let deleted = 0;
    const kept: string[] = [];
    for (const asset of targets) {
      try {
        const res = await fetch(`/api/admin/media/${asset.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        const json: any = await res.json().catch(() => ({}));
        if (res.ok) deleted += 1;
        else kept.push(json?.error || `"${asset.title}" could not be deleted.`);
      } catch {
        kept.push(`"${asset.title}" could not be deleted (network error).`);
      }
    }
    setDeletingAssets(false);
    await reload();
    if (kept.length === targets.length && targets.length === 1) {
      setDeleteError(kept[0]);
      return;
    }
    setPendingDeleteAssets(null);
    setSelectedIds(new Set());
    if (kept.length) {
      showToast(`Deleted ${deleted} asset(s). ${kept.length} kept — ${kept[0]}`);
    } else {
      showToast(deleted === 1 ? "Asset deleted. The R2 object was removed where applicable." : `Deleted ${deleted} asset(s).`);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllShown = () => setSelectedIds(new Set(filtered.map((a) => a.id)));
  const clearSelection = () => setSelectedIds(new Set());

  const deleteSelected = () => {
    const ids = [...selectedIds];
    if (!ids.length || bulkDeleting) return;
    const targets = mediaAssets.filter((a) => ids.includes(a.id));
    if (!targets.length) return;
    setDeleteError(null);
    setPendingDeleteAssets(targets);
  };

  const copyUrl = (asset: MediaAsset) => {
    navigator.clipboard?.writeText(asset.url).catch(() => {});
    setCopiedId(asset.id);
    showToast("Asset URL copied to clipboard.");
    setTimeout(() => setCopiedId(null), 1500);
  };

  const clearFilters = () => {
    setQuery("");
    setFolder("all");
    setTypeFilter("all");
  };

  const openFilePicker = () => {
    uploadFileInput.current?.click();
  };

  const savePreviewTitle = async () => {
    if (!previewAsset) return;
    const res = await fetch(`/api/admin/media/${previewAsset.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title: draftTitle }),
    });
    if (res.ok) {
      setPreviewAsset((prev) => (prev ? { ...prev, title: draftTitle } : null));
      setEditingDraftId(null);
      showToast("Title updated.");
      await reload();
    } else {
      showToast("Failed to update title.");
    }
  };

  const moveToFolder = async () => {
    const targets = [...selectedIds]
      .map((id) => mediaAssets.find((a) => a.id === id))
      .filter((a): a is MediaAsset => Boolean(a));
    if (!targets.length) return;
    setBulkDeleting(true);
    try {
      await Promise.all(
        targets.map((asset) =>
          fetch(`/api/admin/media/${asset.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ folder: moveFolder }),
          })
        )
      );
      showToast(`Moved ${targets.length} asset(s) to ${moveFolder}.`);
    } catch {
      showToast("Failed to move assets.");
    } finally {
      setBulkDeleting(false);
      setMoveFolderOpen(false);
      setSelectedIds(new Set());
      setBulkMode(false);
      await reload();
    }
  };

  const openPreview = (asset: MediaAsset) => {
    setDraftTitle(asset.title);
    setEditingDraftId(null);
    setPreviewAsset(asset);
  };
  const closePreview = () => setPreviewAsset(null);

  const fileIcon = (mime: string) => {
    if (mime.startsWith("image/")) return <FileImage size={14} className="text-slate-500" />;
    if (mime.startsWith("video/")) return <FileVideo size={14} className="text-red-500" />;
    return <FileText size={14} className="text-slate-500" />;
  };

  const storageLabel = (asset: MediaAsset) => (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
      asset.storage === "r2" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"
    } border border-solid`}>
      {asset.storage === "r2" ? "R2 CDN" : asset.storage}
    </span>
  );

  const assetCard = (asset: MediaAsset) => {
    const isEditing = editingId === asset.id;
    const selected = selectedIds.has(asset.id);
    const mime = (asset.mimeType || "").toLowerCase();
    const isImage = mime.startsWith("image/");
    return (
      <div key={asset.id} className={`cms2-card overflow-hidden flex flex-col ${selected ? "ring-2 ring-[#dc2626]" : ""}`}>
        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden group cursor-pointer">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (bulkMode) toggleSelect(asset.id);
              else openPreview(asset);
            }}
            className="block w-full h-full"
          >
            {isImage ? (
              <img
                src={mediaProxyUrl(asset.url)}
                alt={asset.altText || asset.title}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                {fileIcon(asset.mimeType)}
              </div>
            )}
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white font-mono text-[10px] uppercase">
              {isImage ? "Image" : mime.startsWith("video/") ? "Video" : "File"}
            </span>
            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-white/95 border border-slate-200 text-slate-800 font-mono text-[10px] uppercase">
              {asset.storage === "r2" ? "R2 CDN" : asset.storage}
            </span>
            {bulkMode && (
              <label className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md bg-white/95 border border-slate-300 px-2 py-1 text-[10px] font-semibold text-slate-700 shadow-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleSelect(asset.id)}
                  aria-label={`Select ${asset.title} for bulk delete`}
                />
                Select
              </label>
            )}
            {!bulkMode && (
              <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); openPreview(asset); }}
                  className="cms2-action-btn view"
                  aria-label="Preview asset"
                >
                  <Eye size={14} />
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); copyUrl(asset); }}
                  className="cms2-action-btn view"
                  aria-label="Download asset"
                >
                  <Download size={14} />
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); deleteAsset(asset); }}
                  className="cms2-action-btn delete"
                  aria-label="Delete media asset"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </button>
        </div>

        <div className="p-3 flex-1 flex flex-col gap-2">
          {isEditing ? (
            <div className="space-y-2 text-sm">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Title"
                className="cms2-input"
              />
              <input
                type="text"
                value={editAlt}
                onChange={(e) => setEditAlt(e.target.value)}
                placeholder="Alt Text"
                className="cms2-input"
              />
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="Caption"
                className="cms2-input"
              />
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Description"
                className="cms2-input"
              />
              <input
                type="text"
                value={editCredit}
                onChange={(e) => setEditCredit(e.target.value)}
                placeholder="Credit"
                className="cms2-input"
              />
              <select
                value={editFolder}
                onChange={(e) => setEditFolder(e.target.value as MediaFolder)}
                className="cms2-input bg-slate-50"
              >
                {FOLDERS.filter((f) => f.id !== "all").map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
              <div className="cms2-actions pt-1">
                <button
                  type="button"
                  onClick={() => saveEdit(asset.id)}
                  className="cms2-btn cms2-btn-primary"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="cms2-btn cms2-btn-outline"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{asset.title}</h3>
                <p className="text-[10px] text-slate-500 line-clamp-1">{formatAssetMeta(asset)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-100">
                <span className={`cms2-badge ${asset.storage === "r2" ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200"}`}>
                  {asset.folder}
                </span>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); startEdit(asset); }}
                    className="cms2-action-btn edit"
                    aria-label="Edit metadata"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setEditingImageAsset(asset); }}
                    className="cms2-action-btn edit"
                    aria-label="Edit image"
                  >
                    <ImagePlus size={12} />
                  </button>
                  <label className="cms2-action-btn view cursor-pointer" aria-label="Replace image">
                    <ImagePlus size={12} className="mr-1" />
                    Replace
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void handleReplaceFile(asset, f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); deleteAsset(asset); }}
                    className="cms2-action-btn delete"
                    aria-label="Delete media asset"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  const mediaRow = (asset: MediaAsset) => {
    const isEditing = editingId === asset.id;
    return (
      <tr key={asset.id} className={`cms2-table-row ${bulkMode && selectedIds.has(asset.id) ? "bg-[#fef2f2]" : ""}`}>
        <td className="w-8">
          {bulkMode ? (
            <input
              type="checkbox"
              checked={selectedIds.has(asset.id)}
              onChange={() => toggleSelect(asset.id)}
              aria-label={`Select ${asset.title}`}
            />
          ) : null}
        </td>
        <td className="w-40">
          <div className="flex items-center gap-2">
            <div className={`w-10 h-10 rounded-md border border-slate-200 bg-slate-50 flex-shrink-0 flex items-center justify-center`}>
              {fileIcon(asset.mimeType)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{asset.title}</p>
              <p className="text-[10px] text-slate-500 truncate">{describeImageSource(asset.url).filename}</p>
            </div>
          </div>
        </td>
        <td className="w-24">
          <p className="text-xs text-slate-600">{asset.folder}</p>
          {storageLabel(asset)}
        </td>
        <td className="w-24">
          <p className="text-xs text-slate-600">{formatAssetMeta(asset)}</p>
        </td>
        <td className="w-32">
          <p className="text-xs text-slate-600">{new Date(asset.createdAt).toLocaleDateString("en-IN")}</p>
        </td>
        <td className="text-right">
          <div className="cms2-actions">
            <button
              type="button"
              onClick={() => openPreview(asset)}
              className="cms2-action-btn view"
              aria-label="Preview"
            >
              <Eye size={12} />
            </button>
            <button
              type="button"
              onClick={() => copyUrl(asset)}
              className="cms2-action-btn view"
              aria-label="Copy URL"
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              onClick={() => startEdit(asset)}
              className="cms2-action-btn edit"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => deleteAsset(asset)}
              className="cms2-action-btn delete"
              aria-label="Delete"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  const stockSection = (
    <section className="cms2-card p-4 space-y-3">
      <div className="cms2-flex-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">Stock Image Search (Unsplash &amp; Pexels)</h3>
          <p className="text-xs text-slate-500">
            Search editorial photography and import straight into R2 CDN / Supabase / Media Library with photographer attribution.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setStockProvider("unsplash")}
            className={`px-3 py-1 rounded-md ${stockProvider === "unsplash" ? "bg-[#0f6b7a] text-white border-[#0f6b7a]" : "text-slate-600 hover:bg-slate-100"}`}
          >
            Unsplash
          </button>
          <button
            type="button"
            onClick={() => setStockProvider("pexels")}
            className={`px-3 py-1 rounded-md ${stockProvider === "pexels" ? "bg-[#0f6b7a] text-white border-[#0f6b7a]" : "text-slate-600 hover:bg-slate-100"}`}
          >
            Pexels
          </button>
        </div>
      </div>

      <form onSubmit={handleStockSearch} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input
          type="text"
          value={stockQuery}
          onChange={(e) => setStockQuery(e.target.value)}
          placeholder="e.g. Parliament New Delhi, ISRO rocket, solar farm..."
          className="cms2-input sm:col-span-2 text-sm"
        />
        <select
          value={stockFolder}
          onChange={(e) => setStockFolder(e.target.value as MediaFolder)}
          className="cms2-input text-sm px-2.5"
        >
          {FOLDERS.filter((f) => f.id !== "all").map((f) => (
            <option key={f.id} value={f.id}>Import to: {f.label}</option>
          ))}
        </select>
        <button
          type="submit"
          disabled={stockSearching}
          className="cms2-btn cms2-btn-primary disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
        >
          <Search size={13} />
          <span>{stockSearching ? "Searching..." : `Search ${stockProvider === "unsplash" ? "Unsplash" : "Pexels"}`}</span>
        </button>
      </form>

      {stockResults.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {stockResults.map((item) => (
            <div key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-200 overflow-hidden relative">
                <img src={item.thumbUrl} alt={item.altText} className="w-full h-full object-cover" />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white font-mono text-[10px] uppercase">
                  {item.provider}
                </span>
              </div>
              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 line-clamp-1">{item.title}</p>
                  <p className="text-[10px] text-slate-500 truncate">{item.credit}</p>
                </div>
                <button
                  type="button"
                  disabled={importingStockId === item.id}
                  onClick={() => handleImportStock(item)}
                  className="w-full py-1.5 px-3 rounded-md bg-[#0f6b7a] text-white text-xs font-semibold hover:bg-[#0d5a68] disabled:opacity-50"
                >
                  {importingStockId === item.id ? "Importing..." : "Import to Library"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="cms2 space-y-6">
      {/* SECTION 1 — HEADER BAR */}
      <section className="cms2-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ImagePlus size={18} className="text-[#0f6b7a]" />
            <h2 className="text-lg font-bold tracking-tight">Media Library</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Centralized visual asset repository synced across Article Studio, Poster Studio, Stories, and Ad Campaigns. Powered by R2 CDN.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openFilePicker}
            className="cms2-btn cms2-btn-primary"
            disabled={uploadQueue.uploading}
          >
            <Upload size={14} />
            <span>{uploadQueue.uploading ? `Uploading… ${uploadQueue.overall}%` : "Upload"}</span>
          </button>
          <div className="flex items-center gap-1 overflow-hidden rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-md ${viewMode === "grid" ? "bg-[#0f6b7a] text-white" : "cms2-border text-slate-600 hover:bg-slate-100"}`}
              aria-label="Grid view"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`p-1.5 rounded-md ${viewMode === "list" ? "bg-[#0f6b7a] text-white" : "cms2-border text-slate-600 hover:bg-slate-100"}`}
              aria-label="List view"
            >
              <List size={14} />
            </button>
          </div>
          <input type="file" ref={uploadFileInput} accept="image/*" multiple onChange={handleUploadFile} className="hidden" />
        </div>
      </section>

      {/* SECTION 2 — UPLOAD AREA */}
      <section className="cms2-card p-4 space-y-3">
        <div
          className={`cms2-upload-zone ${uploadQueue.uploading ? "bg-[#0f6b7a]/40 border-[#0f6b7a] text-[#0f6b7a]" : "border-slate-200 bg-slate-50/50 text-slate-600 hover:border-[#0f6b7a] hover:bg-[#e3f2f4]"}`}
          onDragOver={handleDragOver}
          onDrop={(e) => {
            e.preventDefault();
            const files = Array.from(e.dataTransfer.files || []);
            if (files.length) handleDrop(files);
          }}
          onClick={openFilePicker}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") openFilePicker();
          }}
        >
          <div className="flex flex-col items-center gap-2">
            <Upload size={24} className={`${uploadQueue.uploading ? "animate-spin" : ""} mb-1`} />
            <span className="text-sm font-semibold">{uploadQueue.uploading ? `Uploading… ${uploadQueue.overall}%` : "Drag & drop images here, or click to browse"}</span>
            <p className="text-[11px] text-slate-500">PNG · JPG · WEBP · uploads stream straight to R2 with real progress</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showToast("From URL upload is a placeholder for the CMS 2.0 media library redesign.");
            }}
            className="cms2-btn cms2-btn-outline cms2-btn-sm"
          >
            From URL
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showToast("Stock image search is a placeholder for the CMS 2.0 media library redesign.");
            }}
            className="cms2-btn cms2-btn-outline cms2-btn-sm"
          >
            Stock images
          </button>
        </div>
        {uploadQueue.queueList()}
      </section>

      {/* SECTION 3 — FILTER TOOLBAR */}
      <section className="cms2-filter-toolbar">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, alt text, credit, caption, folder, filename..."
            className="cms2-input pl-8 pr-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1" aria-label="Folder filter">
          {FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFolder(f.id)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border ${folder === f.id ? "bg-[#0f6b7a] text-white border-[#0f6b7a]" : "cms2-border text-slate-600 hover:bg-slate-100"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1" aria-label="Type filter">
          {TYPE_FILTERS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border ${typeFilter === t.id ? "bg-[#0f6b7a] text-white border-[#0f6b7a]" : "cms2-border text-slate-600 hover:bg-slate-100"}`}
            >
              <t.icon size={12} className="mr-1" />
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={clearFilters} className="cms2-btn cms2-btn-outline cms2-btn-sm">
          Clear filters
        </button>
      </section>

      {/* SECTION 6 — BULK ACTIONS */}
      {bulkMode && selectedIds.size > 0 && (
        <section className="cms2-card p-3 flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">{selectedIds.size} asset(s) selected</span>
          </div>
          <div className="cms2-actions">
            {moveFolderOpen ? (
              <>
                <select
                  value={moveFolder}
                  onChange={(e) => setMoveFolder(e.target.value as MediaFolder)}
                  className="cms2-input text-sm px-2.5 py-1.5 shrink-0"
                >
                  {FOLDERS.filter((f) => f.id !== "all").map((f) => (
                    <option key={f.id} value={f.id}>{f.label}</option>
                  ))}
                </select>
                <button type="button" onClick={moveToFolder} disabled={bulkDeleting} className="cms2-btn cms2-btn-primary cms2-btn-sm disabled:opacity-50">
                  Move
                </button>
                <button type="button" onClick={() => setMoveFolderOpen(false)} className="cms2-btn cms2-btn-outline cms2-btn-sm">
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void deleteSelected()}
                  disabled={bulkDeleting}
                  className="cms2-btn cms2-btn-danger cms2-btn-sm disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 size={13} /> {bulkDeleting ? "Deleting…" : `Delete selected (${selectedIds.size})`}
                </button>
                <button
                  type="button"
                  onClick={() => setMoveFolderOpen(true)}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm inline-flex items-center gap-1.5"
                >
                  <FolderOpen size={13} /> Move to folder
                </button>
                <button
                  type="button"
                  onClick={() => showToast("ZIP download is a placeholder for the CMS 2.0 media library redesign.")}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm inline-flex items-center gap-1.5"
                >
                  Download ZIP
                </button>
              </>
            )}
          </div>
          <button type="button" onClick={clearSelection} className="cms2-btn cms2-btn-outline cms2-btn-sm">
            Clear selection
          </button>
        </section>
      )}

      {/* SECTION 4 — ASSET GRID */}
      <section className="cms2-card overflow-hidden flex flex-col">
        {viewMode === "grid" ? (
          <div className="p-3">
            {filtered.length === 0 ? (
              <div className="p-6 text-center">
                {uploadQueue.uploading ? (
                  <div className="cms2-loading-state">
                    Uploading… {uploadQueue.overall}%
                  </div>
                ) : (
                  <div className="cms2-empty-state">
                    <div className="cms2-empty-icon inline-flex items-center justify-center mx-auto">
                      <Image size={32} className="text-slate-400" />
                    </div>
                    <p className="cms2-empty-title mt-2">No media assets</p>
                    <p className="cms2-empty-desc">Upload your first image</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="cms2-asset-grid p-3">{filtered.map(assetCard)}</div>
            )}
          </div>
        ) : (
          <div className="cms2-table-wrap p-3">
            <table className="cms2-data-table">
              <thead>
                <tr>
                  <th className="w-8">{bulkMode ? <input type="checkbox" onChange={() => selectAllShown()} /> : null}</th>
                  <th>Asset</th>
                  <th>Folder</th>
                  <th>Storage</th>
                  <th>Size · Dim.</th>
                  <th>Uploaded</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                      No media assets match your filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map(mediaRow)
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {stockSection}

      {editingImageAsset && (
        <ImageEditorStudio
          src={editingImageAsset.originalUrl || editingImageAsset.url}
          assetId={editingImageAsset.id}
          title={editingImageAsset.title}
          altText={editingImageAsset.altText}
          caption={editingImageAsset.caption}
          credit={editingImageAsset.credit}
          description={editingImageAsset.description}
          folder={editingImageAsset.folder}
          token={token}
          showToast={showToast}
          onClose={() => setEditingImageAsset(null)}
          onSaved={async () => {
            setEditingImageAsset(null);
            await reload();
          }}
        />
      )}

      {/* SECTION 5 — PREVIEW DRAWER */}
      {previewAsset && (
        <div className="cms2-preview-drawer open fixed inset-y-0 right-0 z-[80] flex flex-col" role="dialog" aria-modal="true" aria-label="Asset preview">
          <div className="cms2-modal-header border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Image size={17} className="text-[#0f6b7a]" />
              <h3 className="cms2-modal-title">Asset Preview</h3>
            </div>
            <button
              type="button"
              onClick={closePreview}
              className="cms2-modal-close"
              aria-label="Close preview"
            >
              <X size={16} />
            </button>
          </div>
          <div className="cms2-modal-body p-4 overflow-y-auto flex-1">
            <div className="relative aspect-video bg-slate-100 overflow-hidden rounded-lg mb-3">
              {previewAsset.mimeType.startsWith("image/") ? (
                <img src={mediaProxyUrl(previewAsset.url)} alt={previewAsset.altText || previewAsset.title} className="w-full h-full object-contain" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                  <Play size={48} className="mb-2 opacity-50" />
                  <span>Video preview — open URL to play</span>
                </div>
              )}
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white font-mono text-[10px] uppercase">
                {previewAsset.folder}
              </span>
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-white/95 border border-slate-200 text-slate-800 font-mono text-[10px]">
                {previewAsset.storage === "r2" ? "R2 CDN" : previewAsset.storage}
              </span>
            </div>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Title</p>
                {editingDraftId === previewAsset.id ? (
                  <div className="flex gap-2">
                    <input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="cms2-input flex-1 text-sm"
                      autoFocus
                    />
                    <button type="button" onClick={savePreviewTitle} className="cms2-btn cms2-btn-primary cms2-btn-sm">
                      Save
                    </button>
                    <button type="button" onClick={() => setEditingDraftId(null)} className="cms2-btn cms2-btn-outline cms2-btn-sm">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <p className="text-base font-semibold text-slate-900 break-all">{draftTitle || previewAsset.title}</p>
                    <button
                      type="button"
                      onClick={() => setEditingDraftId(previewAsset.id)}
                      className="cms2-action-btn edit"
                      aria-label="Edit title"
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
              <div className="space-y-1 text-sm text-slate-600">
                <p><span className="font-semibold text-slate-900">Alt text:</span> {previewAsset.altText}</p>
                <p><span className="font-semibold text-slate-900">Credit:</span> {previewAsset.credit}</p>
                {previewAsset.caption && <p><span className="font-semibold text-slate-900">Caption:</span> {previewAsset.caption}</p>}
                <p><span className="font-semibold text-slate-900">Folder:</span> {previewAsset.folder}</p>
                <p><span className="font-semibold text-slate-900">Storage:</span> {storageLabel(previewAsset)}</p>
                <p><span className="font-semibold text-slate-900">Dimensions:</span> {previewAsset.width && previewAsset.height ? `${previewAsset.width} × ${previewAsset.height}` : "—"}</p>
                <p><span className="font-semibold text-slate-900">Size:</span> {previewAsset.sizeBytes ? (previewAsset.sizeBytes > 1024 * 1024 ? `${(previewAsset.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(previewAsset.sizeBytes / 1024))} KB`) : "—"}</p>
                <p><span className="font-semibold text-slate-900">Uploaded:</span> {new Date(previewAsset.createdAt).toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
                {previewAsset.description && <p><span className="font-semibold text-slate-900">Description:</span> {previewAsset.description}</p>}
              </div>
              <div className="space-y-1 border-t border-slate-200 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Asset URL</p>
                <div className="flex gap-1">
                  <input type="text" value={previewAsset.url} readOnly className="cms2-input flex-1 text-[11px] font-mono text-slate-600" />
                  <button
                    type="button"
                    onClick={() => copyUrl(previewAsset)}
                    className="cms2-btn cms2-btn-primary cms2-btn-sm"
                    disabled={copiedId === previewAsset.id}
                  >
                    {copiedId === previewAsset.id ? <Check size={13} /> : <Copy size={13} />}
                    <span className="ml-1">{copiedId === previewAsset.id ? "Copied" : "Copy URL"}</span>
                  </button>
                </div>
                <label className="cms2-btn cms2-btn-outline cms2-btn-sm cursor-pointer inline-flex items-center gap-1.5 mt-2">
                  <ImagePlus size={13} />
                  <span>Replace image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void handleReplaceFile(previewAsset, f);
                    }}
                  />
                </label>
              </div>
              <div className="cms2-actions pt-2 border-t border-slate-200 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDraftId(previewAsset.id)}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                >
                  Edit title
                </button>
                <button
                  type="button"
                  onClick={() => { closePreview(); setEditingId(previewAsset.id); startEdit(previewAsset); }}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                >
                  Edit metadata
                </button>
                <button
                  type="button"
                  onClick={() => { closePreview(); setEditingImageAsset(previewAsset); }}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                >
                  Edit image
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds(new Set([previewAsset.id]));
                    setBulkMode(true);
                    closePreview();
                    showToast("Asset selected for bulk actions.");
                  }}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                >
                  Select
                </button>
                <button
                  type="button"
                  onClick={() => { closePreview(); deleteAsset(previewAsset); }}
                  className="cms2-btn cms2-btn-danger cms2-btn-sm"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {pendingDeleteAssets && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Confirm media deletion">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-red-50 text-red-600">
                <Trash2 size={16} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Delete {pendingDeleteAssets.length === 1 ? "this media asset" : `${pendingDeleteAssets.length} media assets`}?
                </h3>
                <p className="text-[11px] text-slate-500">This cannot be undone.</p>
              </div>
            </div>
            <div className="px-5 py-3 space-y-2 text-xs text-slate-600">
              <p>
                {pendingDeleteAssets.some((a) => a.storage === "r2")
                  ? "R2 assets: the actual object(s) will be permanently deleted from the nationpath-media bucket, then the Media Library record is removed. Non-R2 assets only lose their Media Library record."
                  : "These are not R2 objects; only their Media Library records will be removed."}{" "}
                Media still referenced by published, draft or pending articles (or other CMS content) is blocked by the server and kept.
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {pendingDeleteAssets.map((asset) => {
                  const info = describeImageSource(asset.url);
                  return (
                    <div key={asset.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
                      <img src={mediaProxyUrl(asset.url)} alt={asset.altText || asset.title} className="w-16 h-10 object-cover rounded bg-slate-100 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-slate-800 truncate">{asset.title}</p>
                        <p className="text-[11px] text-slate-500 truncate" title={asset.url}>
                          {info.filename}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {asset.folder} · {asset.storage} · {formatAssetMeta(asset)}
                        </p>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${info.isR2 ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-amber-100 text-amber-800 border-amber-200"}`}>
                        {info.isR2 ? "R2" : "Local/default"}
                      </span>
                    </div>
                  );
                })}
              </div>
              {deleteError && (
                <p className="rounded-lg bg-red-50 border border-red-200 text-red-700 px-3 py-2 font-semibold">{deleteError}</p>
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingAssets}
                onClick={() => {
                  setPendingDeleteAssets(null);
                  setDeleteError(null);
                }}
                className="cms2-btn cms2-btn-outline disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAssets}
                onClick={() => void confirmDeleteAssets()}
                className="cms2-btn cms2-btn-danger disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Trash2 size={13} /> {deletingAssets ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
