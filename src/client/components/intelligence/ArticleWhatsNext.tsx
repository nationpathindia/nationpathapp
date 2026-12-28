import { MoveRight, Telescope } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

interface ArticleWhatsNextProps {
  whatsNext?: string | null;
}

export default function ArticleWhatsNext({ whatsNext }: ArticleWhatsNextProps) {
  if (!whatsNext || !whatsNext.trim()) return null;

  const paragraphs = whatsNext.split(/\n+/).filter(Boolean);

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#EA661B]/15 to-[#F59E0B]/15 border border-[#EA661B]/30 flex items-center justify-center shrink-0">
              <MoveRight size={17} className="text-[#EA661B]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#EA661B] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#EA661B]">
              WHAT LIES AHEAD
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              What&apos;s Next
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Future outlook - what's next"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="space-y-3">
        {paragraphs.map((para, idx) => (
          <div
            key={idx}
            className="relative flex items-start gap-3 pl-4 py-2.5 border-l-2 border-[#EA661B]/20 hover:border-[#EA661B] hover:bg-[#FAF7F1]/50 transition-colors"
          >
            <div className="mt-1.5 shrink-0 w-6 h-6 rounded-full bg-gradient-to-br from-[#EA661B]/15 to-[#FB923C]/15 flex items-center justify-center">
              <MoveRight size={14} className="text-[#EA661B]" />
            </div>
            <p className="text-sm sm:text-[15px] text-[#334155] leading-relaxed text-wrap-pretty">
              {para}
            </p>
          </div>
        ))}
      </div>
    </ExpandableSection>
  );
}
