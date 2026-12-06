import { useState } from "react";
import { Clock3 } from "lucide-react";
import ArticleIntelligenceSection from "./ArticleIntelligenceSection";

export interface NormalizedTimelineItem {
  date?: string;
  title?: string;
  description?: string;
  detail?: string;
}

interface ArticleTimelineProps {
  timeline?: NormalizedTimelineItem[] | string | null;
}

function normalizeTimeline(input: ArticleTimelineProps["timeline"]): NormalizedTimelineItem[] {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input
      .map((item): NormalizedTimelineItem | null => {
        if (!item) return null;
        if (typeof item === "string") {
          return { title: item };
        }
        const desc = item.description || item.detail || "";
        if (!item.title && !desc && !item.date) return null;
        return {
          date: item.date,
          title: item.title,
          description: desc,
        };
      })
      .filter((x): x is NormalizedTimelineItem => Boolean(x));
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return normalizeTimeline(parsed);
    } catch {
      // treat newline-separated lines as timeline steps
    }
    return trimmed
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ title: line }));
  }
  return [];
}

export default function ArticleTimeline({ timeline }: ArticleTimelineProps) {
  const [expanded, setExpanded] = useState(false);
  const events = normalizeTimeline(timeline);

  if (events.length === 0) return null;

  const visibleEvents = expanded ? events : events.slice(0, 3);
  const hasMore = events.length > 3;

  return (
    <ArticleIntelligenceSection
      title="Story Evolution Timeline"
      subtitle={`${events.length} Key Milestone${events.length === 1 ? "" : "s"}`}
      accentColor="bg-indigo-600"
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#DCE3F5] bg-gradient-to-br from-white via-[#FAFBFD] to-[#F3F6FD] p-5 sm:p-6 shadow-sm">
        <div className="relative pl-7 space-y-5">
          {/* Vertical 3-line indigo rail */}
          <div className="absolute left-2 top-1.5 bottom-1.5 flex w-2" aria-hidden="true">
            <span className="w-[3px] bg-indigo-700 rounded-full" />
            <span className="w-[2px] bg-indigo-400 rounded-full ml-px" />
            <span className="w-[2px] bg-indigo-200 rounded-full ml-px" />
          </div>

          {visibleEvents.map((item, idx) => (
            <div key={idx} className="relative">
              {/* White-ring node */}
              <span
                aria-hidden="true"
                className="absolute -left-[25px] top-1.5 w-3.5 h-3.5 rounded-full bg-indigo-600 ring-4 ring-white shadow-sm"
              />

              <div className="rounded-xl border border-[#E6EBF7] bg-white p-4 space-y-1.5 shadow-[0_2px_10px_rgba(22,60,128,0.03)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {item.date && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                      <Clock3 size={11} />
                      {item.date}
                    </span>
                  )}
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
                    Step {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>

                {item.title && (
                  <h4 className="text-sm sm:text-[15px] font-bold text-[#111827] leading-snug">
                    {item.title}
                  </h4>
                )}
                {(item.description || item.detail) && (
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {item.description || item.detail}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {hasMore && (
          <div className="mt-4 pt-3 border-t border-[#E6EBF7] flex justify-end">
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 hover:underline transition"
            >
              {expanded
                ? "Show Compact Timeline"
                : `View Full Timeline (${events.length} Events) →`}
            </button>
          </div>
        )}
      </div>
    </ArticleIntelligenceSection>
  );
}
