import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MessageSquare, ChevronDown, CircleHelp } from "lucide-react";

export interface FaqItem {
  question: string;
  answer: string;
}

interface ArticleFaqProps {
  items: FaqItem[];
}

export default function ArticleFaq({ items }: ArticleFaqProps) {
  const safeItems: FaqItem[] = Array.isArray(items) ? items : [];
  if (safeItems.length === 0) return null;

  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  function useReducedMotion(): boolean {
    const [reduced, setReduced] = useState(false);
    if (typeof window !== "undefined") {
      useState(() => {
        const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReduced(mediaQuery.matches);
        const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
        mediaQuery.addEventListener("change", handler);
        return () => mediaQuery.removeEventListener("change", handler);
      });
    }
    return reduced;
  }

  return (
    <section
      aria-label="Frequently asked questions"
      className="border-t border-[#E7DFD2] pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#163C80]/10 to-[#2563EB]/10 border border-[#163C80]/20 flex items-center justify-center shrink-0">
              <MessageSquare size={20} className="text-[#163C80]" />
            </div>
            <span className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#EA661B] ring-2 ring-white" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#163C80]">
              READER QUESTIONS
            </p>
            <h3 className="text-lg sm:text-xl font-bold text-[#111111] font-serif mt-1 tracking-tight">
              Frequently Asked Questions
            </h3>
          </div>
        </div>
        <span className="px-3 py-1 rounded-md bg-[#FAF7F1] border border-[#E7DFD2] text-[11px] font-semibold text-[#8B6A25] tabular-nums shrink-0">
          {safeItems.length} {safeItems.length === 1 ? "Question" : "Questions"}
        </span>
      </div>

      <div className="space-y-2" role="list">
        {safeItems.map((faq, idx) => {
          const isOpen = openIdx === idx;
          const hasAnswer = Boolean(faq.answer && faq.answer.trim());
          return (
            <div
              key={idx}
              className="relative overflow-hidden rounded-xl border border-[#E7DFD2] bg-white transition-all hover:border-[#163C80]/30"
              role="listitem"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                aria-expanded={isOpen}
                aria-controls={`faq-answer-${idx}`}
                id={`faq-question-${idx}`}
                className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left text-sm sm:text-[15px] font-semibold text-[#111111] hover:text-[#163C80] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#163C80] focus-visible:ring-offset-2"
              >
                <span className="inline-flex items-center gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full border border-[#163C80]/20 bg-[#163C80]/5 text-[#163C80] font-extrabold text-[11px] flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="text-wrap-balance">{faq.question}</span>
                </span>
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-[#163C80] transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen && hasAnswer && (
                  <motion.div
                    id={`faq-answer-${idx}`}
                    role="region"
                    aria-labelledby={`faq-question-${idx}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="overflow-hidden border-t border-[#E7DFD2]/60 bg-white/60"
                  >
                    <div className="px-5 py-4">
                      <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#64748B] mb-1.5">
                        Answer
                      </span>
                      <p className="text-sm text-[#475569] leading-relaxed text-wrap-pretty">
                        {faq.answer}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
