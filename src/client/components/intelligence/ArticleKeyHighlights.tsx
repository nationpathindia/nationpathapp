import { BookmarkCheck } from "lucide-react";

interface ArticleKeyHighlightsProps {
  highlights?: string[] | null;
}

export default function ArticleKeyHighlights({ highlights }: ArticleKeyHighlightsProps) {
  const items = Array.isArray(highlights) ? highlights.map((h) => String(h).trim()).filter(Boolean) : [];
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Key Highlights"
      className="relative overflow-hidden rounded-2xl border border-[#D8E5FA] bg-gradient-to-br from-[#F3F7FF] via-[#F9FBFF] to-white shadow-sm"
    >
      {/* 3-line left rail */}
      <div className="absolute left-0 top-0 bottom-0 flex w-2.5">
        <span className="w-1 bg-[#163C80]" />
        <span className="w-[3px] bg-[#3B82F6]" />
        <span className="w-[3px] bg-[#93C5FD]" />
      </div>

      <div className="pl-7 pr-5 sm:pl-9 sm:pr-7 py-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#EA661B]">
              <BookmarkCheck size={13} />
              Editorial Insight
            </span>
            <h3 className="text-base sm:text-lg font-bold text-[#163C80] font-serif mt-0.5">
              Key Highlights
            </h3>
          </div>
          <span className="text-[11px] font-mono font-semibold text-[#64748B]">
            {items.length} {items.length === 1 ? "Point" : "Points"}
          </span>
        </div>

        <ul className="space-y-2.5">
          {items.map((point, idx) => (
            <li key={idx} className="flex items-start gap-3 text-sm sm:text-[15px] text-[#1E293B] leading-relaxed">
              <span
                aria-hidden="true"
                className="mt-2 w-2 h-2 rounded-full bg-[#EA661B] ring-4 ring-[#EA661B]/15 shrink-0"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
