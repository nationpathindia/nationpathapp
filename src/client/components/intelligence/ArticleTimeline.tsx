import { Clock3 } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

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
        if (typeof item === "string") return { title: item };
        const desc = item.description || item.detail || "";
        if (!item.title && !desc && !item.date) return null;
        return { date: item.date, title: item.title, description: desc };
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
      // newline-separated
    }
    return trimmed.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => ({ title: line }));
  }
  return [];
}

export default function ArticleTimeline({ timeline }: ArticleTimelineProps) {
  const events = normalizeTimeline(timeline);
  if (events.length === 0) return null;

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#1E40AF]/15 to-[#3B82F6]/15 border border-[#1E40AF]/30 flex items-center justify-center shrink-0">
              <Clock3 size={17} className="text-[#3B82F6]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#1E40AF] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#1E40AF]">
              THE CHRONOLOGY
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111827] font-serif mt-0.5 tracking-tight">
              Story Evolution Timeline
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Story evolution timeline"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="relative pl-4 space-y-6">
        <div className="absolute left-2 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#1E40AF] via-[#3B82F6] to-transparent" aria-hidden="true" />
        
        {events.map((item, idx) => {
          const isLast = idx === events.length - 1;
          return (
            <div key={idx} className="relative flex gap-4" role="listitem">
              <div className="relative shrink-0 flex flex-col items-center" style={{ width: 40 }}>
                <div className="relative z-10 flex h-8 w-8 items-center justify-center">
                  <span
                    className="relative z-10 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#1E40AF] shadow-[0_0_0_3px_rgba(30,64,175,0.12)]"
                    aria-hidden="true"
                  />
                  {!isLast && (
                    <div className="absolute left-[calc(50%-1px)] top-8 bottom-0 w-[2px] bg-gradient-to-b from-[#3B82F6] to-transparent" aria-hidden="true" />
                  )}
                </div>
              </div>

              <div className="flex-1 min-w-0 pt-0.5">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  {item.date && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C7D8F2] bg-[#EFF4FB] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#1E40AF] shrink-0">
                      <Clock3 size={11} />
                      {item.date}
                    </span>
                  )}
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>

                {item.title && (
                  <h4 className="text-sm sm:text-[15px] font-bold text-[#111827] leading-snug text-wrap-balance">
                    {item.title}
                  </h4>
                )}
                {(item.description || item.detail) && (
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed mt-1 text-wrap-pretty">
                    {item.description || item.detail}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ExpandableSection>
  );
}
