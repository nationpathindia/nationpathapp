import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FolderOpen, Layers, Plus, Save, Trash2, Upload } from "lucide-react";
import { useApp } from "../context/AppContext";
import { MediaPickerModal } from "./MediaLibraryAndPicker";
import type { PosterCarouselSlide, PosterDesign } from "../../shared/types";

const DIMENSIONS: Record<PosterDesign["aspectRatio"], { w: number; h: number }> = {
  "1:1": { w: 1080, h: 1080 },
  "4:5": { w: 1080, h: 1350 },
  "9:16": { w: 1080, h: 1920 },
  "16:9": { w: 1200, h: 630 },
};

const BG_COLORS: Record<PosterDesign["bgTheme"], { bg: string; fg: string; muted: string }> = {
  navy: { bg: "#0B1220", fg: "#FFFFFF", muted: "#CBD5E1" },
  crimson: { bg: "#1F0910", fg: "#FFFFFF", muted: "#FECDD3" },
  cosmic: { bg: "#08070D", fg: "#F3F0F8", muted: "#C9A45C" },
  cream: { bg: "#FAF7F1", fg: "#111111", muted: "#5F6368" },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = "";
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, curY);
  return curY + lineHeight;
}

export function PosterStudio() {
  const { data, token, showToast } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedArticleId, setSelectedArticleId] = useState<string>("");
  const [templateType, setTemplateType] = useState<PosterDesign["templateType"]>("breaking");
  const [aspectRatio, setAspectRatio] = useState<PosterDesign["aspectRatio"]>("4:5");
  const [bgTheme, setBgTheme] = useState<PosterDesign["bgTheme"]>("navy");
  const [accentColor, setAccentColor] = useState<string>("#EA661B");
  const [kicker, setKicker] = useState<string>("BREAKING NEWS · NEW DELHI");
  const [headline, setHeadline] = useState<string>(
    "Parliament Opens Winter Legislative Push on Digital Infrastructure & Maritime Reforms"
  );
  const [subtext, setSubtext] = useState<string>(
    "Verified floor updates, timeline & context at www.nationpathindia.com"
  );
  const [imageUrl, setImageUrl] = useState<string>(
    "/src/assets/images/hero_parliament_india_1796214376155.jpg"
  );

  // Carousel Slide Deck state
  const [carouselMode, setCarouselMode] = useState<boolean>(false);
  const [carouselSlides, setCarouselSlides] = useState<PosterCarouselSlide[]>([
    {
      kicker: "SLIDE 1 · HEADLINE",
      headline: "Parliament Opens Winter Legislative Push on Digital Infrastructure",
      subtext: "Verified floor updates & key takeaways from New Delhi.",
      imageUrl: "/src/assets/images/hero_parliament_india_1796214376155.jpg",
    },
    {
      kicker: "SLIDE 2 · WHY IT MATTERS",
      headline: "What Changes for Digital Payments, Ports & Citizens",
      subtext: "Swipe for timeline, statutory details, and market outlook.",
      imageUrl: "/src/assets/images/hero_parliament_india_1796214376155.jpg",
    },
  ]);
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);

  const activeSlide = carouselMode ? carouselSlides[activeSlideIndex] || carouselSlides[0] : null;
  const displayKicker = activeSlide ? activeSlide.kicker : kicker;
  const displayHeadline = activeSlide ? activeSlide.headline : headline;
  const displaySubtext = activeSlide ? activeSlide.subtext : subtext;
  const displayImageUrl = activeSlide ? (activeSlide.imageUrl || imageUrl) : imageUrl;

  const updateCurrentSlide = (patch: Partial<PosterCarouselSlide>) => {
    if (!carouselMode) {
      if (patch.kicker !== undefined) setKicker(patch.kicker);
      if (patch.headline !== undefined) setHeadline(patch.headline);
      if (patch.subtext !== undefined) setSubtext(patch.subtext);
      if (patch.imageUrl !== undefined) setImageUrl(patch.imageUrl);
      return;
    }
    setCarouselSlides((prev) =>
      prev.map((s, idx) => (idx === activeSlideIndex ? { ...s, ...patch } : s))
    );
  };

  const importFromArticle = (articleId: string) => {
    setSelectedArticleId(articleId);
    const art = data?.articles.find((a) => a.id === articleId);
    if (!art) return;
    const catKicker = `${art.breaking ? "BREAKING · " : ""}${(art.category?.name || "NEWS").toUpperCase()}`;
    setKicker(catKicker);
    setHeadline(art.title);
    setSubtext(art.shortBrief || art.excerpt);
    setImageUrl(art.primaryImage || "");

    const builtSlides: PosterCarouselSlide[] = [
      {
        kicker: catKicker,
        headline: art.title,
        subtext: art.shortBrief || art.excerpt,
        imageUrl: art.primaryImage || "",
      },
      ...((art.keyHighlights || []).slice(0, 3).map((hl, i) => ({
        kicker: `KEY POINT 0${i + 1}`,
        headline: hl,
        subtext: art.whyItMatters || art.excerpt,
        imageUrl: art.primaryImage || "",
      }))),
    ];
    if (builtSlides.length >= 2) {
      setCarouselSlides(builtSlides);
      setActiveSlideIndex(0);
    }

    if (art.isAstrology) {
      setTemplateType(carouselMode ? "carousel" : "astro");
      setBgTheme("cosmic");
      setAccentColor("#C9A45C");
    } else if (art.breaking) {
      setTemplateType(carouselMode ? "carousel" : "breaking");
      setBgTheme("navy");
      setAccentColor("#E11D48");
    }
  };

  const drawSlideToCanvas = (
    canvas: HTMLCanvasElement,
    slideData: { kicker: string; headline: string; subtext: string; imageUrl?: string },
    slideMeta?: { index: number; total: number }
  ): Promise<void> => {
    return new Promise((resolve) => {
      const dim = DIMENSIONS[aspectRatio];
      canvas.width = dim.w;
      canvas.height = dim.h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve();
        return;
      }

      const theme = BG_COLORS[bgTheme];

      const renderPoster = (img?: HTMLImageElement) => {
        ctx.fillStyle = theme.bg;
        ctx.fillRect(0, 0, dim.w, dim.h);

        if (img) {
          const scale = Math.max(dim.w / img.width, (dim.h * 0.62) / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (dim.w - dw) / 2, 0, dw, dh);
          const grad = ctx.createLinearGradient(0, dim.h * 0.2, 0, dim.h * 0.72);
          grad.addColorStop(0, "rgba(0,0,0,0.15)");
          grad.addColorStop(1, theme.bg);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, dim.w, dim.h * 0.72);
        }

        const pad = Math.round(dim.w * 0.065);
        ctx.fillStyle = accentColor;
        ctx.fillRect(pad, pad, 90, 6);

        ctx.fillStyle = bgTheme === "cream" ? "#163C80" : "#FFFFFF";
        ctx.font = `700 ${Math.round(dim.w * 0.024)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText("NATION PATH INDIA", pad, pad + 38);

        if (slideMeta && slideMeta.total > 1) {
          ctx.fillStyle = accentColor;
          ctx.font = `700 ${Math.round(dim.w * 0.022)}px "JetBrains Mono", monospace`;
          const badgeText = `${slideMeta.index + 1} / ${slideMeta.total}`;
          const textWidth = ctx.measureText(badgeText).width;
          ctx.fillText(badgeText, dim.w - pad - textWidth, pad + 38);
        }

        const textStartY = img
          ? Math.round(dim.h * (aspectRatio === "16:9" ? 0.38 : aspectRatio === "4:5" ? 0.54 : 0.52))
          : Math.round(dim.h * 0.25);

        ctx.fillStyle = accentColor;
        ctx.font = `700 ${Math.round(dim.w * 0.022)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(slideData.kicker.toUpperCase(), pad, textStartY);

        ctx.fillStyle = theme.fg;
        const headSize = Math.round(dim.w * (aspectRatio === "16:9" ? 0.036 : 0.048));
        ctx.font = `700 ${headSize}px "Playfair Display", Georgia, serif`;
        const afterHeadY = wrapCanvasText(
          ctx,
          slideData.headline,
          pad,
          textStartY + headSize * 1.15,
          dim.w - pad * 2,
          headSize * 1.2
        );

        ctx.fillStyle = theme.muted;
        const subSize = Math.round(dim.w * (aspectRatio === "16:9" ? 0.019 : 0.024));
        ctx.font = `400 ${subSize}px "Plus Jakarta Sans", sans-serif`;
        wrapCanvasText(ctx, slideData.subtext, pad, afterHeadY + 14, dim.w - pad * 2, subSize * 1.45);

        ctx.strokeStyle = bgTheme === "cream" ? "rgba(17,17,17,0.14)" : "rgba(255,255,255,0.16)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, dim.h - pad - 34);
        ctx.lineTo(dim.w - pad, dim.h - pad - 34);
        ctx.stroke();

        ctx.fillStyle = theme.muted;
        ctx.font = `600 ${Math.round(dim.w * 0.018)}px "JetBrains Mono", monospace`;
        ctx.fillText("WWW.NATIONPATHINDIA.COM  ·  INSIGHT • TRUTH • GLOBAL VIEW", pad, dim.h - pad);
        resolve();
      };

      if (slideData.imageUrl) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => renderPoster(img);
        img.onerror = () => renderPoster(undefined);
        img.src = slideData.imageUrl;
      } else {
        renderPoster(undefined);
      }
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawSlideToCanvas(
      canvas,
      {
        kicker: displayKicker,
        headline: displayHeadline,
        subtext: displaySubtext,
        imageUrl: displayImageUrl,
      },
      carouselMode ? { index: activeSlideIndex, total: carouselSlides.length } : undefined
    );
  }, [
    aspectRatio,
    bgTheme,
    accentColor,
    displayKicker,
    displayHeadline,
    displaySubtext,
    displayImageUrl,
    carouselMode,
    activeSlideIndex,
    carouselSlides.length,
  ]);

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `nationpath-${carouselMode ? `slide-${activeSlideIndex + 1}` : templateType}-${aspectRatio.replace(":", "x")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("High-DPI PNG poster downloaded.");
  };

  const downloadAllCarouselSlides = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !carouselSlides.length) return;
    for (let i = 0; i < carouselSlides.length; i++) {
      const s = carouselSlides[i];
      await drawSlideToCanvas(
        canvas,
        {
          kicker: s.kicker,
          headline: s.headline,
          subtext: s.subtext,
          imageUrl: s.imageUrl || imageUrl,
        },
        { index: i, total: carouselSlides.length }
      );
      const link = document.createElement("a");
      link.download = `nationpath-carousel-${i + 1}of${carouselSlides.length}-${aspectRatio.replace(":", "x")}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    }
    // Restore active slide preview
    await drawSlideToCanvas(
      canvas,
      {
        kicker: displayKicker,
        headline: displayHeadline,
        subtext: displaySubtext,
        imageUrl: displayImageUrl,
      },
      { index: activeSlideIndex, total: carouselSlides.length }
    );
    showToast(`Exported ${carouselSlides.length} carousel slide PNGs.`);
  };

  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const uploadBackgroundImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      setUploadingAsset(true);
      try {
        const res = await fetch("/api/admin/media/upload", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ dataUrl: reader.result }),
        });
        const json = await res.json();
        if (res.ok && json.url) {
          updateCurrentSlide({ imageUrl: json.url });
          showToast(`Uploaded background (${json.storage}).`);
        } else {
          showToast(json.error || "Sign in with editorial/admin role to upload.");
        }
      } finally {
        setUploadingAsset(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const saveToCms = async () => {
    let finalImageUrl = displayImageUrl;
    const canvas = canvasRef.current;
    if (canvas && token) {
      try {
        const pngData = canvas.toDataURL("image/png");
        const upRes = await fetch("/api/admin/media/upload", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ dataUrl: pngData }),
        });
        if (upRes.ok) {
          const upJson = await upRes.json();
          if (upJson.url) finalImageUrl = upJson.url;
        }
      } catch {
        // fallback to existing imageUrl
      }
    }

    const res = await fetch("/api/admin/posters", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        title: displayHeadline.slice(0, 60),
        templateType: carouselMode ? "carousel" : templateType,
        aspectRatio,
        kicker: displayKicker,
        headline: displayHeadline,
        subtext: displaySubtext,
        accentColor,
        bgTheme,
        imageUrl: finalImageUrl,
        carouselSlides: carouselMode ? carouselSlides : undefined,
      }),
    });
    if (res.ok) {
      showToast(carouselMode ? "Carousel slide deck saved to CMS archive." : "Poster exported & saved to CMS archive.");
    } else {
      showToast("Please sign in with an editorial/admin account to save.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* CONTROLS (5 COLS) */}
      <div className="lg:col-span-5 news-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#163C80]">
            <Layers size={16} />
            <span>Internal Poster Studio</span>
          </div>
          <div className="flex rounded-lg border border-[#E7DFD2] p-0.5 bg-[#FAF7F1]">
            <button
              type="button"
              onClick={() => setCarouselMode(false)}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                !carouselMode ? "bg-[#163C80] text-white" : "text-[#5f6368]"
              }`}
            >
              Single
            </button>
            <button
              type="button"
              onClick={() => setCarouselMode(true)}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                carouselMode ? "bg-[#163C80] text-white" : "text-[#5f6368]"
              }`}
            >
              Carousel ({carouselSlides.length})
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5f6368] mb-1">
            Import From Published Article
          </label>
          <select
            value={selectedArticleId}
            onChange={(e) => importFromArticle(e.target.value)}
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs bg-[#FAF7F1]"
          >
            <option value="">-- Select Article to Auto-Fill --</option>
            {(data?.articles || []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>

        {carouselMode && (
          <div className="p-3 rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#163C80]">
                Carousel Slide {activeSlideIndex + 1} of {carouselSlides.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
                  disabled={activeSlideIndex === 0}
                  className="p-1 rounded border border-[#E7DFD2] bg-white disabled:opacity-40"
                  aria-label="Previous slide"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlideIndex((i) => Math.min(carouselSlides.length - 1, i + 1))}
                  disabled={activeSlideIndex === carouselSlides.length - 1}
                  className="p-1 rounded border border-[#E7DFD2] bg-white disabled:opacity-40"
                  aria-label="Next slide"
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCarouselSlides((prev) => [
                      ...prev,
                      {
                        kicker: `SLIDE ${prev.length + 1}`,
                        headline: "Next Key Insight",
                        subtext: "Read full breakdown at www.nationpathindia.com",
                        imageUrl: displayImageUrl,
                      },
                    ]);
                    setActiveSlideIndex(carouselSlides.length);
                  }}
                  className="px-2 py-1 rounded bg-[#163C80] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus size={12} /> Add
                </button>
                {carouselSlides.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCarouselSlides((prev) => prev.filter((_, idx) => idx !== activeSlideIndex));
                      setActiveSlideIndex((i) => Math.max(0, i - 1));
                    }}
                    className="p-1 rounded border border-red-200 text-red-600 bg-white"
                    aria-label="Delete slide"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {carouselSlides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveSlideIndex(idx)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border ${
                    activeSlideIndex === idx
                      ? "bg-[#163C80] text-white border-[#163C80]"
                      : "bg-white text-[#5f6368] border-[#E7DFD2]"
                  }`}
                >
                  S{idx + 1}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#5f6368] mb-1">
            Background Image (Upload or Media Library)
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="cursor-pointer rounded-lg border border-dashed border-[#E7DFD2] bg-[#FAF7F1] px-3 py-2 text-xs font-semibold text-[#163C80] inline-flex items-center justify-center gap-1.5 hover:border-[#163C80]">
              <Upload size={14} />
              <span>{uploadingAsset ? "Uploading..." : "Upload Image"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={uploadBackgroundImage}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="rounded-lg border border-[#E7DFD2] bg-white px-3 py-2 text-xs font-semibold text-[#163C80] inline-flex items-center justify-center gap-1.5 hover:border-[#163C80]"
            >
              <FolderOpen size={14} />
              <span>Media Library</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {(["1:1", "4:5", "9:16", "16:9"] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => setAspectRatio(ratio)}
              className={`py-2 text-xs font-semibold rounded-lg border ${
                aspectRatio === ratio
                  ? "bg-[#163C80] text-white border-[#163C80]"
                  : "bg-white text-[#111111] border-[#E7DFD2]"
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#5f6368] mb-1">Theme</label>
            <select
              value={bgTheme}
              onChange={(e) => setBgTheme(e.target.value as PosterDesign["bgTheme"])}
              className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs bg-[#FAF7F1]"
            >
              <option value="navy">Deep Navy</option>
              <option value="crimson">Breaking Crimson</option>
              <option value="cosmic">Astro Cosmic</option>
              <option value="cream">Editorial Cream</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5f6368] mb-1">Accent Color</label>
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#E7DFD2] p-1 bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5f6368] mb-1">Kicker</label>
          <input
            type="text"
            value={displayKicker}
            onChange={(e) => updateCurrentSlide({ kicker: e.target.value })}
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5f6368] mb-1">Headline</label>
          <textarea
            rows={3}
            value={displayHeadline}
            onChange={(e) => updateCurrentSlide({ headline: e.target.value })}
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5f6368] mb-1">Deck / Caption</label>
          <textarea
            rows={2}
            value={displaySubtext}
            onChange={(e) => updateCurrentSlide({ subtext: e.target.value })}
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={downloadPng}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#163C80] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#234E9A]"
          >
            <Download size={14} />
            Export PNG
          </button>
          {carouselMode && (
            <button
              type="button"
              onClick={downloadAllCarouselSlides}
              className="py-2.5 px-3 rounded-lg bg-[#EA661B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90"
            >
              <Download size={14} />
              All Slides
            </button>
          )}
          <button
            type="button"
            onClick={saveToCms}
            className="py-2.5 px-4 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:border-[#163C80]"
          >
            <Save size={14} />
            Save
          </button>
        </div>
      </div>

      {/* LIVE HIGH-DPI CANVAS PREVIEW (7 COLS) */}
      <div className="lg:col-span-7 news-card p-6 flex flex-col items-center justify-center bg-[#F3F1EA]">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-[620px] rounded-xl shadow-lg border border-[#E7DFD2]"
        />
      </div>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(asset) => updateCurrentSlide({ imageUrl: asset.url })}
        token={token}
        showToast={showToast}
        defaultFolder="posters"
      />
    </div>
  );
}
