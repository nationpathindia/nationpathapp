import { Quote } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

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
      if (Array.isArray(parsed) || typeof parsed === "object") return normalizeOpinions(parsed);
    } catch {}
    return [{ quote: trimmed, name: "Subject Matter Expert" }];
  }
  if (Array.isArray(input)) {
    return input
      .map((item): NormalizedExpertOpinion | null => {
        if (!item) return null;
        if (typeof item === "string") return { quote: item, name: "Expert Desk" };
        if (!item.quote && !item.name) return null;
        return { name: item.name || "Domain Analyst", role: item.role, quote: item.quote || "" };
      })
      .filter((x): x is NormalizedExpertOpinion => Boolean(x && x.quote.trim()));
  }
  if (typeof input === "object" && "quote" in input && input.quote) {
    return [{ name: input.name || "Domain Analyst", role: input.role, quote: String(input.quote) }];
  }
  return [];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase() || "NP";
}

export default function ArticleExpertOpinion({ expertOpinion }: ArticleExpertOpinionProps) {
  const quotes = normalizeOpinions(expertOpinion);
  if (quotes.length === 0) return null;

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#163C80]/15 to-[#EA661B]/15 border border-[#163C80]/30 flex items-center justify-center shrink-0">
              <Quote size={17} className="text-[#EA661B]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#163C80] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#163C80]">
              EXPERT PERSPECTIVE
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              Expert Opinion
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Expert opinion"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="space-y-5">
        {quotes.map((op, idx) => (
          <blockquote key={idx} className="relative pl-4 border-l-2 border-[#163C80]/20 hover:border-[#163C80] hover:bg-[#FAF7F1]/50 transition-colors">
            <div className="absolute -left-3 top-1 text-[32px] font-serif font-bold leading-none text-[#163C80]/15">
              &ldquo;
            </div>
            <p className="text-base sm:text-[16px] italic text-[#1C1917] leading-relaxed font-medium text-wrap-pretty">
              &ldquo;{op.quote}&rdquo;
            </p>
            <footer className="mt-4 flex items-center gap-3">
              <div className="shrink-0 w-10 h-10 rounded-full bg-gradient-to-br from-[#163C80]/15 to-[#EA661B]/15 border border-[#163C80]/20 flex items-center justify-center">
                <span className="text-xs font-extrabold text-[#163C80]">
                  {initials(op.name || "Expert")}
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#111111] leading-tight truncate">
                  {op.name || "Editorial Analyst"}
                </div>
                {op.role && (
                  <div className="text-[11px] font-medium text-[#5f6368] leading-tight truncate">
                    {op.role}
                  </div>
                )}
              </div>
            </footer>
          </blockquote>
        ))}
      </div>
    </ExpandableSection>
  );
}
