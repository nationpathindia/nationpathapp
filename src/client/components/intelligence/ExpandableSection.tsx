import React, { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";

interface ExpandableSectionProps {
  children: React.ReactNode;
  header: React.ReactNode;
  defaultExpanded?: boolean;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  "aria-label"?: string;
  icon?: React.ReactNode;
}

export default function ExpandableSection({
  children,
  header,
  defaultExpanded = false,
  className = "",
  headerClassName = "",
  contentClassName = "",
  "aria-label": ariaLabel,
}: ExpandableSectionProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [contentHeight, setContentHeight] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (contentRef.current) {
      setContentHeight(contentRef.current.scrollHeight);
    }
  }, [children, isExpanded]);

  const handleResize = () => {
    if (isExpanded && contentRef.current) {
      setContentHeight(contentRef.current.scrollHeight);
    }
  };

  useEffect(() => {
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isExpanded]);

  const toggle = () => setIsExpanded((prev) => !prev);

  return (
    <section
      className={`relative overflow-hidden transition-all duration-300 ease-out ${className}`}
      aria-label={ariaLabel}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isExpanded}
        className={`w-full flex items-center justify-between gap-3 px-0 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#163C80] focus-visible:ring-offset-2 rounded ${headerClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0">{header}</span>
        <ChevronDown
          size={18}
          className={`shrink-0 text-[#163C80] transition-transform duration-200 ease-out ${
            isExpanded ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            ref={contentRef}
            initial={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={prefersReducedMotion
              ? { opacity: 1 }
              : { height: contentHeight, opacity: 1 }}
            exit={prefersReducedMotion
              ? { opacity: 0 }
              : { height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className={`overflow-hidden border-t border-[#E7DFD2]/60 bg-white/60 ${contentClassName}`}
          >
            <div className="pt-4 pb-2 px-0">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);
  return reduced;
}
