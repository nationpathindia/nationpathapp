import { Compass } from "lucide-react";

interface ArticleWhyItMattersProps {
  whyItMatters?: string | null;
}

export default function ArticleWhyItMatters({ whyItMatters }: ArticleWhyItMattersProps) {
  if (!whyItMatters || !whyItMatters.trim()) return null;

  return (
    <section
      aria-label="Why It Matters"
      className="relative overflow-hidden rounded-2xl border border-[#F7D7B8] bg-gradient-to-br from-[#FFF8F0] via-[#FFFBF6] to-white shadow-sm"
    >
      {/* 3 horizontal top gradient accent lines */}
      <div className="flex flex-col w-full">
        <span className="h-[3px] w-full bg-gradient-to-r from-[#EA661B] to-[#FB923C]" />
        <span className="h-[2px] w-4/5 bg-[#FB923C]/80" />
        <span className="h-[2px] w-3/5 bg-[#FED7AA]" />
      </div>

      {/* 3 vertical left accent lines */}
      <div className="absolute left-0 top-[7px] bottom-0 flex w-2.5">
        <span className="w-1 bg-[#EA661B]" />
        <span className="w-[3px] bg-[#FB923C]" />
        <span className="w-[3px] bg-[#FED7AA]" />
      </div>

      <div className="pl-7 pr-5 sm:pl-9 sm:pr-7 py-5 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-[#C2410C]">
          <Compass size={15} className="text-[#EA661B]" />
          <span>Why It Matters</span>
        </div>
        <p className="text-[15px] sm:text-base text-[#292524] leading-relaxed font-medium">
          {whyItMatters}
        </p>
      </div>
    </section>
  );
}
