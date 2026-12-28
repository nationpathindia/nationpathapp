import React, { useCallback } from "react";

export interface AnalyticsBarDatum {
  label: string;
  value: number;
}

interface AnalyticsBarChartProps {
  title: string;
  data: AnalyticsBarDatum[];
  onItemClick?: (datum: AnalyticsBarDatum) => void;
  highlightedLabel?: string | null;
  valueLabel?: string;
  emptyMessage?: string;
}

export function AnalyticsBarChart({
  title,
  data,
  onItemClick,
  highlightedLabel = null,
  valueLabel = "value",
  emptyMessage = "No data recorded for this window.",
}: AnalyticsBarChartProps) {
  const safe = (Array.isArray(data) ? data : []).filter(
    (d) => !!d && typeof d.label === "string" && typeof d.value === "number" && Number.isFinite(d.value),
  );
  const maxVal = Math.max(1, ...safe.map((d) => d.value));
  const total = safe.reduce((sum, d) => sum + d.value, 0);

  const handleClick = useCallback(
    (d: AnalyticsBarDatum) => {
      if (onItemClick) onItemClick(d);
    },
    [onItemClick],
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-[var(--admin-text)] uppercase tracking-wider">{title}</h3>
        <span className="text-[10px] text-[var(--admin-text-muted)] font-mono tabular-nums">{fmt(total)} total</span>
      </div>
      {safe.length === 0 ? (
        <p className="text-xs text-[var(--admin-text-muted)] text-center py-6">{emptyMessage}</p>
      ) : (
        <div className="flex items-end gap-1.5 h-36 overflow-x-auto" role="img" aria-label={title}>
          {safe.map((d) => {
            const h = Math.max(8, Math.round((d.value / maxVal) * 100));
            const isHighlighted = highlightedLabel !== null && d.label === highlightedLabel;
            return (
              <div
                key={d.label}
                className="flex flex-col items-center gap-1.5 h-full flex-1 min-w-[32px] group cursor-pointer"
                onClick={() => handleClick(d)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleClick(d);
                }}
                role="button"
                tabIndex={0}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className={`font-mono text-[10px] tabular-nums transition-opacity ${isHighlighted ? "text-[var(--admin-primary)] font-bold" : "text-[var(--admin-text-muted)]"}`}>
                    {d.value >= 1000 ? `${(d.value / 1000).toFixed(1)}k` : d.value}
                  </span>
                  <div
                    className={`w-full max-w-[30px] rounded-t-md transition-all duration-200 ${isHighlighted ? "bg-[var(--admin-primary-dark)] scale-y-105" : "bg-[var(--admin-primary)]"}`}
                    style={{ height: `${h}%` }}
                    role="img"
                    aria-label={`${d.label}: ${fmt(d.value)} ${valueLabel}`}
                  />
                </div>
                <span className="text-[10px] font-medium text-[var(--admin-text-secondary)]">{d.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN");
}
