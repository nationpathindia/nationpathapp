import React, { useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Maximize2, Minimize2, Save, Share2, X } from "lucide-react";
import type { NewsStory, StorySlide } from "../../shared/types";

const NATIONPATH_LOGO = "/assets/nationpathassets/favicon-96x96_5f9c9d94.png";
const TEMPLATE_COLORS = ["#163C80", "#0B1220", "#1E3A8A", "#8B6A25", "#0B6E4F", "#8B1E2D"];

interface StoryEditorModalProps {
  story: NewsStory | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (story: NewsStory) => Promise<void>;
  onPublish: (story: NewsStory) => Promise<void>;
}

export function StoryEditorModal({ story, isOpen, onClose, onSave, onPublish }: StoryEditorModalProps) {
  const [localStory, setLocalStory] = useState<NewsStory | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [previewMode, setPreviewMode] = useState<"editor" | "preview">("editor");
  const [templateColor, setTemplateColor] = useState(TEMPLATE_COLORS[0]);

  useEffect(() => {
    if (story) {
      setLocalStory(JSON.parse(JSON.stringify(story)));
      setActiveSlide(0);
      setSaveStatus("idle");
    }
  }, [story, isOpen]);

  const updateSlide = (idx: number, patch: Partial<StorySlide>) => {
    if (!localStory) return;
    const next = { ...localStory };
    next.slides = next.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setLocalStory(next);
  };

  const selectedSlide = localStory?.slides[activeSlide];

  const handleSave = async () => {
    if (!localStory) return;
    setSaveStatus("saving");
    try {
      await onSave(localStory);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  };

  const handlePublish = async () => {
    if (!localStory) return;
    setSaveStatus("saving");
    try {
      await onPublish(localStory);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  };

  const renderSlide = (slide: StorySlide, idx: number) => {
    const isFirst = idx === 0;
    const showImage = slide.mediaType === "image" && slide.mediaUrl;
    return (
      <div
        key={slide.id}
        className={`relative w-full aspect-[9/16] rounded-2xl overflow-hidden border border-slate-200 shadow-lg select-none ${
          previewMode === "preview" && isFirst ? "ring-4 ring-[#EA661B]" : ""
        }`}
        style={{ backgroundColor: slide.bgColor || templateColor }}
      >
        {showImage && (
          <img
            src={slide.mediaUrl}
            alt={slide.headline}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/55" />

        {/* Top bar */}
        <div className="relative z-20 p-4 space-y-2">
          <div className="flex items-center justify-between text-white">
            <div className="flex items-center gap-2">
              <img src={NATIONPATH_LOGO} alt="NationPath" className="w-5 h-5 rounded-full" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#E7C978]">NationPath</span>
            </div>
            <span className="text-[10px] text-white/70">Slide {idx + 1}/{localStory?.slides.length || 0}</span>
          </div>
          {slide.kicker && (
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E7C978] block">{slide.kicker}</span>
          )}
        </div>

        {/* Headline + caption */}
        <div className="absolute z-20 left-4 right-4 bottom-20 space-y-3 text-white">
          <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold leading-snug">
            {slide.headline}
          </h2>
          {slide.caption && <p className="text-sm text-white/85 leading-relaxed">{slide.caption}</p>}
          {slide.ctaLabel && slide.ctaUrl && (
            <button
              type="button"
              className="px-4 py-2 rounded-lg bg-white text-[#111111] font-semibold text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              {slide.ctaLabel}
            </button>
          )}
        </div>
      </div>
    );
  };

  if (!isOpen || !localStory) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
    >
      <div className="w-full max-w-6xl max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#163C80] text-white">
              <ImageIcon size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Story Editor</h2>
              <p className="text-xs text-slate-500">9:16 vertical visual story · native rendering (no AI required)</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode((m) => (m === "preview" ? "editor" : "preview"))}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 transition"
            >
              {previewMode === "preview" ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Story Editor"
              className="p-2 rounded-lg hover:bg-slate-100 transition"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
          {/* Editor panel */}
          <div className="space-y-6">
            {/* Template color */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Template Color</label>
              <div className="flex gap-2 flex-wrap">
                {TEMPLATE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTemplateColor(c)}
                    className={`w-8 h-8 rounded-full border-2 transition ${
                      templateColor === c ? "border-slate-900 scale-110" : "border-white shadow"
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Template color ${c}`}
                  />
                ))}
              </div>
            </div>

            {/* Slide selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Slides ({localStory.slides.length})</label>
              <div className="flex gap-2 flex-wrap">
                {localStory.slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSlide(i)}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border transition ${
                      activeSlide === i ? "bg-[#163C80] text-white border-[#163C80]" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected slide editing */}
            {selectedSlide && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={selectedSlide.mediaType === "image"}
                      onChange={(e) => updateSlide(activeSlide, { mediaType: e.target.checked ? "image" : "gradient" })}
                      className="rounded"
                    />
                    Use image background
                  </label>
                  {selectedSlide.mediaType === "image" && (
                    <span className="text-xs text-slate-500">{selectedSlide.mediaUrl ? "Image loaded" : "No image set"}</span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kicker</label>
                  <input
                    type="text"
                    value={selectedSlide.kicker || ""}
                    onChange={(e) => updateSlide(activeSlide, { kicker: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
                  <textarea
                    value={selectedSlide.headline || ""}
                    onChange={(e) => updateSlide(activeSlide, { headline: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Caption</label>
                  <textarea
                    value={selectedSlide.caption || ""}
                    onChange={(e) => updateSlide(activeSlide, { caption: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50 resize-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Background Color</label>
                    <input
                      type="color"
                      value={selectedSlide.bgColor || templateColor}
                      onChange={(e) => updateSlide(activeSlide, { bgColor: e.target.value })}
                      className="w-full h-10 rounded-lg border border-slate-200 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (ms)</label>
                    <input
                      type="number"
                      min={2000}
                      step={1000}
                      value={selectedSlide.durationMs || 6000}
                      onChange={(e) => updateSlide(activeSlide, { durationMs: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
                    />
                  </div>
                </div>
                {(selectedSlide.ctaLabel || selectedSlide.ctaUrl) && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CTA Label</label>
                    <input
                      type="text"
                      value={selectedSlide.ctaLabel || ""}
                      onChange={(e) => updateSlide(activeSlide, { ctaLabel: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
                    />
                    <label className="block text-xs font-semibold text-slate-700 mb-1 mt-2">CTA URL</label>
                    <input
                      type="text"
                      value={selectedSlide.ctaUrl || ""}
                      onChange={(e) => updateSlide(activeSlide, { ctaUrl: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-slate-50"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Source info */}
            {localStory.linkedArticleSlug && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                <p>
                  <span className="font-semibold">Source article:</span> {localStory.linkedArticleSlug}
                </p>
                <p>
                  <span className="font-semibold">Status:</span> {localStory.status}
                </p>
                <p>
                  <span className="font-semibold">Mode:</span> {localStory.storyMode}
                </p>
              </div>
            )}
          </div>

          {/* Preview */}
          <div className="flex flex-col items-center gap-4">
            <div className="flex gap-2">
              {localStory.slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveSlide(i)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold border transition ${
                    activeSlide === i ? "bg-[#163C80] text-white border-[#163C80]" : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <div className="max-h-[70vh] overflow-y-auto w-full flex justify-center">
              {selectedSlide ? renderSlide(selectedSlide, activeSlide) : null}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 flex-shrink-0 bg-slate-50">
          <div className="text-xs text-slate-500">
            {saveStatus === "saving" && "Saving..."}
            {saveStatus === "saved" && "Saved"}
            {saveStatus === "error" && "Save failed"}
            {saveStatus === "idle" && `Story: ${localStory.title}`}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saveStatus === "saving"}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save size={14} /> Save Draft
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={saveStatus === "saving"}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#163C80] text-white hover:bg-[#0F2E60] transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Share2 size={14} /> Publish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
