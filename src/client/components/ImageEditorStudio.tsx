import { useEffect, useRef, useState } from "react";
import type { MediaAsset } from "../../shared/types";
import { uploadMediaWithProgress } from "../utils/imageUpload";

type AspectPreset = "free" | "16:9" | "4:3" | "3:2" | "1:1" | "21:9";
type WmPosition = "bottom-right" | "bottom-left" | "top-right" | "top-left" | "center";

// Official NationPath brand crest already shipped with the app (the same
// asset used as the PWA/brand icon). Used for watermarking instead of
// drawing recreated text.
const WATERMARK_LOGO_SRC = "/assets/nationpathassets/web-app-manifest-512x512_4bffd6a4.png";

const ASPECTS: { id: AspectPreset; label: string; value: number | null }[] = [
  { id: "free", label: "Free", value: null },
  { id: "16:9", label: "16:9 Lead", value: 16 / 9 },
  { id: "4:3", label: "4:3", value: 4 / 3 },
  { id: "3:2", label: "3:2 Gallery", value: 3 / 2 },
  { id: "1:1", label: "1:1 Square", value: 1 },
  { id: "21:9", label: "21:9 Banner", value: 21 / 9 },
];

export function ImageEditorStudio({
  src,
  assetId,
  title: initialTitle,
  altText: initialAlt,
  caption: initialCaption,
  credit: initialCredit,
  description: initialDescription,
  folder,
  token,
  showToast,
  onClose,
  onSaved,
}: {
  src: string;
  assetId?: string;
  title?: string;
  altText?: string;
  caption?: string;
  credit?: string;
  description?: string;
  folder?: string;
  token: string;
  showToast: (message: string) => void;
  onClose: () => void;
  onSaved: (asset: MediaAsset) => void;
}) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [aspect, setAspect] = useState<AspectPreset>("free");
  const [focal, setFocal] = useState({ x: 50, y: 50 });
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [resizeWidth, setResizeWidth] = useState<string>("original");
  const [wmEnabled, setWmEnabled] = useState(true);
  const [wmPosition, setWmPosition] = useState<WmPosition>("bottom-right");
  const [wmSize, setWmSize] = useState(4);
  const [wmOpacity, setWmOpacity] = useState(0.85);
  const [saveTitle, setSaveTitle] = useState(initialTitle ? `${initialTitle} (edited)` : "");
  const [saveAlt, setSaveAlt] = useState(initialAlt || "");
  const [saveCaption, setSaveCaption] = useState(initialCaption || "");
  const [saveCredit, setSaveCredit] = useState(initialCredit || "");
  const [saveDescription, setSaveDescription] = useState(initialDescription || "");
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef(false);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setImgEl(img);
    img.onerror = () => setLoadError(true);
    img.src = src;
  }, [src]);

  useEffect(() => {
    const logo = new Image();
    logo.crossOrigin = "anonymous";
    logo.onload = () => setLogoImg(logo);
    logo.onerror = () => setLogoImg(null);
    logo.src = WATERMARK_LOGO_SRC;
  }, []);

  const renderToCanvas = (target: HTMLCanvasElement, maxWidth: number): { width: number; height: number } | null => {
    if (!imgEl) return null;
    const w = imgEl.naturalWidth || 1;
    const h = imgEl.naturalHeight || 1;
    const rotated = rotation === 90 || rotation === 270;
    const rw = rotated ? h : w;
    const rh = rotated ? w : h;
    const temp = document.createElement("canvas");
    temp.width = rw;
    temp.height = rh;
    const tctx = temp.getContext("2d");
    if (!tctx) return null;
    tctx.fillStyle = "#ffffff";
    tctx.fillRect(0, 0, rw, rh);
    tctx.translate(rw / 2, rh / 2);
    tctx.rotate((rotation * Math.PI) / 180);
    tctx.drawImage(imgEl, -w / 2, -h / 2);

    const preset = ASPECTS.find((a) => a.id === aspect)?.value ?? null;
    let cropW = rw;
    let cropH = rh;
    if (preset) {
      cropH = rh;
      cropW = rh * preset;
      if (cropW > rw) {
        cropW = rw;
        cropH = rw / preset;
      }
    }
    const centerX = (focal.x / 100) * rw;
    const centerY = (focal.y / 100) * rh;
    const cropX = Math.min(Math.max(0, centerX - cropW / 2), Math.max(0, rw - cropW));
    const cropY = Math.min(Math.max(0, centerY - cropH / 2), Math.max(0, rh - cropH));

    const resizeCap = resizeWidth === "original" ? cropW : Number(resizeWidth);
    const outW = Math.max(1, Math.round(Math.min(cropW, resizeCap, maxWidth)));
    const outH = Math.max(1, Math.round(outW * (cropH / cropW)));
    target.width = outW;
    target.height = outH;
    const ctx = target.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(temp, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    if (wmEnabled) {
      ctx.save();
      ctx.globalAlpha = wmOpacity;
      // Padding scales with the configured watermark size so position and
      // size stay proportional at preview, save, and any output width.
      const pad = Math.max(6, Math.round((outW * wmSize) / 100));
      if (logoImg && logoImg.naturalWidth > 0) {
        const logoW = Math.max(24, Math.round((outW * wmSize) / 100));
        const logoH = Math.round((logoW * (logoImg.naturalHeight || 1)) / (logoImg.naturalWidth || 1));
        let x = outW - pad - logoW;
        let y = outH - pad - logoH;
        if (wmPosition === "center") { x = Math.round((outW - logoW) / 2); y = Math.round((outH - logoH) / 2); }
        else if (wmPosition === "bottom-left") { x = pad; }
        else if (wmPosition === "top-left") { x = pad; y = pad; }
        else if (wmPosition === "top-right") { y = pad; }
        ctx.drawImage(logoImg, x, y, logoW, logoH);
      } else {
        // Fallback only if the brand asset failed to load: previous text mark.
        const fontPx = Math.max(10, Math.round((outW * wmSize) / 100));
        ctx.font = `700 ${fontPx}px Arial, sans-serif`;
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = Math.max(2, fontPx * 0.18);
        ctx.fillStyle = "#ffffff";
        const label = "NationPath";
        ctx.textBaseline = "bottom";
        if (wmPosition === "center") {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, outW / 2, outH / 2);
        } else if (wmPosition === "bottom-left" || wmPosition === "top-left") {
          ctx.textAlign = "left";
          ctx.fillText(label, pad, wmPosition === "top-left" ? pad + fontPx : outH - pad);
        } else {
          ctx.textAlign = "right";
          ctx.fillText(label, outW - pad, wmPosition === "top-right" ? pad + fontPx : outH - pad);
        }
      }
      ctx.restore();
    }
    return { width: outW, height: outH };
  };

  useEffect(() => {
    if (previewRef.current) renderToCanvas(previewRef.current, 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgEl, logoImg, aspect, focal, rotation, resizeWidth, wmEnabled, wmPosition, wmSize, wmOpacity]);

  const handleFocalPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.min(100, Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    setFocal({ x, y });
  };

  const handleSave = async () => {
    if (!saveTitle.trim()) {
      showToast("Image title is required before saving.");
      return;
    }
    const canvas = document.createElement("canvas");
    const dims = renderToCanvas(canvas, resizeWidth === "original" ? 30000 : Number(resizeWidth));
    if (!dims) {
      showToast("Image is still loading. Try again in a moment.");
      return;
    }
    setSaving(true);
    setProgress(0);
    try {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
      const json: any = await uploadMediaWithProgress(
        {
          dataUrl,
          title: saveTitle.trim(),
          altText: saveAlt.trim() || saveTitle.trim(),
          caption: saveCaption.trim() || undefined,
          description: saveDescription.trim() || undefined,
          credit: saveCredit.trim() || undefined,
          width: dims.width,
          height: dims.height,
          folder: folder || "news",
          derivativeOf: assetId,
        },
        token,
        setProgress
      );
      if (json?.asset) {
        showToast(`Edited image saved to Media Library (${json.asset.storage}).`);
        onSaved(json.asset as MediaAsset);
      } else {
        showToast(json?.error || "Save failed.");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
      setProgress(0);
    }
  };

  const inputCls = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs";

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-3" role="dialog" aria-label="Image editor studio">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Image Editor Studio</h3>
            <p className="text-[11px] text-slate-500">
              Edits are non-destructive. <span className="font-semibold">Save Image</span> uploads a brand-new asset; the original is preserved.
            </p>
          </div>
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
            Close
          </button>
        </div>

        {loadError ? (
          <p className="p-6 text-sm text-red-600">Could not load this image for editing (it may be cross-origin protected). The original asset is unchanged.</p>
        ) : (
          <div className="grid md:grid-cols-[1fr_320px] gap-4 p-4">
            <div className="space-y-3">
              <div
                className="relative rounded-xl border border-slate-200 bg-slate-900 overflow-hidden cursor-crosshair touch-none select-none"
                onPointerDown={(e) => {
                  dragRef.current = true;
                  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                  handleFocalPointer(e);
                }}
                onPointerMove={(e) => {
                  if (dragRef.current) handleFocalPointer(e);
                }}
                onPointerUp={() => {
                  dragRef.current = false;
                }}
                title="Drag to reposition the crop (focal point)"
              >
                <canvas ref={previewRef} className="w-full h-auto block" />
                <span
                  className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white bg-red-600/80 pointer-events-none"
                  style={{ left: `${focal.x}%`, top: `${focal.y}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Drag on the image to move the focal point (crop centre): <span className="font-semibold">{focal.x}% {focal.y}%</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Rotate:</span>
                {([0, 90, 180, 270] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRotation(r)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${rotation === r ? "bg-[#163C80] text-white" : "border border-slate-300 bg-white"}`}
                  >
                    {r}°
                  </button>
                ))}
                <span className="text-xs font-semibold text-slate-600 ml-3">Resize width:</span>
                <select value={resizeWidth} onChange={(e) => setResizeWidth(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">
                  <option value="original">Original</option>
                  <option value="1920">1920px</option>
                  <option value="1280">1280px</option>
                  <option value="800">800px</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold text-slate-700 mb-1.5">Aspect ratio (crop)</p>
                <div className="flex flex-wrap gap-1.5">
                  {ASPECTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAspect(a.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${aspect === a.id ? "bg-[#163C80] text-white" : "border border-slate-300 bg-white"}`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input type="checkbox" checked={wmEnabled} onChange={(e) => setWmEnabled(e.target.checked)} />
                  NationPath watermark
                </label>
                {wmEnabled && (
                  <>
                    <select value={wmPosition} onChange={(e) => setWmPosition(e.target.value as WmPosition)} className={inputCls}>
                      <option value="bottom-right">Bottom right</option>
                      <option value="bottom-left">Bottom left</option>
                      <option value="top-right">Top right</option>
                      <option value="top-left">Top left</option>
                      <option value="center">Centre</option>
                    </select>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Size: {wmSize}% of width
                      <input type="range" min={2} max={10} step={0.5} value={wmSize} onChange={(e) => setWmSize(Number(e.target.value))} className="w-full" />
                    </label>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Opacity: {Math.round(wmOpacity * 100)}%
                      <input type="range" min={0.3} max={1} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full" />
                    </label>
                  </>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-slate-700">Save as new media asset</p>
                <input type="text" value={saveTitle} onChange={(e) => setSaveTitle(e.target.value)} placeholder="Image title (required) *" className={inputCls} />
                <input type="text" value={saveAlt} onChange={(e) => setSaveAlt(e.target.value)} placeholder="Alt text" className={inputCls} />
                <input type="text" value={saveCaption} onChange={(e) => setSaveCaption(e.target.value)} placeholder="Caption" className={inputCls} />
                <input type="text" value={saveCredit} onChange={(e) => setSaveCredit(e.target.value)} placeholder="Source / credit" className={inputCls} />
                <input type="text" value={saveDescription} onChange={(e) => setSaveDescription(e.target.value)} placeholder="Description (optional)" className={inputCls} />
                {saving && (
                  <div className="h-2 rounded bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#163C80] transition-all" style={{ width: `${progress}%` }} />
                  </div>
                )}
                <button
                  type="button"
                  disabled={saving || !imgEl || !saveTitle.trim()}
                  onClick={() => void handleSave()}
                  className="w-full px-3 py-2 rounded-lg bg-[#163C80] text-white text-xs font-bold disabled:opacity-50"
                >
                  {saving ? `Saving… ${progress}%` : "Save Image"}
                </button>
                <p className="text-[11px] text-slate-400">Saved as a new JPEG asset in the Media Library. The original image is never overwritten.</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
