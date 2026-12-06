import { ArrowUpRight } from "lucide-react";

interface ArticleWhatsNextProps {
  whatsNext?: string | null;
}

export default function ArticleWhatsNext({ whatsNext }: ArticleWhatsNextProps) {
  if (!whatsNext || !whatsNext.trim()) return null;

  return (
    <section
      aria-label="Future Outlook - What's Next"
      className="relative overflow-hidden rounded-2xl border border-[#F6D5B0] bg-gradient-to-br from-[#FFF8EF] via-white to-[#FFF4E5] shadow-sm p-5 sm:p-6 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#EA661B] text-white flex items-center justify-center shrink-0">
            <ArrowUpRight size={17} />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#EA661B]">
              Future Outlook
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif leading-tight">
              What&apos;s Next
            </h3>
          </div>
        </div>

        {/* 3 shade pill bars */}
        <div className="flex items-center gap-1" aria-hidden="true">
          <span className="w-6 h-1.5 rounded-full bg-[#EA661B]" />
          <span className="w-4 h-1.5 rounded-full bg-[#FB923C]" />
          <span className="w-2 h-1.5 rounded-full bg-[#FED7AA]" />
        </div>
      </div>

      <p className="text-[15px] text-[#334155] leading-relaxed">{whatsNext}</p>
    </section>
  );
}
