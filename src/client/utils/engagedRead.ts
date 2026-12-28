// Engaged Reads (AW Stage 5): a deliberately separate first-party metric.
// A page view is NOT an engaged read. Qualification (pure, DOM-free state
// machine — driven by the article page with interval ticks + scroll depth):
//   * at least ENGAGED_MIN_ACTIVE_MS of ACTIVE time — time only accrues
//     while the document is visible; backgrounded/hidden time never counts,
//     and a single tick jump is capped so throttled timers cannot inflate it;
//   * AND at least ENGAGED_MIN_SCROLL_PCT maximum page scroll reached.
// Fires at most once per tracker instance (one per article mount; a route
// change creates a fresh tracker, so revisiting re-measures honestly).
// No raw IP/UA or personal data is involved — the resulting event travels
// the existing privacy-safe analytics pipeline (pseudonymous visitor hash).
export const ENGAGED_MIN_ACTIVE_MS = 30_000;
export const ENGAGED_MIN_SCROLL_PCT = 50;
const MAX_TICK_CREDIT_MS = 5_000;

export interface EngagedReadQualification {
  activeSeconds: number;
  activeMs: number;
  scrollPct: number;
}

export class EngagedReadTracker {
  private accumulatedActiveMs = 0;
  private lastTickMs: number | null = null;
  private maxScrollPct = 0;
  private firedFlag = false;
  private readonly minActiveMs: number;
  private readonly minScrollPct: number;

  constructor(opts?: { minActiveMs?: number; minScrollPct?: number }) {
    this.minActiveMs = opts?.minActiveMs ?? ENGAGED_MIN_ACTIVE_MS;
    this.minScrollPct = opts?.minScrollPct ?? ENGAGED_MIN_SCROLL_PCT;
  }

  recordScroll(pct: number): void {
    if (!Number.isFinite(pct)) return;
    const clamped = Math.min(100, Math.max(0, pct));
    if (clamped > this.maxScrollPct) this.maxScrollPct = clamped;
  }

  advance(nowMs: number, isVisible: boolean): EngagedReadQualification | null {
    if (this.lastTickMs !== null && isVisible) {
      const delta = nowMs - this.lastTickMs;
      if (delta > 0) this.accumulatedActiveMs += Math.min(delta, MAX_TICK_CREDIT_MS);
    }
    this.lastTickMs = nowMs;
    if (this.firedFlag) return null;
    if (this.accumulatedActiveMs >= this.minActiveMs && this.maxScrollPct >= this.minScrollPct) {
      this.firedFlag = true;
      return {
        activeSeconds: Math.floor(this.accumulatedActiveMs / 1000),
        activeMs: this.accumulatedActiveMs,
        scrollPct: Math.round(this.maxScrollPct),
      };
    }
    return null;
  }

  get hasFired(): boolean {
    return this.firedFlag;
  }

  get state(): { activeMs: number; maxScrollPct: number } {
    return { activeMs: this.accumulatedActiveMs, maxScrollPct: this.maxScrollPct };
  }
}
