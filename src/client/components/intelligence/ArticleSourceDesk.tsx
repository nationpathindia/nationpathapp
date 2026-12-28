import { Library, ShieldCheck } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

interface ArticleSourceDeskProps {
  sourceDesk?: { attribution?: string; verifiedBy?: string } | string | null;
}

export default function ArticleSourceDesk({ sourceDesk }: ArticleSourceDeskProps) {
  if (!sourceDesk) return null;

  let attribution = "";
  let verifiedBy = "";

  if (typeof sourceDesk === "string") {
    attribution = sourceDesk.trim();
  } else if (typeof sourceDesk === "object") {
    attribution = (sourceDesk.attribution || "").trim();
    verifiedBy = (sourceDesk.verifiedBy || "").trim();
  }

  if (!attribution && !verifiedBy) return null;

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <Library size={17} className="text-slate-600" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-slate-500 to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-500">
              SOURCES &amp; REFERENCES
            </p>
            <h3 className="text-base sm:text-lg font-bold text-slate-800 font-serif mt-0.5 tracking-tight">
              Source Desk
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Source desk attribution"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
        <div className="space-y-1 min-w-0 flex-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Reporting Source
          </span>
          <p className="text-sm sm:text-base font-semibold text-slate-800 truncate">
            {attribution || "NationPath Editorial Reporting Desk"}
          </p>
        </div>
        {verifiedBy && (
          <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <ShieldCheck size={15} />
            <span className="font-extrabold">Reviewed by {verifiedBy}</span>
          </div>
        )}
      </div>
    </ExpandableSection>
  );
}
