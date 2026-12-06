import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import ArticleIntelligenceSection from "./ArticleIntelligenceSection";

export interface FactCheckEntry {
  claim?: string;
  verdict?: string;
  status?: string;
  explanation?: string;
  note?: string;
}

interface ArticleFactCheckProps {
  factCheck?: FactCheckEntry | FactCheckEntry[] | string | null;
}

function normalizeFactChecks(input: ArticleFactCheckProps["factCheck"]): FactCheckEntry[] {
  if (!input) return [];
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return normalizeFactChecks(parsed);
    } catch {
      return [{ claim: trimmed, status: "Verified", explanation: "" }];
    }
  }
  if (Array.isArray(input)) {
    return input
      .map((item): FactCheckEntry | null => {
        if (!item) return null;
        if (typeof item === "string") return { claim: item, status: "Verified" };
        if (!item.claim && !item.verdict && !item.note && !item.explanation && !item.status) return null;
        return item;
      })
      .filter((x): x is FactCheckEntry => Boolean(x));
  }
  if (typeof input === "object") {
    if (!input.claim && !input.verdict && !input.note && !input.explanation && !input.status) return [];
    return [input];
  }
  return [];
}

function resolveTone(rawStatus?: string) {
  const s = (rawStatus || "verified").toLowerCase();
  if (s.includes("false") || s.includes("fake") || s.includes("debunk") || s.includes("mislead")) {
    return {
      label: rawStatus || "False / Misleading",
      Icon: XCircle,
      card: "border-rose-200 bg-gradient-to-br from-rose-50/90 via-white to-rose-50/40",
      rails: ["bg-rose-700", "bg-rose-500", "bg-rose-300"],
      badge: "bg-rose-100 text-rose-800 border-rose-300",
      iconColor: "text-rose-600",
    };
  }
  if (s.includes("part") || s.includes("context") || s.includes("unver") || s.includes("mix")) {
    return {
      label: rawStatus || "Partly True / Needs Context",
      Icon: AlertTriangle,
      card: "border-amber-200 bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40",
      rails: ["bg-amber-600", "bg-amber-400", "bg-amber-200"],
      badge: "bg-amber-100 text-amber-900 border-amber-300",
      iconColor: "text-amber-600",
    };
  }
  return {
    label: rawStatus || "Verified",
    Icon: CheckCircle2,
    card: "border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40",
    rails: ["bg-emerald-700", "bg-emerald-500", "bg-emerald-300"],
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
    iconColor: "text-emerald-600",
  };
}

export default function ArticleFactCheck({ factCheck }: ArticleFactCheckProps) {
  const items = normalizeFactChecks(factCheck);
  if (items.length === 0) return null;

  return (
    <ArticleIntelligenceSection
      title="Fact Check & Verification"
      subtitle="Primary Record Audit"
      accentColor="bg-emerald-600"
    >
      <div className="space-y-3">
        {items.map((item, idx) => {
          const tone = resolveTone(item.status || item.verdict);
          const { Icon } = tone;
          const headline = item.claim || item.verdict || "Verification Assessment";
          const detail = item.explanation || item.note || "";

          return (
            <div
              key={idx}
              className={`relative overflow-hidden rounded-2xl border shadow-sm ${tone.card}`}
            >
              {/* 3-line semantic color rail */}
              <div className="absolute left-0 top-0 bottom-0 flex w-2.5" aria-hidden="true">
                <span className={`w-1 ${tone.rails[0]}`} />
                <span className={`w-[3px] ${tone.rails[1]}`} />
                <span className={`w-[3px] ${tone.rails[2]}`} />
              </div>

              <div className="pl-7 pr-5 sm:pl-9 sm:pr-6 py-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${tone.badge}`}
                  >
                    <Icon size={13} className={tone.iconColor} />
                    {tone.label}
                  </span>
                  {item.verdict && item.claim && (
                    <span className="text-xs font-semibold text-[#334155]">{item.verdict}</span>
                  )}
                </div>

                <p className="text-sm sm:text-[15px] font-bold text-[#111827] leading-snug">
                  {headline}
                </p>

                {detail && (
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {detail}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ArticleIntelligenceSection>
  );
}
