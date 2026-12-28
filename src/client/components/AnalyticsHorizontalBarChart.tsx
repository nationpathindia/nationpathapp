import React, { useCallback, useMemo, useState } from "react";

export interface AnalyticsBarDatum {
  label: string;
  views: number | null; // null = UNKNOWN (no rollup), never zero-filled
}

interface AnalyticsHorizontalBarChartProps {
  title: string;
  data: AnalyticsBarDatum[];
  onItemClick?: (datum: AnalyticsBarDatum) => void;
  valueLabel?: string;
  emptyMessage?: string;
  height?: number;
  maxItems?: number;
}

function fmtNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN");
}

export function AnalyticsHorizontalBarChart({
  title,
  data,
  onItemClick,
  valueLabel = "views",
  emptyMessage = "No recorded category rollups in this window (unknown, not zero).",
  height = 300,
  maxItems = 12,
}: AnalyticsHorizontalBarChartProps) {
  const rows = (Array.isArray(data) ? data : [])
    .filter((d) => !!d && typeof d.label === "string")
    .slice(0, maxItems)
    // Already sorted desc by caller; keep stable
    .sort((a, b) => {
      const av = a.views ?? 0;
      const bv = b.views ?? 0;
      return bv - av;
    });

  const valid = rows.filter((d) => d.views !== null);
  const maxVal = valid.length > 0 ? Math.max(1, ...valid.map((d) => d.views!)) : 1;
  const total = valid.reduce((sum, d) => sum + (d.views || 0), 0);
  const hasUnknown = rows.some((d) => d.views === null);

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-[var(--admin-text)] uppercase tracking-wider">{title}</h3>
          <span className="text-[10px] text-[var(--admin-text-muted)] font-mono tabular-nums">{fmtNumber(total)} total</span>
        </div>
        <p className="text-xs text-[var(--admin-text-muted)] text-center py-6">{emptyMessage}</p>
      </div>
    );
  }

  const barHeight = Math.max(26, (height - 40) / Math.max(1, rows.length));
  const labelMaxWidth = 150; // space for category labels on the left
  const valueWidth = 60; // space for value labels on the right
  const chartWidth = Math.max(320, labelMaxWidth + 200 + valueWidth);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 min-w-[260]">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-[var(--admin-text)] uppercase tracking-wider">{title}</h3>
        <span className="text-[10px] text-[var(--admin-text-muted)] font-mono tabular-nums">{fmtNumber(total)} total</span>
        {hasUnknown && (
          <span className="text-[10px] text-amber-700 font-mono font-bold flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> UNKNOWN
          </span>
        )}
      </div>
      <div style={{ width: chartWidth, height }}>
        <svg
          width={chartWidth}
          height={height}
          className="block"
          style={{ width: "100%", height: "auto", display: "block" }}
        >
          {/* Horizontal grid lines (subtle) */}
          {rows.map((_, i) => {
            const cy = 22 + i * barHeight + barHeight / 2;
            return (
              <line
                key={i}
                x1={labelMaxWidth}
                x2={chartWidth - valueWidth}
                y1={cy}
                y2={cy}
                stroke="#F3F4F6"
                strokeWidth={1}
              />
            );
          })}

          {rows.map((d, i) => {
            const cy = 22 + i * barHeight + barHeight / 2;
            const v = d.views ?? 0;
            const barW = (v / maxVal) * (chartWidth - labelMaxWidth - valueWidth - 40);
            const isUnknown = d.views === null;
            const isHighlighted = hoverIdx === i;
            const x0 = labelMaxWidth + 10;

            return (
              <React.Fragment key={"bar-" + i}>
                {/* Category label (left, right-aligned, wraps/truncates gracefully) */}
                <text
                  x={labelMaxWidth - 8}
                  y={cy + 4}
                  fill={isHighlighted ? "#163C80" : "#475569"}
                  fontSize="11"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {d.label}
                </text>

                {/* Bar: UNKNOWN shown as dashed outline with no fill */}
                {isUnknown ? (
                  <rect
                    x={x0}
                    y={cy - barHeight / 2 + 2}
                    width={Math.min(60, chartWidth - labelMaxWidth - valueWidth - 50)}
                    height={barHeight - 4}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4,4"
                  />
                ) : (
                  <rect
                    x={x0}
                    y={cy - barHeight / 2 + 2}
                    width={barW}
                    height={barHeight - 4}
                    fill={isHighlighted ? "#0ea5e9" : "#163C80"}
                    rx={2}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onTouchStart={() => setHoverIdx(i)}
                    style={{ cursor: onItemClick ? "pointer" : "default" }}
                  />
                )}

                {/* Value label (right of bar) */}
                <text
                  x={x0 + barW + 8}
                  y={cy + 4}
                  fill={isHighlighted ? "#163C80" : "#6b7280"}
                  fontSize="10"
                  fontFamily="monospace"
                  dominantBaseline="middle"
                >
                  {isUnknown ? "UNKNOWN" : fmtNumber(v)}
                </text>
              </React.Fragment>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default AnalyticsHorizontalBarChart;
