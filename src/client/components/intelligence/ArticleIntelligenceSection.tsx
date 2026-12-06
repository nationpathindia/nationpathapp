import type { ReactNode } from "react";

interface ArticleIntelligenceSectionProps {
  title: string;
  subtitle?: string;
  accentColor?: string;
  children: ReactNode;
}

export default function ArticleIntelligenceSection({
  title,
  subtitle,
  accentColor = "bg-[#163C80]",
  children,
}: ArticleIntelligenceSectionProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className={`h-5 w-1 rounded-full ${accentColor} shrink-0`} aria-hidden="true" />
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h3 className="text-sm font-extrabold uppercase tracking-[0.16em] text-[#111111]">
            {title}
          </h3>
          {subtitle && (
            <span className="text-xs font-medium text-[#64748B]">{subtitle}</span>
          )}
        </div>
        <div className="h-px flex-1 bg-[#E7DFD2]" aria-hidden="true" />
      </div>
      <div>{children}</div>
    </div>
  );
}
