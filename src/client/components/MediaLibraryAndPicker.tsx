import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  FolderOpen,
  ImagePlus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { MediaAsset, StockImageSearchResult } from "../../shared/types";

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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read file."));
    };
    reader.onerror = () => reject(new Error("File read error."));
    reader.readAsDataURL(file);
  });
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  token,
  showToast,
  initialAssets,
  defaultFolder = "news",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAsset) => void;
  token: string | null;
  showToast: (msg: string) => void;
  initialAssets?: MediaAsset[];
  defaultFolder?: MediaFolder;
}) {
  const [assets, setAssets] = useState<MediaAsset[]>(initialAssets || []);
  const [folder, setFolder] = useState<"all" | MediaFolder>("all");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>(defaultFolder);

  useEffect(() => {
    if (initialAssets) setAssets(initialAssets);
  }, [initialAssets]);

  useEffect(() => {
    if (!open || !token) return;
    fetch("/api/admin/media", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.mediaAssets) setAssets(json.mediaAssets);
      })
      .catch(() => {});
  }, [open, token]);

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (folder !== "all" && a.folder !== folder) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          a.title.toLowerCase().includes(q) ||
          a.altText.toLowerCase().includes(q) ||
          a.credit.toLowerCase().includes(q) ||
          a.url.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assets, folder, query]);

  if (!open) return null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) {
      if (!token) showToast("Sign in with editorial/admin role to upload.");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          dataUrl,
          title: uploadTitle.trim() || file.name.replace(/\.[^.]+$/, ""),
          altText: uploadAlt.trim() || uploadTitle.trim() || "Editorial visual asset",
          folder: uploadFolder,
        }),
      });
      const json = await res.json();
      if (res.ok && json.asset) {
        setAssets((prev) => [json.asset as MediaAsset, ...prev]);
        setUploadTitle("");
        setUploadAlt("");
        showToast(`Uploaded to Media Library (${json.storage}).`);
      } else {
        showToast(json.error || "Upload failed.");
      }
    } catch {
      showToast("Failed to process image upload.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FolderOpen size={18} className="text-[#163C80]" />
            <h3 className="text-base font-bold text-slate-900">Select From Media Library</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close Media Picker"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search image title, alt text, credit..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {FOLDERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolder(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                    folder === f.id
                      ? "bg-[#163C80] text-white"
                      : "bg-white border border-slate-200 text-slate-600"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="New image title (optional)"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs flex-1 min-w-[150px]"
            />
            <input
              type="text"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="Alt text (accessibility/SEO)"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs flex-1 min-w-[150px]"
            />
            <select
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as MediaFolder)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              {FOLDERS.filter((f) => f.id !== "all").map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <label className="px-3.5 py-1.5 rounded-lg bg-[#EA661B] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Upload size={13} />
              <span>{uploading ? "Uploading..." : "Upload & Add"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {filtered.length === 0 ? (
            <div className="col-span-full py-12 text-center text-xs text-slate-500">
              No media assets match your filter. Upload a new PNG/JPG/WEBP above.
            </div>
          ) : (
            filtered.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => {
                  onSelect(asset);
                  onClose();
                }}
                className="text-left rounded-xl border border-slate-200 bg-white hover:border-[#163C80] transition overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                  <img
                    src={asset.url}
                    alt={asset.altText || asset.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 truncate">{asset.title}</p>
                  <p className="text-[10px] font-mono text-slate-500 uppercase truncate">
                    {asset.folder} · {asset.storage}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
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
  const [query, setQuery] = useState("");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCredit, setUploadCredit] = useState("NationPath Photo Desk");
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>("news");
  const [uploading, setUploading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [editCredit, setEditCredit] = useState("");
  const [editFolder, setEditFolder] = useState<MediaFolder>("general");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [stockProvider, setStockProvider] = useState<"unsplash" | "pexels">("unsplash");
  const [stockQuery, setStockQuery] = useState("");
  const [stockFolder, setStockFolder] = useState<MediaFolder>("news");
  const [stockSearching, setStockSearching] = useState(false);
  const [stockResults, setStockResults] = useState<StockImageSearchResult[]>([]);
  const [importingStockId, setImportingStockId] = useState<string | null>(null);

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
      const json = await res.json();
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
      const json = await res.json();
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

  const filtered = useMemo(() => {
    return mediaAssets.filter((a) => {
      if (folder !== "all" && a.folder !== folder) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          a.title.toLowerCase().includes(q) ||
          a.altText.toLowerCase().includes(q) ||
          a.credit.toLowerCase().includes(q) ||
          a.url.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [mediaAssets, folder, query]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          dataUrl,
          title: uploadTitle.trim() || file.name.replace(/\.[^.]+$/, ""),
          altText: uploadAlt.trim() || uploadTitle.trim() || "Editorial image",
          credit: uploadCredit.trim() || "NationPath Photo Desk",
          folder: uploadFolder,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setUploadTitle("");
        setUploadAlt("");
        showToast(`Asset added to Media Library (${json.storage}).`);
        await reload();
      } else {
        showToast(json.error || "Upload failed.");
      }
    } catch {
      showToast("Could not upload image.");
    } finally {
      setUploading(false);
    }
  };

  const startEdit = (asset: MediaAsset) => {
    setEditingId(asset.id);
    setEditTitle(asset.title);
    setEditAlt(asset.altText);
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

  const deleteAsset = async (id: string) => {
    const res = await fetch(`/api/admin/media/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Asset removed from Media Library.");
      await reload();
    }
  };

  const copyUrl = (asset: MediaAsset) => {
    navigator.clipboard?.writeText(asset.url).catch(() => {});
    setCopiedId(asset.id);
    showToast("Asset URL copied to clipboard.");
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      <section className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ImagePlus size={18} className="text-[var(--admin-primary)]" />
              <h2 className="text-lg font-bold">Newsroom & Creative Media Library ({mediaAssets.length})</h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Centralized asset repository synced across Article Studio, Poster Studio, Stories, and Ad Campaigns.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Showing {filtered.length} of {mediaAssets.length}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <input
            type="text"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            placeholder="Asset Title (e.g. Budget Hall)"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={uploadAlt}
            onChange={(e) => setUploadAlt(e.target.value)}
            placeholder="SEO Alt Text"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={uploadCredit}
            onChange={(e) => setUploadCredit(e.target.value)}
            placeholder="Photo Credit / Source"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <select
            value={uploadFolder}
            onChange={(e) => setUploadFolder(e.target.value as MediaFolder)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            {FOLDERS.filter((f) => f.id !== "all").map((f) => (
              <option key={f.id} value={f.id}>
                Folder: {f.label}
              </option>
            ))}
          </select>
          <label className="rounded-lg bg-[var(--admin-primary)] text-white px-4 py-2 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2 hover:bg-[var(--admin-primary-dark)]">
            <Upload size={14} />
            <span>{uploading ? "Uploading..." : "Upload Image"}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleUploadFile}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FOLDERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFolder(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  folder === f.id
                    ? "bg-[var(--admin-primary)] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, alt, credit..."
              className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs"
            />
          </div>
        </div>
      </section>

      <section className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Stock Image Search (Unsplash &amp; Pexels)
            </h3>
            <p className="text-xs text-slate-500">
              Search editorial photography and import straight into R2 CDN / Supabase / Media Library with photographer attribution.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStockProvider("unsplash")}
              className={`px-3 py-1 rounded-md ${
                stockProvider === "unsplash" ? "bg-[#163C80] text-white" : "text-slate-600"
              }`}
            >
              Unsplash
            </button>
            <button
              type="button"
              onClick={() => setStockProvider("pexels")}
              className={`px-3 py-1 rounded-md ${
                stockProvider === "pexels" ? "bg-[#163C80] text-white" : "text-slate-600"
              }`}
            >
              Pexels
            </button>
          </div>
        </div>

        <form onSubmit={handleStockSearch} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={stockQuery}
            onChange={(e) => setStockQuery(e.target.value)}
            placeholder="e.g. Parliament New Delhi, ISRO rocket, solar farm..."
            className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <select
            value={stockFolder}
            onChange={(e) => setStockFolder(e.target.value as MediaFolder)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            {FOLDERS.filter((f) => f.id !== "all").map((f) => (
              <option key={f.id} value={f.id}>
                Import to: {f.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={stockSearching}
            className="rounded-lg bg-[#EA661B] text-white px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <Search size={13} />
            <span>{stockSearching ? "Searching..." : `Search ${stockProvider === "unsplash" ? "Unsplash" : "Pexels"}`}</span>
          </button>
        </form>

        {stockResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {stockResults.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] bg-slate-200 overflow-hidden relative">
                  <img
                    src={item.thumbUrl}
                    alt={item.altText}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px] uppercase">
                    {item.provider}
                  </span>
                </div>
                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 line-clamp-1">{item.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{item.credit}</p>
                  </div>
                  <button
                    type="button"
                    disabled={importingStockId === item.id}
                    onClick={() => handleImportStock(item)}
                    className="w-full py-1.5 px-3 rounded-lg bg-[#163C80] text-white text-xs font-semibold hover:bg-[#0f295c] disabled:opacity-50"
                  >
                    {importingStockId === item.id ? "Importing..." : "Import to Library"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((asset) => {
          const isEditing = editingId === asset.id;
          return (
            <div key={asset.id} className="admin-card overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                <img
                  src={asset.url}
                  alt={asset.altText || asset.title}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px] uppercase">
                  {asset.folder}
                </span>
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-white/90 text-slate-800 font-mono text-[10px] uppercase">
                  {asset.storage === "r2" ? "R2 CDN" : asset.storage}
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                {isEditing ? (
                  <div className="space-y-2 text-xs">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Title"
                      className="w-full rounded border border-slate-200 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={editAlt}
                      onChange={(e) => setEditAlt(e.target.value)}
                      placeholder="Alt Text"
                      className="w-full rounded border border-slate-200 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={editCredit}
                      onChange={(e) => setEditCredit(e.target.value)}
                      placeholder="Credit"
                      className="w-full rounded border border-slate-200 px-2.5 py-1.5"
                    />
                    <select
                      value={editFolder}
                      onChange={(e) => setEditFolder(e.target.value as MediaFolder)}
                      className="w-full rounded border border-slate-200 px-2.5 py-1.5 bg-slate-50"
                    >
                      {FOLDERS.filter((f) => f.id !== "all").map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(asset.id)}
                        className="flex-1 py-1.5 rounded bg-[var(--admin-primary)] text-white font-semibold"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded border border-slate-200 font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{asset.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">Alt: {asset.altText}</p>
                      <p className="text-[11px] text-slate-500">Credit: {asset.credit}</p>
                    </div>
                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => copyUrl(asset)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:border-[var(--admin-primary)]"
                      >
                        {copiedId === asset.id ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedId === asset.id ? "Copied" : "Copy URL"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(asset)}
                        className="py-1.5 px-2.5 rounded-lg border border-slate-200 text-[11px] font-semibold hover:border-[var(--admin-primary)]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAsset(asset.id)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        aria-label="Delete media asset"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
