import { Clock, Sparkles } from "lucide-react";

interface ArticleShortBriefProps {
  brief?: string | null;
  verdictBadge?: string | null;
}

export default function ArticleShortBrief({ brief, verdictBadge }: ArticleShortBriefProps) {
  if (!brief || !brief.trim()) return null;

  return (
    <section
      aria-label="NationPath 30 second overview brief"
      className="relative overflow-hidden rounded-2xl border border-[#DCE6F7] bg-gradient-to-br from-[#F7FAFF] via-white to-[#F3F7FF] shadow-[0_8px_28px_rgba(22,60,128,0.06)]"
    >
      {/* Top blue gradient bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#163C80] via-[#2563EB] to-[#60A5FA]" />

      {/* 3-line blue vertical rail */}
      <div className="absolute left-0 top-1.5 bottom-0 flex w-2.5">
        <span className="w-1 bg-[#163C80]" />
        <span className="w-[3px] bg-[#3B82F6]" />
        <span className="w-[3px] bg-[#93C5FD]" />
      </div>

      {/* Decorative watermark quote */}
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-5 top-4 font-serif text-7xl font-bold leading-none text-[#163C80]/[0.06]"
      >
        &ldquo;
      </span>

      <div className="pl-7 pr-5 sm:pl-9 sm:pr-7 py-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/favicon-96x96_5f9c9d94.png"
              alt="NationPath India"
              className="w-7 h-7 object-contain rounded-md border border-[#DCE6F7] bg-white p-0.5 shrink-0"
            />
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#163C80]">
                NationPath Brief
              </h2>
              <p className="text-[11px] text-[#5f6368]">Editorial Fast-Read Dispatch</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BFD3F6] bg-[#EAF1FF] px-2.5 py-1 text-[11px] font-bold text-[#163C80]">
              <Clock size={12} className="text-[#2563EB]" />
              30 sec overview
            </span>
          </div>
        </div>

        <p className="text-[15px] sm:text-base text-[#1E293B] leading-relaxed font-medium">
          {brief}
        </p>

        <div className="pt-2 border-t border-[#E6EEF9] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5f6368]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#163C80]">
            <Sparkles size={12} className="text-[#EA661B]" />
            Verified Newsroom Summary
          </span>
          {verdictBadge ? (
            <span className="font-semibold text-[#15803D]">{verdictBadge}</span>
          ) : (
            <span className="font-medium text-[#64748B]">NationPath Intelligence Desk</span>
          )}
        </div>
      </div>
    </section>
  );
}
