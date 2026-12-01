import { z } from "zod";
import { LEVELS } from "./c4/ai";
import { DIFFICULTIES } from "./ttt/ai";
import { MOVES } from "./rps/game";
import { MODEL_KINDS, ORDERS } from "./rps/models";

export const THEME_NAMES = ["khaki", "graphite", "midnight"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const MOTIONS = ["static", "animated"] as const;
export type Motion = (typeof MOTIONS)[number];

export const GAME_IDS = ["tictactoe", "rps", "connect4"] as const;
export type GameId = (typeof GAME_IDS)[number];

/**
 * Themes saved by the first release (light, dark, high contrast) still load: light becomes Khaki,
 * dark and the removed High contrast theme become Graphite. Unknown values are rejected as before.
 */
export const LEGACY_THEMES: Readonly<Record<string, ThemeName>> = {
  light: "khaki",
  dark: "graphite",
  contrast: "graphite",
};

export const themeSchema = z.preprocess(
  (v) => (typeof v === "string" && Object.hasOwn(LEGACY_THEMES, v) ? LEGACY_THEMES[v] : v),
  z.enum(THEME_NAMES),
) as z.ZodType<ThemeName>;
export const motionSchema = z.enum(MOTIONS);
export const gameSchema = z.enum(GAME_IDS);

const orderSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export const tttSettingsSchema = z.object({
  difficulty: z.enum(DIFFICULTIES),
  /** Who moves first (and so plays X). */
  first: z.enum(["you", "ai"]),
  showWhy: z.boolean(),
});
export type TttSettings = z.infer<typeof tttSettingsSchema>;

export const c4SettingsSchema = z.object({
  level: z.enum(LEVELS),
  /** Who moves first (and so plays X, the solid disc). */
  first: z.enum(["you", "ai"]),
});
export type C4Settings = z.infer<typeof c4SettingsSchema>;

const moveSchema = z.enum(MOVES);

/** A stored RPS round: the score plus the model's view at the time, enough to rebuild n-grams. */
export const rpsRoundSchema = z.object({
  player: moveSchema,
  bot: moveSchema,
  outcome: z.enum(["player", "bot", "tie"]),
  prediction: z.object({
    probs: z.object({
      rock: z.number(),
      paper: z.number(),
      scissors: z.number(),
    }),
    source: z.string(),
  }),
  expected: moveSchema.nullable(),
  confidence: z.number(),
});

export const rpsSettingsSchema = z.object({
  model: z.enum(MODEL_KINDS),
  order: orderSchema,
  showPrediction: z.boolean(),
  /** Older saves omitted this; missing rounds become an empty history. */
  rounds: z.array(rpsRoundSchema).default([]),
});
export type RpsSettings = z.infer<typeof rpsSettingsSchema>;

export const DEFAULT_TTT: TttSettings = { difficulty: "perfect", first: "you", showWhy: false };
export const DEFAULT_C4: C4Settings = { level: "medium", first: "you" };
export const DEFAULT_RPS: RpsSettings = {
  model: "markov",
  order: ORDERS[1],
  showPrediction: true,
  rounds: [],
};

/** Versioned keys, so a future shape change can ignore old data instead of crashing on it. */
export const KEYS = {
  theme: "arcade.v1.theme",
  motion: "arcade.v1.motion",
  game: "arcade.v1.game",
  ttt: "arcade.v1.ttt",
  rps: "arcade.v1.rps",
  c4: "arcade.v1.c4",
} as const;

/** Reads and validates a value; anything missing, corrupt or of the wrong shape gives the fallback. */
export function readStored<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

/** Storage can be full or blocked (private mode); the app still works, it just forgets. */
export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
