import { ShieldCheck } from "lucide-react";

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
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-slate-50 shadow-sm">
      {/* Slate 3-line rail */}
      <div className="absolute left-0 top-0 bottom-0 flex w-2.5" aria-hidden="true">
        <span className="w-1 bg-slate-700" />
        <span className="w-[3px] bg-slate-500" />
        <span className="w-[3px] bg-slate-300" />
      </div>

      <div className="pl-7 pr-5 sm:pl-9 sm:pr-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Source &amp; Desk Attribution
          </span>
          <p className="text-xs sm:text-sm font-semibold text-slate-800">
            {attribution || "NationPath Editorial Reporting Desk"}
            {verifiedBy ? ` · Reviewed by ${verifiedBy}` : ""}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
          <ShieldCheck size={13} />
          Verified Desk
        </span>
      </div>
    </div>
  );
}
