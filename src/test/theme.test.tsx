import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { KEYS, THEME_NAMES, themeSchema } from "../lib/storage";
import { applyMotion } from "../theme/motion";
import { THEMES, THEME_LABELS, applyTheme, contrastRatio, preferredTheme } from "../theme/themes";

describe("contrast maths", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });
});

describe.each(THEME_NAMES)("%s theme contrast", (name) => {
  const t = THEMES[name];
  const min = 4.5; // WCAG AA for text; 3:1 for borders, graphics and focus rings (below)

  it("keeps body and muted text readable on the page and on panels", () => {
    for (const text of [t.text, t.textMuted]) {
      expect(contrastRatio(text, t.bg)).toBeGreaterThanOrEqual(min);
      expect(contrastRatio(text, t.surface)).toBeGreaterThanOrEqual(min);
    }
  });

  it("keeps text on accent fills (pressed toggles, buttons, winning squares) readable", () => {
    expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(min);
  });

  it("keeps X, O and the selected tab readable on the board and panels", () => {
    for (const colour of [t.accent, t.accent2]) {
      expect(contrastRatio(colour, t.surface)).toBeGreaterThanOrEqual(min);
      expect(contrastRatio(colour, t.bg)).toBeGreaterThanOrEqual(min);
    }
  });

  it("uses different colours for X and O (the letters differ too, so colour is never the only cue)", () => {
    expect(t.accent).not.toBe(t.accent2);
  });

  it("keeps error text readable", () => {
    expect(contrastRatio(t.danger, t.surface)).toBeGreaterThanOrEqual(min);
    expect(contrastRatio(t.danger, t.bg)).toBeGreaterThanOrEqual(min);
  });

  it("keeps cell borders, chart lines and the focus ring visible (3:1)", () => {
    for (const c of [t.border, t.focus, t.accent, t.accent2]) {
      expect(contrastRatio(c, t.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(c, t.surface)).toBeGreaterThanOrEqual(3);
    }
  });

  it("applies every token as a CSS variable and sets the root attribute", () => {
    const root = document.createElement("div");
    applyTheme(name, root);
    expect(root.dataset.theme).toBe(name);
    expect(root.style.getPropertyValue("--text")).toBe(t.text);
    expect(root.style.getPropertyValue("--on-accent")).toBe(t.onAccent);
    expect(root.style.getPropertyValue("--accent2")).toBe(t.accent2);
    expect(root.style.getPropertyValue("--text-muted")).toBe(t.textMuted);
  });
});

describe("palette", () => {
  it("offers exactly Khaki, Graphite and Midnight, with no high-contrast theme", () => {
    expect([...THEME_NAMES]).toEqual(["khaki", "graphite", "midnight"]);
    expect(Object.keys(THEMES)).not.toContain("contrast");
  });

  it("uses the approved gloss backgrounds and text colours", () => {
    expect(THEMES.khaki).toMatchObject({ bg: "#d8cdae", text: "#2a2418" });
    expect(THEMES.graphite).toMatchObject({ bg: "#1e2329", surface: "#2a313a", border: "#707a8a" });
    expect(THEMES.midnight).toMatchObject({ bg: "#1b1428", text: "#ede7f6" });
  });

  it("keeps Graphite controls (cell borders, toggles) at 3:1 or more against page and tiles", () => {
    const g = THEMES.graphite;
    expect(contrastRatio(g.border, g.bg)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(g.border, g.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe("theme choice", () => {
  const media = (set: string[]) => (q: string) => ({ matches: set.includes(q) });

  it("follows the operating system on a first visit: dark gives Graphite, otherwise Khaki", () => {
    expect(preferredTheme(media([]))).toBe("khaki");
    expect(preferredTheme(media(["(prefers-color-scheme: dark)"]))).toBe("graphite");
    // More contrast is no longer a theme: it changes nothing.
    expect(preferredTheme(media(["(prefers-contrast: more)"]))).toBe("khaki");
  });

  it("switches theme from the switcher, applies it to the page and remembers it", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    expect(document.documentElement.dataset.theme).toBe("khaki");
    for (const name of THEME_NAMES) {
      await user.click(screen.getByRole("button", { name: THEME_LABELS[name] }));
      expect(document.documentElement.dataset.theme).toBe(name);
      expect(screen.getByRole("button", { name: THEME_LABELS[name] })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    expect(JSON.parse(localStorage.getItem(KEYS.theme) ?? "null")).toBe("midnight");
    unmount();
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("midnight");
  });

  it("ignores a corrupt saved theme", () => {
    localStorage.setItem(KEYS.theme, JSON.stringify("neon"));
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("khaki");
  });

  it.each([
    ["light", "khaki"],
    ["dark", "graphite"],
    ["contrast", "graphite"],
  ])("maps the old saved theme %s to %s so nothing breaks", (saved, expected) => {
    localStorage.setItem(KEYS.theme, JSON.stringify(saved));
    expect(themeSchema.parse(saved)).toBe(expected);
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe(expected);
  });

  it("does not treat inherited object keys as old themes", () => {
    expect(themeSchema.safeParse("constructor").success).toBe(false);
    expect(themeSchema.safeParse("toString").success).toBe(false);
  });
});

describe("motion toggle", () => {
  it("is static by default and the toggle starts unpressed", () => {
    render(<App />);
    expect(document.documentElement.dataset.motion).toBe("static");
    expect(screen.getByRole("button", { name: "Animated background" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("switches to animated, remembers it and can switch back", async () => {
    const user = userEvent.setup();
    render(<App />);
    const toggle = screen.getByRole("button", { name: "Animated background" });
    await user.click(toggle);
    expect(document.documentElement.dataset.motion).toBe("animated");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(localStorage.getItem(KEYS.motion) ?? "null")).toBe("animated");
    await user.click(toggle);
    expect(document.documentElement.dataset.motion).toBe("static");
  });

  it("lets reduced motion override a saved animated choice", () => {
    const root = document.createElement("div");
    const reduced = (q: string) => ({ matches: q.includes("prefers-reduced-motion") });
    applyMotion("animated", root, reduced);
    expect(root.dataset.motion).toBe("static");
    applyMotion("animated", root, () => ({ matches: false }));
    expect(root.dataset.motion).toBe("animated");
  });

  it("ignores a corrupt saved motion value", () => {
    localStorage.setItem(KEYS.motion, JSON.stringify("wild"));
    render(<App />);
    expect(document.documentElement.dataset.motion).toBe("static");
  });
});
