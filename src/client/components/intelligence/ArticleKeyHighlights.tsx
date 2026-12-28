import { useState } from "react";
import { Sparkles, ChevronDown, ListChecks } from "lucide-react";

interface ArticleKeyHighlightsProps {
  highlights?: string[] | null;
}

const DISPLAY_LIMIT = 5;

export default function ArticleKeyHighlights({ highlights }: ArticleKeyHighlightsProps) {
  const items = Array.isArray(highlights) ? highlights.map((h) => String(h).trim()).filter(Boolean) : [];
  if (items.length === 0) return null;
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, DISPLAY_LIMIT);
  const hasMore = items.length > DISPLAY_LIMIT;

  return (
    <section
      aria-label="Key Highlights"
      className="border-b border-[#E7DFD2]"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 py-2">
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#EA661B]/15 to-[#F59E0B]/15 border border-[#EA661B]/30 flex items-center justify-center shrink-0">
              <Sparkles size={14} className="text-[#EA661B]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#EA661B] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#EA661B]">
              KEY POINTS
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#163C80] font-serif mt-0.5 tracking-tight">
              Key Highlights
            </h3>
          </div>
        </div>
        <span className="text-[11px] font-mono font-semibold text-[#64748B] tabular-nums shrink-0">
          {items.length} {items.length === 1 ? "Point" : "Points"}
        </span>
      </div>

      <ul className="space-y-3 pb-2" role="list">
        {visible.map((point, idx) => (
          <li
            key={idx}
            className="relative flex items-start gap-3 pl-4 py-2.5 border-l-2 border-[#EA661B]/20 hover:border-[#EA661B] hover:bg-[#FAF7F1]/50 transition-colors"
          >
            <span
              aria-hidden="true"
              className="mt-1.5 shrink-0 w-2 h-2 rounded-full bg-[#EA661B] ring-2 ring-[#EA661B]/20"
            />
            <p className="text-sm sm:text-[15px] text-[#1E293B] leading-relaxed font-medium text-wrap-pretty">
              {point}
            </p>
          </li>
        ))}
      </ul>

      {hasMore && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 mt-2 text-sm font-semibold text-[#163C80] hover:text-[#EA661B] transition-colors"
        >
          {expanded ? (
            <>
              Show Fewer
              <ChevronDown size={14} className="rotate-180" />
            </>
          ) : (
            <>
              View All {items.length} Highlights
              <ChevronDown size={14} />
            </>
          )}
        </button>
      )}
    </section>
  );
}
