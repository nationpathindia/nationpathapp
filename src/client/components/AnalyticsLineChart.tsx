import React, { useCallback, useMemo, useState } from "react";

export interface AnalyticsLineDatum {
  date: string; // YYYY-MM-DD
  views: number | null; // null = UNKNOWN (no rollup), never zero-filled
}

interface AnalyticsLineChartProps {
  title: string;
  data: AnalyticsLineDatum[];
  valueLabel?: string;
  emptyMessage?: string;
  height?: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function fmtDate(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  const m = MONTHS[d.getUTCMonth()];
  const day = d.getUTCDate();
  return `${m} ${day}`;
}

function fmtLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  const m = MONTHS[d.getUTCMonth()];
  const day = d.getUTCDate();
  return `${day} ${m}`;
}

function fmtNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN");
}

export function AnalyticsLineChart({
  title,
  data,
  valueLabel = "views",
  emptyMessage = "No recorded daily rollups in this window (unknown, not zero).",
  height = 220,
}: AnalyticsLineChartProps) {
  const pts = (Array.isArray(data) ? data : []).filter(
    (d) => !!d && typeof d.date === "string" && (typeof d.views === "number" || d.views === null),
  );

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const valid = pts
    .map((d, idx) => ({ d, idx }))
    .filter((p) => p.d.views !== null);
  const maxVal = valid.length > 0 ? Math.max(1, ...valid.map((p) => p.d.views!)) : 1;
  const total = valid.reduce((sum, p) => sum + (p.d.views || 0), 0);
  const hasUnknown = pts.some((d) => d.views === null);

  if (pts.length === 0) {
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

  // X scale: index-based (ordinal) over all points including UNKNOWNs
  const n = pts.length;
  const padding = 56; // left for Y labels + right padding
  const bottom = 42; // X labels + axis
  const top = 24; // headroom
  const right = 24;
  const width = Math.max(320, n * 34 + padding + right);

  const xFor = (i: number) => padding + (i / Math.max(1, n - 1)) * (width - padding - right);
  const yFor = (v: number) => height - bottom - (v / maxVal) * (height - bottom - top);

  // Determine which X labels to show (avoid crowding)
  const step = Math.max(1, Math.floor(n / 8));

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
      <div className="relative" style={{ width, height }}>
        <svg
          width={width}
          height={height}
          className="block"
          style={{ width: "100%", height: "auto", display: "block" }}
        >
          <defs>
            <linearGradient id="grad-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#163C80" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#163C80" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Y axis grid lines + labels */}
          {[0, Math.round(maxVal / 2), maxVal].filter((v, i, a) => a.indexOf(v) === i).map((v) => {
            const y = yFor(v);
            return (
              <React.Fragment key={v}>
                <line
                  x1={padding}
                  x2={width - right}
                  y1={y}
                  y2={y}
                  stroke="#E7DFD2"
                  strokeWidth={1}
                />
                <text
                  x={padding - 6}
                  y={y + 4}
                  fill="#8b8f97"
                  fontSize="10"
                  fontFamily="monospace"
                  textAnchor="end"
                >
                  {fmtNumber(v)}
                </text>
              </React.Fragment>
            );
          })}

          {/* Area fill: only over valid (non-null) segments; gaps break the area */}
          {valid.length > 1 && (
            <polygon
              points={[
                ...valid.map((p) => `${xFor(p.idx)},${yFor(p.d.views!)}`),
                ...valid.slice().reverse().map((p) => `${xFor(p.idx)},${height - bottom}`),
              ].join(" ")}
              fill="url(#grad-area)"
            />
          )}

          {/* Line: connects valid points; nulls create gaps */}
          {valid.map((p, vi) => {
            const prev = vi > 0 ? valid[vi - 1] : null;
            return (
              <React.Fragment key={p.idx}>
                {prev && (
                  <line
                    x1={xFor(prev.idx)}
                    y1={yFor(prev.d.views!)}
                    x2={xFor(p.idx)}
                    y2={yFor(p.d.views!)}
                    stroke="#163C80"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                <circle
                  cx={xFor(p.idx)}
                  cy={yFor(p.d.views!)}
                  r={3.5}
                  fill="#163C80"
                  stroke="#ffffff"
                  strokeWidth={2}
                  onMouseEnter={() => setHoverIdx(p.idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onTouchStart={() => setHoverIdx(p.idx)}
                />
              </React.Fragment>
            );
          })}

          {/* X axis labels */}
          {pts.map((d, i) => {
            if (i % step !== 0 && i !== n - 1) return null;
            const x = xFor(i);
            return (
              <text
                key={i}
                x={x}
                y={height - bottom + 16}
                fill="#8b8f97"
                fontSize="10"
                fontFamily="monospace"
                textAnchor="middle"
              >
                {fmtLabel(d.date)}
              </text>
            );
          })}
          <line x1={padding} x2={width - right} y1={height - bottom} y2={height - bottom} stroke="#E7DFD2" strokeWidth={1} />
        </svg>

        {/* Tooltip */}
        {hoverIdx !== null && pts[hoverIdx] && (
          <div
            className="absolute flex items-center gap-2 bg-white border border-slate-200 px-2 py-1 text-xs shadow-md"
            style={{
              left: xFor(hoverIdx),
              top: 10,
              transform: "translateX(-50%) translateY(-100%)",
              pointerEvents: "none",
            }}
          >
            <span className="font-mono text-[var(--admin-text-muted)]">{fmtLabel(pts[hoverIdx].date)}</span>
            <span className="font-mono font-bold text-[var(--admin-primary)]">
              {pts[hoverIdx].views === null ? "UNKNOWN" : fmtNumber(pts[hoverIdx].views) + " " + valueLabel}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default AnalyticsLineChart;
