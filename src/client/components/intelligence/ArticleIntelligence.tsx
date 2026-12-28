import { Cpu } from "lucide-react";
import ArticleBackground from "./ArticleBackground";
import ArticleExpertOpinion, { type NormalizedExpertOpinion } from "./ArticleExpertOpinion";
import ArticleFactCheck, { type FactCheckEntry } from "./ArticleFactCheck";
import ArticleKeyTakeaways from "./ArticleKeyTakeaways";
import ArticleSourceDesk from "./ArticleSourceDesk";
import ArticleTimeline, { type NormalizedTimelineItem } from "./ArticleTimeline";

interface ArticleIntelligenceProps {
  background?: string | null;
  timeline?: NormalizedTimelineItem[] | string | null;
  expertOpinion?: NormalizedExpertOpinion[] | NormalizedExpertOpinion | string | null;
  factCheck?: FactCheckEntry | FactCheckEntry[] | string | null;
  keyTakeaways?: string[] | null;
  sourceDesk?: { attribution?: string; verifiedBy?: string } | string | null;
}

export default function ArticleIntelligence({
  background,
  timeline,
  expertOpinion,
  factCheck,
  keyTakeaways,
  sourceDesk,
}: ArticleIntelligenceProps) {
  const hasTimeline = Boolean(
    timeline &&
      ((Array.isArray(timeline) && timeline.length > 0) ||
        (typeof timeline === "string" && timeline.trim().length > 0))
  );

  const hasExpertOpinion = Boolean(
    expertOpinion &&
      ((Array.isArray(expertOpinion) && expertOpinion.length > 0) ||
        (typeof expertOpinion === "string" && expertOpinion.trim().length > 0) ||
        (typeof expertOpinion === "object" && !Array.isArray(expertOpinion) && Boolean(expertOpinion.quote)))
  );

  const hasFactCheck = Boolean(
    factCheck &&
      ((Array.isArray(factCheck) && factCheck.length > 0) ||
        (typeof factCheck === "string" && factCheck.trim().length > 0) ||
        (typeof factCheck === "object" &&
          !Array.isArray(factCheck) &&
          Boolean(factCheck.verdict || factCheck.claim || factCheck.note || factCheck.explanation || factCheck.status)))
  );

  const hasTakeaways = Array.isArray(keyTakeaways) && keyTakeaways.filter(Boolean).length > 0;

  const hasSourceDesk = Boolean(
    sourceDesk &&
      ((typeof sourceDesk === "string" && sourceDesk.trim().length > 0) ||
        (typeof sourceDesk === "object" && Boolean(sourceDesk.attribution || sourceDesk.verifiedBy)))
  );

  const hasContent =
    Boolean(background && background.trim().length > 0) ||
    hasTimeline ||
    hasExpertOpinion ||
    hasFactCheck ||
    hasTakeaways ||
    hasSourceDesk;

  if (!hasContent) return null;

  return (
    <section
      aria-label="NationPath Intelligence - The Story Behind The News"
      className="rounded-3xl border border-[#E7DFD2] bg-white p-6 sm:p-8 space-y-8 shadow-[0_24px_48px_rgba(17,17,17,0.05)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#E7DFD2]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#163C80] to-[#1E40AF] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Cpu size={20} />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#EA661B]">
              NationPath Intelligence
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-[#111111] font-serif leading-tight tracking-tight">
              The Story Behind The News
            </h2>
          </div>
        </div>

        <span className="inline-flex items-center rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] px-3 py-1 text-[11px] font-semibold text-[#163C80]">
          Editorial Dossier
        </span>
      </div>

      <div className="space-y-8">
        <ArticleBackground background={background} />
        <ArticleTimeline timeline={timeline} />
        <ArticleExpertOpinion expertOpinion={expertOpinion} />
        <ArticleFactCheck factCheck={factCheck} />
        <ArticleKeyTakeaways takeaways={keyTakeaways} />
        <ArticleSourceDesk sourceDesk={sourceDesk} />
      </div>
    </section>
  );
}
