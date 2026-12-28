import React, { useCallback, useEffect, useState } from "react";
import { Eye, ExternalLink, FolderOpen, Image, ImagePlus, Loader2, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { describeImageSource, mediaProxyUrl } from "../utils/imageUpload";

interface ArticleImagePreviewProps {
  image: string;
  altText: string;
  credit: string;
  caption: string;
  onChangeImage: (url: string) => void;
  onChangeAltText: (text: string) => void;
  onChangeCaption: (text: string) => void;
  onChangeCredit: (text: string) => void;
  onRemove: () => void;
  onOpenMediaLibrary: () => void;
  token: string;
  showToast: (msg: string) => void;
}

const KILOBYTE = 1024;

function formatFileSize(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes > KILOBYTE * KILOBYTE) return `${(bytes / (KILOBYTE * KILOBYTE)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / KILOBYTE))} KB`;
}

export function ArticleImagePreview({
  image,
  altText,
  credit,
  caption,
  onChangeImage,
  onChangeAltText,
  onChangeCaption,
  onChangeCredit,
  onRemove,
  onOpenMediaLibrary,
  token,
  showToast,
}: ArticleImagePreviewProps) {
  const [src, setSrc] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [fileInfo, setFileInfo] = useState<{ filename: string; dimensions: string; size: string } | null>(null);

  const proxySrc = mediaProxyUrl(image);

  // Reset derived state when the source URL changes.
  useEffect(() => {
    let cancelled = false;
    if (!proxySrc) {
      setSrc("");
      setLoading(false);
      setError(false);
      setFileInfo(null);
      return;
    }
    setSrc("");
    setLoading(true);
    setError(false);
    setFileInfo(null);

    const img = new (window as any).Image();
    img.onload = () => {
      if (cancelled) return;
      cancelled = true;
      setSrc(proxySrc);
      setLoading(false);
      setError(false);
      const info = describeImageSource(image);
      setFileInfo({
        filename: info.filename,
        dimensions: info.isR2 && image ? `${img.naturalWidth || 0} × ${img.naturalHeight || 0}` : "—",
        size: "—",
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      cancelled = true;
      setSrc("");
      setLoading(false);
      setError(true);
    };
    img.src = proxySrc;

    return () => {
      cancelled = true;
    };
  }, [proxySrc, image]);

  const handleLoad = useCallback(() => {
    setLoading(false);
    setError(false);
    setSrc(proxySrc);
  }, [proxySrc]);

  const handleError = useCallback(() => {
    setLoading(false);
    setError(true);
    setSrc("");
  }, []);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!token) {
      showToast("Sign in with editorial/admin role to upload.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      try {
        setLoading(true);
        setError(false);
        const res = await fetch("/api/admin/media/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ dataUrl: reader.result, folder: "news", title: file.name }),
        });
        const json = await res.json();
        if (res.ok && json.url) {
          const proxied = mediaProxyUrl(json.url);
          onChangeImage(proxied);
          setSrc(proxied);
          setError(false);
          setLoading(false);
          const info = describeImageSource(json.url);
          setFileInfo({ filename: info.filename, dimensions: "—", size: formatFileSize(json.sizeBytes) });
          showToast(`Uploaded to Media Library (${json.storage}).`);
        } else {
          setError(true);
          setLoading(false);
          showToast(json.error || "Upload failed.");
        }
      } catch {
        setError(true);
        setLoading(false);
        showToast("Upload failed.");
      }
    };
    reader.onerror = () => {
      setError(true);
      setLoading(false);
      showToast("Could not read the selected image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleRetry = () => {
    if (!proxySrc) return;
    setLoading(true);
    setError(false);
    setSrc("");
    // Force a re-load by toggling src.
    const img = new (window as any).Image();
    img.onload = () => {
      setSrc(proxySrc);
      setLoading(false);
      setError(false);
    };
    img.onerror = () => {
      setLoading(false);
      setError(true);
      setSrc("");
    };
    img.src = proxySrc;
  };

  if (!image) {
    return (
      <section className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
          Primary Lead Image & Attribution
        </p>
        <div className="flex flex-wrap gap-2 items-start">
          <label className="px-4 py-12 rounded-xl border-2 border-dashed border-slate-300 bg-white text-center cursor-pointer hover:border-[#0f6b7a] hover:bg-[#e3f2f4] transition inline-flex items-center gap-2 flex-col">
            <Upload size={20} className="text-slate-400" />
            <span className="text-sm font-semibold text-slate-600">Upload lead image</span>
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={onOpenMediaLibrary}
            className="px-3 py-2 rounded-lg border border-[var(--admin-primary)] text-[var(--admin-primary)] bg-white font-semibold inline-flex items-center gap-1"
          >
            <FolderOpen size={13} /> Media Library
          </button>
          </div>
      </section>
    );
  }

  return (
    <section className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
      <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
        Primary Lead Image & Attribution
      </p>

      {/* Preview card */}
      <div className="relative w-full aspect-[16/9] min-h-[200px] max-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/80 z-10">
            <Loader2 size={24} className="animate-spin text-[#0f6b7a]" />
            <span className="text-[11px] text-slate-500">Loading image…</span>
          </div>
        )}
        {error && !src && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-red-50 z-10 p-4 text-center">
            <Image size={32} className="text-red-400" />
            <p className="text-sm text-red-700 font-medium">Image failed to load</p>
            <button
              type="button"
              onClick={handleRetry}
              className="px-3 py-1.5 rounded-md bg-white border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}
        {src && (
          <img
            src={src}
            alt={altText || "Lead image"}
            className="w-full h-full object-cover"
            onLoad={handleLoad}
            onError={handleError}
          />
        )}
        {!loading && !error && !src && image && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-8 text-center">
            <ImagePlus size={24} className="text-slate-400" />
            <span className="text-[11px] text-slate-500">Image not available</span>
          </div>
        )}
        <label
          className="absolute right-3 top-3 p-2 rounded-lg bg-white/90 border border-slate-200 cursor-pointer hover:bg-[#0f6b7a] hover:text-white transition z-20"
          aria-label="Replace image"
        >
          <Upload size={14} className="text-slate-600" />
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
        </label>
      </div>

      {/* Image info bar */}
      {fileInfo && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 rounded-lg p-2 border border-slate-100">
          <span className="font-semibold text-slate-800">File:</span> <span className="truncate">{fileInfo.filename}</span>
          <span className="font-semibold text-slate-800">Dimensions:</span> <span>{fileInfo.dimensions}</span>
          <span className="font-semibold text-slate-800">Size:</span> <span>{fileInfo.size}</span>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            if (src) window.open(src, "_blank", "noopener,noreferrer");
          }}
          disabled={!src}
          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
          aria-label="Open full size"
        >
          <ExternalLink size={13} />
          <span>Open Full Size</span>
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="px-3 py-2 rounded-lg border border-red-200 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1.5"
          aria-label="Remove image"
        >
          <Trash2 size={13} />
          <span>Remove</span>
        </button>
      </div>

      {/* Attribution fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          value={altText}
          onChange={(e) => onChangeAltText(e.target.value)}
          placeholder="Image Alt Text (SEO & Accessibility)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={credit}
          onChange={(e) => onChangeCredit(e.target.value)}
          placeholder="Photo Credit (e.g. PTI / Bureau Photo)"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        />
      </div>
      <input
        type="text"
        value={caption}
        onChange={(e) => onChangeCaption(e.target.value)}
        placeholder="Image Caption (e.g. MT ORIS SOFI near Romanian coast)"
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
      />
    </section>
  );
}
