import { Zap, Clock, Sparkles } from "lucide-react";

interface ArticleShortBriefProps {
  brief?: string | null;
  verdictBadge?: string | null;
}

export default function ArticleShortBrief({ brief, verdictBadge }: ArticleShortBriefProps) {
  if (!brief || !brief.trim()) return null;

  return (
    <section
      aria-label="NationPath 30 second overview brief"
      className="relative py-6 sm:py-8 border-b border-[#E7DFD2]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#EA661B] to-[#F59E0B] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(234,102,27,0.25)]">
              <Zap size={16} className="text-white" />
            </div>
            <span className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full bg-white ring-2 ring-[#EA661B]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#EA661B]">
              THE STORY IN 30 SECONDS
            </p>
            <h2 className="text-sm sm:text-base font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              NationPath Brief
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E7DFD2] bg-white px-2.5 py-1 text-[10px] font-bold text-[#163C80]">
            <Clock size={11} className="text-[#EA661B]" />
            <span>30 sec</span>
          </span>
          {verdictBadge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#15803D]/10 border border-[#15803D]/20 px-2.5 py-1 text-[10px] font-extrabold text-[#15803D]">
              <Sparkles size={10} />
              {verdictBadge}
            </span>
          )}
        </div>
      </div>

      <p className="text-base sm:text-lg text-[#1C1917] leading-relaxed font-medium text-wrap-pretty">
        {brief}
      </p>

      <div className="mt-4 pt-3 border-t border-[#E7DFD2] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#5f6368]">
        <span className="inline-flex items-center gap-1.5 font-extrabold text-[#163C80]">
          <Sparkles size={11} className="text-[#EA661B]" />
          Editorial Dispatch
        </span>
        <span className="font-medium text-[#64748B]">NationPath Intelligence Desk</span>
      </div>
    </section>
  );
}
