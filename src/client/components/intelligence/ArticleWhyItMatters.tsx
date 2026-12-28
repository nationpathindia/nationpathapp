import { Target } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

interface ArticleWhyItMattersProps {
  whyItMatters?: string | null;
}

export default function ArticleWhyItMatters({ whyItMatters }: ArticleWhyItMattersProps) {
  if (!whyItMatters || !whyItMatters.trim()) return null;

  const paragraphs = whyItMatters.split(/\n+/).filter(Boolean);

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#EA661B]/15 to-[#F59E0B]/15 border border-[#EA661B]/30 flex items-center justify-center shrink-0">
              <Target size={17} className="text-[#EA661B]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#EA661B] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#C2410C]">
              IMPACT &amp; SIGNIFICANCE
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              Why It Matters
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Why it matters"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="prose prose-slate max-w-none space-y-4 text-[#292524] leading-relaxed">
        {paragraphs.map((para, idx) => (
          <p key={idx} className="text-[15px] sm:text-[15.5px] leading-relaxed font-medium text-wrap-pretty">
            {para}
          </p>
        ))}
      </div>
    </ExpandableSection>
  );
}
