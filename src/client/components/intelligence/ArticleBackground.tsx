import { Landmark } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

interface ArticleBackgroundProps {
  background?: string | null;
}

export default function ArticleBackground({ background }: ArticleBackgroundProps) {
  if (!background || !background.trim()) return null;

  const paragraphs = background.split(/\n+/).filter(Boolean);

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-[#8B6A25]/10 border border-[#8B6A25]/20 flex items-center justify-center shrink-0">
              <Landmark size={16} className="text-[#8B6A25]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#8B6A25] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#8B6A25]">
              CONTEXT &amp; BACKGROUND
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              Background &amp; Context
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Background and context"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="prose prose-slate max-w-none space-y-4 text-[#292524] leading-relaxed">
        {paragraphs.map((para, idx) => (
          <p key={idx} className="text-[15px] sm:text-[15.5px] leading-relaxed text-wrap-pretty">
            {para}
          </p>
        ))}
      </div>
    </ExpandableSection>
  );
}
