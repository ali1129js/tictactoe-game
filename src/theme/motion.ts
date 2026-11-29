import type { Motion } from "../lib/storage";

const REDUCE = "(prefers-reduced-motion: reduce)";

/** Reduced motion always wins over the saved choice. */
export function effectiveMotion(
  stored: Motion,
  match: (q: string) => { matches: boolean } = (q) => window.matchMedia(q),
): Motion {
  return match(REDUCE).matches ? "static" : stored;
}

/** The background only moves when the page says so: data-motion="animated" on the root element. */
export function applyMotion(
  stored: Motion,
  root: HTMLElement = document.documentElement,
  match?: (q: string) => { matches: boolean },
): void {
  root.dataset.motion = effectiveMotion(stored, match);
}
