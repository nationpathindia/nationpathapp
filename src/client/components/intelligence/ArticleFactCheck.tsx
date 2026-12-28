import { ShieldCheck, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import ExpandableSection from "./ExpandableSection";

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
      accentColor: "#EF4444",
      accentBg: "#FEF2F2",
      borderColor: "#FECACA",
      textColor: "#B91C1C",
    };
  }
  if (s.includes("part") || s.includes("context") || s.includes("unver") || s.includes("mix")) {
    return {
      label: rawStatus || "Partly True / Needs Context",
      Icon: AlertTriangle,
      accentColor: "#F59E0B",
      accentBg: "#FFFBEB",
      borderColor: "#FED7AA",
      textColor: "#B45309",
    };
  }
  return {
    label: rawStatus || "Verified",
    Icon: CheckCircle2,
    accentColor: "#16A34A",
    accentBg: "#ECFDF5",
    borderColor: "#BBF7D0",
    textColor: "#15803D",
  };
}

export default function ArticleFactCheck({ factCheck }: ArticleFactCheckProps) {
  const items = normalizeFactChecks(factCheck);
  if (items.length === 0) return null;

  return (
    <ExpandableSection
      header={
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#15803D]/15 to-[#16A34A]/15 border border-[#15803D]/30 flex items-center justify-center shrink-0">
              <ShieldCheck size={17} className="text-[#16A34A]" />
            </div>
            <span className="absolute left-0 top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#15803D] to-transparent ml-[3px]" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#15803D]">
              VERIFICATION DESK
            </p>
            <h3 className="text-base sm:text-lg font-bold text-[#111111] font-serif mt-0.5 tracking-tight">
              Fact Check &amp; Verification
            </h3>
          </div>
        </div>
      }
      defaultExpanded={false}
      aria-label="Fact check and verification"
      className="border-b border-[#E7DFD2]"
      headerClassName="py-2"
    >
      <div className="space-y-4">
        {items.map((item, idx) => {
          const tone = resolveTone(item.status || item.verdict);
          const { Icon } = tone;
          const headline = item.claim || item.verdict || "Verification Assessment";
          const detail = item.explanation || item.note || "";

          return (
            <article
              key={idx}
              className={`relative pl-4 border-l-2 ${tone.borderColor} hover:border-opacity-75 transition-colors rounded-r-xl bg-[${tone.accentBg}] hover:bg-opacity-80`}
              style={{ borderLeftColor: tone.accentColor }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider"
                    style={{ backgroundColor: tone.accentBg, borderColor: tone.borderColor, color: tone.textColor }}>
                    <Icon size={11} style={{ color: tone.accentColor }} />
                    {tone.label}
                  </span>
                </div>
                {item.verdict && item.claim && (
                  <span className="text-xs font-semibold text-[#334155] shrink-0">{item.verdict}</span>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="shrink-0 mt-0.5 w-6 h-6 rounded-full bg-[#15803D]/10 text-[#15803D] font-extrabold text-[10px] flex items-center justify-center border border-[#15803D]/20">
                    C
                  </span>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#15803D]/80 mb-1">
                      Claim
                    </span>
                    <p className="text-sm sm:text-[15px] font-bold text-[#111827] leading-snug text-wrap-pretty">
                      {headline}
                    </p>
                  </div>
                </div>

                {detail && (
                  <div className="pl-9 pt-3 border-l-2 border-[#CBD5E1]/40">
                    <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#64748B] mb-1.5">
                      Supporting Evidence
                    </span>
                    <p className="text-xs sm:text-sm text-[#475569] leading-relaxed text-wrap-pretty">
                      {detail}
                    </p>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </ExpandableSection>
  );
}
