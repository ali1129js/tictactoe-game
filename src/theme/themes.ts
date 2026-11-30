import type { ThemeName } from "../lib/storage";

export interface ThemeTokens {
  bg: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
  /** Player X, selected controls, the main chart line. */
  accent: string;
  onAccent: string;
  /** Player O and the bot. */
  accent2: string;
  focus: string;
  danger: string;
}

export const THEME_LABELS: Readonly<Record<ThemeName, string>> = {
  khaki: "Khaki",
  graphite: "Graphite",
  midnight: "Midnight",
};

/**
 * Single source of truth for colours: applied as CSS variables, and checked by the contrast tests.
 * Backgrounds are the approved gloss palette; accents are Cobalt, Saffron and Jade tuned per theme
 * so that text and graphics meet WCAG AA (borders, focus rings and graphics 3:1).
 */
export const THEMES: Readonly<Record<ThemeName, ThemeTokens>> = {
  khaki: {
    bg: "#d8cdae",
    surface: "#f1ebd9",
    text: "#2a2418",
    textMuted: "#554a32",
    border: "#6a5f44",
    accent: "#1f49b8",
    onAccent: "#ffffff",
    accent2: "#a3213a",
    focus: "#1b3fa0",
    danger: "#9c1c32",
  },
  graphite: {
    bg: "#1e2329",
    surface: "#2a313a",
    text: "#e8ecf1",
    textMuted: "#b3bcc8",
    border: "#707a8a",
    accent: "#6f9bff",
    onAccent: "#0b1220",
    accent2: "#ffc247",
    focus: "#ffd166",
    danger: "#ff9aa6",
  },
  midnight: {
    bg: "#1b1428",
    surface: "#2a2040",
    text: "#ede7f6",
    textMuted: "#b9aecf",
    border: "#8a7ba6",
    accent: "#7fa2ff",
    onAccent: "#0e0a18",
    accent2: "#4fd6b0",
    focus: "#ffd166",
    danger: "#ff9aa6",
  },
};

export function applyTheme(name: ThemeName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = name;
  const tokens = THEMES[name];
  for (const [key, value] of Object.entries(tokens)) {
    root.style.setProperty(`--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value);
  }
  root.style.colorScheme = name === "khaki" ? "light" : "dark";
}

/** First visit: a dark operating system gets Graphite (the calmer of the two dark themes), otherwise Khaki. */
export function preferredTheme(
  match: (q: string) => { matches: boolean } = (q) => window.matchMedia(q),
): ThemeName {
  return match("(prefers-color-scheme: dark)").matches ? "graphite" : "khaki";
}

/* WCAG 2.x relative luminance and contrast ratio. */
function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
