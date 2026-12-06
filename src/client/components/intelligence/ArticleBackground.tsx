import { BookOpen } from "lucide-react";
import ArticleIntelligenceSection from "./ArticleIntelligenceSection";

interface ArticleBackgroundProps {
  background?: string | null;
}

export default function ArticleBackground({ background }: ArticleBackgroundProps) {
  if (!background || !background.trim()) return null;

  return (
    <ArticleIntelligenceSection title="Background & Context" subtitle="Historical Framing" accentColor="bg-[#8B6A25]">
      <div className="relative overflow-hidden rounded-2xl border border-[#E7DFD2] bg-[#FAF7F1] shadow-sm">
        {/* 4-line gold rail */}
        <div className="absolute left-0 top-0 bottom-0 flex w-3">
          <span className="w-1 bg-[#8B6A25]" />
          <span className="w-[3px] bg-[#B89038]" />
          <span className="w-[3px] bg-[#D4B46A]" />
          <span className="w-[2px] bg-[#E7DFD2]" />
        </div>

        <div className="pl-7 pr-5 sm:pl-9 sm:pr-7 py-5 space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#8B6A25]">
            <BookOpen size={13} />
            <span>How We Got Here</span>
          </div>
          <p className="text-sm sm:text-[15.5px] text-[#292524] leading-relaxed whitespace-pre-line">
            {background}
          </p>
        </div>
      </div>
    </ArticleIntelligenceSection>
  );
}
