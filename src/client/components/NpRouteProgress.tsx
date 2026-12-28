import React, { useEffect, useRef, useState } from "react";
import { useApp } from "../context/AppContext";

/**
 * Top navigation progress indicator for genuine SPA route transitions.
 *
 * Design goals (NationPath branding, #163C80):
 * - Only activates on route CHANGES (never on initial page load).
 * - Defers activation (~140ms) so extremely fast navigations never flash.
 * - Minimum/maximum display bounds: never stuck, never a lingering bar.
 * - Resets cleanly on every route change including browser back/forward (popstate).
 * - Respects prefers-reduced-motion (drops the width transition).
 * - Failed/aborted navigation: the route effect cleanup always clears timers
 *   and deactivates, so progress can never remain active after navigation.
 */
export function NpRouteProgress() {
  const { route } = useApp();
  const [active, setActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const isInitial = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };

  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    // Skip the initial mount: first paint is not an SPA transition.
    if (isInitial.current) {
      isInitial.current = false;
      setActive(false);
      setProgress(0);
      return;
    }

    clear();
    setActive(false);
    setProgress(0);

    // Deferred activation: fast navigations complete before this fires -> no flash.
    const show = setTimeout(() => {
      setActive(true);
      setProgress(40);
    }, 140);

    const finish = setTimeout(() => {
      setProgress(100);
      const hide = setTimeout(() => setActive(false), 200);
      timers.current.push(hide);
    }, 520);

    timers.current.push(show, finish);
    return () => clear();
  }, [route]);

  if (!active) return null;

  return (
    <div
      role="progressbar"
      aria-label="Navigating"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
      className="fixed top-0 left-0 right-0 z-[10000] h-[3px] overflow-hidden bg-[#E7DFD2]/30"
    >
      <div
        className={`h-full bg-[#163C80] ${reducedMotion ? "block" : "transition-all duration-500 ease-out"}`}
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
