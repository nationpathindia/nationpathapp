import { Quote } from "lucide-react";
import ArticleIntelligenceSection from "./ArticleIntelligenceSection";

export interface NormalizedExpertOpinion {
  name?: string;
  role?: string;
  quote: string;
}

interface ArticleExpertOpinionProps {
  expertOpinion?: NormalizedExpertOpinion[] | NormalizedExpertOpinion | string | null;
}

function normalizeOpinions(input: ArticleExpertOpinionProps["expertOpinion"]): NormalizedExpertOpinion[] {
  if (!input) return [];
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed) || typeof parsed === "object") {
        return normalizeOpinions(parsed);
      }
    } catch {
      // plain string quote
    }
    return [{ quote: trimmed, name: "Subject Matter Expert" }];
  }
  if (Array.isArray(input)) {
    return input
      .map((item): NormalizedExpertOpinion | null => {
        if (!item) return null;
        if (typeof item === "string") return { quote: item, name: "Expert Desk" };
        if (!item.quote && !item.name) return null;
        return {
          name: item.name || "Domain Analyst",
          role: item.role,
          quote: item.quote || "",
        };
      })
      .filter((x): x is NormalizedExpertOpinion => Boolean(x && x.quote.trim()));
  }
  if (typeof input === "object" && "quote" in input && input.quote) {
    return [{ name: input.name || "Domain Analyst", role: input.role, quote: String(input.quote) }];
  }
  return [];
}

export default function ArticleExpertOpinion({ expertOpinion }: ArticleExpertOpinionProps) {
  const quotes = normalizeOpinions(expertOpinion);
  if (quotes.length === 0) return null;

  return (
    <ArticleIntelligenceSection
      title="Expert Opinion"
      subtitle="Domain Perspectives & Commentary"
      accentColor="bg-[#163C80]"
    >
      <div className={`grid gap-4 ${quotes.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
        {quotes.map((op, idx) => (
          <blockquote
            key={idx}
            className="relative overflow-hidden rounded-2xl border border-[#E7DFD2] bg-gradient-to-br from-[#FAF7F1] to-white shadow-sm"
          >
            {/* 3-line editorial indigo-gold rail */}
            <div className="absolute left-0 top-0 bottom-0 flex w-2.5" aria-hidden="true">
              <span className="w-1 bg-[#163C80]" />
              <span className="w-[3px] bg-[#8B6A25]" />
              <span className="w-[3px] bg-[#D4B46A]" />
            </div>

            <div className="pl-6 pr-5 py-4 space-y-3">
              <Quote size={16} className="text-[#EA661B]" />
              <p className="text-sm sm:text-[15px] italic text-[#1C1917] leading-relaxed">
                &ldquo;{op.quote}&rdquo;
              </p>
              {(op.name || op.role) && (
                <footer className="pt-2 border-t border-[#E7DFD2] text-xs font-bold text-[#163C80]">
                  {op.name || "Editorial Analyst"}
                  {op.role ? (
                    <span className="block text-[11px] font-medium text-[#5f6368] mt-0.5">
                      {op.role}
                    </span>
                  ) : null}
                </footer>
              )}
            </div>
          </blockquote>
        ))}
      </div>
    </ArticleIntelligenceSection>
  );
}
