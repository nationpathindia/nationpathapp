import { Check } from "lucide-react";
import ArticleIntelligenceSection from "./ArticleIntelligenceSection";

interface ArticleKeyTakeawaysProps {
  takeaways?: string[] | null;
}

export default function ArticleKeyTakeaways({ takeaways }: ArticleKeyTakeawaysProps) {
  const items = Array.isArray(takeaways) ? takeaways.map((t) => String(t).trim()).filter(Boolean) : [];
  if (items.length === 0) return null;

  return (
    <ArticleIntelligenceSection
      title="Key Takeaways"
      subtitle="Essential Summary Points"
      accentColor="bg-[#EA661B]"
    >
      <div className="space-y-3">
        {items.map((point, idx) => (
          <div
            key={idx}
            className="relative overflow-hidden rounded-xl border border-[#F6D5B0] bg-gradient-to-r from-[#FFF9F2] to-white shadow-sm"
          >
            {/* 3-line saffron rail */}
            <div className="absolute left-0 top-0 bottom-0 flex w-2.5" aria-hidden="true">
              <span className="w-1 bg-[#EA661B]" />
              <span className="w-[3px] bg-[#FB923C]" />
              <span className="w-[3px] bg-[#FED7AA]" />
            </div>

            <div className="pl-7 pr-5 py-3.5 flex items-start gap-3">
              <span className="mt-0.5 w-5 h-5 rounded-md bg-[#EA661B]/12 text-[#EA661B] flex items-center justify-center shrink-0">
                <Check size={13} strokeWidth={2.8} />
              </span>
              <p className="text-sm sm:text-[15px] text-[#1E293B] leading-relaxed font-medium">
                {point}
              </p>
            </div>
          </div>
        ))}
      </div>
    </ArticleIntelligenceSection>
  );
}
