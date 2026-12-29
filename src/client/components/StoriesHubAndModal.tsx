import React, { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Breadcrumbs } from "./Breadcrumbs";
import { ArticleImageFallback } from "./NewsHomePage";
import type { NewsStory } from "../../shared/types";

export function StoryViewerModal() {
  const { data, activeStoryIndex, closeStory, openStory, navigate, showToast, refreshData } = useApp();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [votedSlides, setVotedSlides] = useState<Record<string, string>>({});

  const stories = data?.stories || [];
  const story: NewsStory | undefined = activeStoryIndex !== null ? stories[activeStoryIndex] : undefined;
  const slide = story?.slides[slideIdx];

  useEffect(() => {
    setSlideIdx(0);
    setProgress(0);
  }, [activeStoryIndex]);

  useEffect(() => {
    if (!story || !slide || paused) return;
    const duration = slide.durationMs || 6000;
    const stepMs = 50;
    const increment = (stepMs / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          if (slideIdx + 1 < story.slides.length) {
            setSlideIdx((s) => s + 1);
            return 0;
          } else if (activeStoryIndex !== null && activeStoryIndex + 1 < stories.length) {
            openStory(activeStoryIndex + 1);
            return 0;
          } else {
            closeStory();
            return 100;
          }
        }
        return prev + increment;
      });
    }, stepMs);

    return () => clearInterval(timer);
  }, [story, slide, slideIdx, paused, activeStoryIndex, stories.length, openStory, closeStory]);

  if (activeStoryIndex === null || !story || !slide) return null;

  const goPrev = () => {
    if (slideIdx > 0) {
      setSlideIdx((s) => s - 1);
      setProgress(0);
    } else if (activeStoryIndex > 0) {
      openStory(activeStoryIndex - 1);
    }
  };

  const goNext = () => {
    if (slideIdx + 1 < story.slides.length) {
      setSlideIdx((s) => s + 1);
      setProgress(0);
    } else if (activeStoryIndex + 1 < stories.length) {
      openStory(activeStoryIndex + 1);
    } else {
      closeStory();
    }
  };

  const voteSlidePoll = async (optionId: string) => {
    if (votedSlides[slide.id]) return;
    setVotedSlides((prev) => ({ ...prev, [slide.id]: optionId }));
    const res = await fetch(`/api/stories/${story.id}/slides/${slide.id}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optionId }),
    });
    if (res.ok) {
      await refreshData();
      showToast("Story poll vote recorded.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2 sm:p-6">
      <button
        type="button"
        onClick={closeStory}
        aria-label="Close Story"
        className="absolute top-4 right-4 z-50 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
      >
        <X size={20} />
      </button>

      {/* Prev / Next Deck Arrows on Desktop */}
      {activeStoryIndex > 0 && (
        <button
          type="button"
          onClick={() => openStory(activeStoryIndex - 1)}
          className="hidden sm:flex mr-4 p-3 rounded-full bg-white/10 text-white hover:bg-white/20"
          aria-label="Previous Story Deck"
        >
          <ChevronLeft size={22} />
        </button>
      )}

      {/* 9:16 VERTICAL STORY FRAME */}
      <div
        className="relative w-full max-w-[400px] aspect-[9/16] max-h-[90vh] rounded-2xl overflow-hidden shadow-2xl border border-white/15 flex flex-col justify-between select-none"
        style={{ backgroundColor: slide.bgColor || "#163C80" }}
      >
        {slide.mediaType === "image" && slide.mediaUrl && (
          <img
            src={slide.mediaUrl}
            alt={slide.headline}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/60" />

        {/* TOP PROGRESS BARS + HEADER */}
        <div className="relative z-20 p-4 space-y-3">
          <div className="flex gap-1.5">
            {story.slides.map((s, i) => (
              <div key={s.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width: i < slideIdx ? "100%" : i === slideIdx ? `${progress}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-white text-xs">
            <div className="flex items-center gap-2">
              <img
                src="/assets/nationpathassets/favicon-96x96_5f9c9d94.png"
                alt="NationPath"
                className="w-6 h-6 rounded-full"
              />
              <span className="font-semibold truncate max-w-[200px]">{story.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="p-1.5 rounded-full bg-black/40 hover:bg-black/60"
              aria-label={paused ? "Resume Story" : "Pause Story"}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        </div>

        {/* TAP ZONES (LEFT / RIGHT) */}
        <div className="absolute inset-y-20 inset-x-0 z-10 flex">
          <button
            type="button"
            onClick={goPrev}
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            aria-label="Previous Slide"
            className="w-1/3 h-full cursor-pointer"
          />
          <button
            type="button"
            onClick={goNext}
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            aria-label="Next Slide"
            className="w-2/3 h-full cursor-pointer"
          />
        </div>

        {/* BOTTOM HEADLINE, POLL STICKER & CTA */}
        <div className="relative z-20 p-6 space-y-4 text-white">
          {slide.kicker && (
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E7C978] block">
              {slide.kicker}
            </span>
          )}
          <h2 className="font-[var(--font-heading)] text-2xl font-bold leading-snug">
            {slide.headline}
          </h2>
          <p className="text-sm text-white/85 leading-relaxed">{slide.caption}</p>

          {/* INTERACTIVE POLL STICKER */}
          {slide.pollQuestion && slide.pollOptions && slide.pollOptions.length > 0 && (
            <div className="p-3.5 rounded-xl bg-black/55 border border-white/20 space-y-2 backdrop-blur-sm">
              <p className="text-xs font-semibold text-[#E7C978]">{slide.pollQuestion}</p>
              <div className="space-y-1.5">
                {slide.pollOptions.map((opt) => {
                  const total = slide.pollOptions!.reduce((a, b) => a + b.votes, 0);
                  const pct = total > 0 ? Math.round((opt.votes / total) * 100) : 0;
                  const voted = Boolean(votedSlides[slide.id]);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => voteSlidePoll(opt.id)}
                      className="w-full text-left px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs flex items-center justify-between"
                    >
                      <span>{opt.text}</span>
                      {voted && <span className="font-mono font-bold">{pct}%</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {slide.ctaLabel && slide.ctaUrl && (
            <button
              type="button"
              onClick={() => {
                closeStory();
                navigate(slide.ctaUrl!);
              }}
              className="w-full py-3 px-4 rounded-xl bg-white text-[#111111] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#FAF7F1] transition"
            >
              <span>{slide.ctaLabel}</span>
              <ArrowUpRight size={15} />
            </button>
          )}
        </div>
      </div>

      {activeStoryIndex + 1 < stories.length && (
        <button
          type="button"
          onClick={() => openStory(activeStoryIndex + 1)}
          className="hidden sm:flex ml-4 p-3 rounded-full bg-white/10 text-white hover:bg-white/20"
          aria-label="Next Story Deck"
        >
          <ChevronRight size={22} />
        </button>
      )}
    </div>
  );
}

export function StoriesHubPage() {
  const { data, openStory } = useApp();
  const [filter, setFilter] = useState<"all" | "ephemeral_24h" | "evergreen">("all");
  const stories = (data?.stories || []).filter((s) =>
    filter === "all" ? true : s.storyMode === filter
  );

  return (
    <main className="news-container py-10 space-y-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Stories" }]} />
      <header className="border-b border-[#E7DFD2] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#EA661B]">
            Insta-Type Visual Journalism
          </span>
          <h1 className="news-display mt-2">NationPath Visual Stories</h1>
          <p className="news-body mt-2">
            Tap-through 9:16 news decks, breaking flashes, interactive polls, and deep-linked explainers.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F3F1EA] border border-[#E7DFD2]">
          {[
            { key: "all", label: "All Stories" },
            { key: "ephemeral_24h", label: "24h Flash" },
            { key: "evergreen", label: "Web Stories" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key as "all" | "ephemeral_24h" | "evergreen")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap shrink-0 ${
                filter === tab.key ? "bg-white text-[#111111] shadow-sm" : "text-[#5f6368]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
        {stories.map((story) => {
          const globalIdx = (data?.stories || []).findIndex((s) => s.id === story.id);
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => openStory(globalIdx >= 0 ? globalIdx : 0)}
              className="group relative aspect-[9/16] rounded-2xl overflow-hidden border border-[#E7DFD2] bg-[#0b1220] text-left"
            >
              <ArticleImageFallback
                src={story.coverImage}
                alt={story.title}
                categoryName={story.categorySlug}
                className="w-full h-full group-hover:scale-105 transition duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
                <span className="text-[10px] uppercase tracking-widest text-[#E7C978] block">
                  {story.slides.length} slides · {story.categorySlug}
                </span>
                <h2 className="font-[var(--font-heading)] text-base sm:text-lg font-bold leading-snug">
                  {story.title}
                </h2>
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}
