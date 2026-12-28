import { Lightbulb } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

interface ArticleKeyTakeawaysProps {
  takeaways?: string[] | null;
}

export default function ArticleKeyTakeaways({ takeaways }: ArticleKeyTakeawaysProps) {
  const items = Array.isArray(takeaways) ? takeaways.map((t) => String(t).trim()).filter(Boolean) : [];
  if (items.length === 0) return null;

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#EA661B]/15 to-[#F59E0B]/15 border border-[#EA661B]/30 flex items-center justify-center shrink-0">
              <Lightbulb size={17} className="text-[#EA661B]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#EA661B] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#EA661B]">
              ESSENTIAL INSIGHTS
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              Key Takeaways
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Key takeaways"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="space-y-3">
        {items.map((point, idx) => (
          <div
            key={idx}
            className="relative flex items-start gap-3 pl-4 py-2.5 border-l-2 border-[#EA661B]/20 hover:border-[#EA661B] hover:bg-[#FAF7F1]/50 transition-colors"
          >
            <span className="mt-1.5 shrink-0 w-6 h-6 rounded-full bg-gradient-to-br from-[#EA661B] to-[#FB923C] text-white font-extrabold text-xs flex items-center justify-center shadow-[0_2px_6px_rgba(234,102,27,0.3)]">
              {idx + 1}
            </span>
            <p className="text-sm sm:text-[15px] text-[#1E293B] leading-relaxed font-medium text-wrap-pretty">
              {point}
            </p>
          </div>
        ))}
      </div>
    </ExpandableSection>
  );
}
