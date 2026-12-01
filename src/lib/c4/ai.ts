import {
  CONNECT,
  COLS,
  LINES,
  ROWS,
  SIZE,
  dropRow,
  index,
  legalMoves,
  other,
  winner,
} from "./engine";
import type { Board, Cell, Player } from "./engine";

/**
 * Depth-limited minimax with alpha-beta pruning (written as negamax: one function, and the score
 * flips sign each ply because a good position for one side is a bad one for the other).
 *
 * Connect Four is too big to search to the end in a browser, so the search stops after `depth`
 * plies and scores the position with `evaluate` below. A real win found inside the horizon beats
 * any heuristic score, and a faster win beats a slower one.
 */

export const LEVELS = ["easy", "medium", "hard"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABELS: Readonly<Record<Level, string>> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

/** Plies searched per level. Even the easy level looks 2 plies, so it still sees a one-move threat. */
export const LEVEL_DEPTH: Readonly<Record<Level, number>> = {
  easy: 2,
  medium: 4,
  hard: 6,
};

/** A won game. Larger than any heuristic total, which stays well under 1,000 on a 7×6 board. */
export const WIN_SCORE = 100_000;

/**
 * Evaluation weights. Every one of the 69 four-cell windows (`LINES`) that holds discs of only
 * one side counts for that side; a window with both colours can never be won and counts 0.
 *
 * - CENTRE: each disc in the middle column. That column is part of more winning windows than
 *   any other (it touches every horizontal window that crosses the board), so owning it early
 *   pays off.
 * - TWO / THREE: a window with 2 or 3 of my discs and the rest empty, a run that could still
 *   become four.
 * - The opponent's open threes count a little more than mine (THREE_AGAINST), so with nothing
 *   forced the AI prefers to defuse a threat over building its own of the same size.
 * - Four in a row is not scored here: the search sees it as a win (`WIN_SCORE`).
 */
export const WEIGHTS = {
  CENTRE: 3,
  TWO: 2,
  THREE: 5,
  THREE_AGAINST: 6,
} as const;

const CENTRE_COL = Math.floor(COLS / 2);

/** Static score of `board` from `me`'s point of view. Positive is good for `me`. */
export function evaluate(board: readonly Cell[], me: Player): number {
  const them = other(me);
  let score = 0;
  for (let r = 0; r < ROWS; r++) {
    const c = board[index(r, CENTRE_COL)];
    if (c === me) score += WEIGHTS.CENTRE;
    else if (c === them) score -= WEIGHTS.CENTRE;
  }
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const i of line) {
      const c = board[i];
      if (c === me) mine++;
      else if (c === them) theirs++;
    }
    if (mine > 0 && theirs > 0) continue;
    if (mine === CONNECT - 1) score += WEIGHTS.THREE;
    else if (mine === CONNECT - 2) score += WEIGHTS.TWO;
    else if (theirs === CONNECT - 1) score -= WEIGHTS.THREE_AGAINST;
    else if (theirs === CONNECT - 2) score -= WEIGHTS.TWO;
  }
  return score;
}

/** Columns searched centre-first (3, 2, 4, 1, 5, 0, 6): good moves first make alpha-beta prune more. */
export const SEARCH_ORDER: readonly number[] = [...Array(COLS).keys()].sort(
  (a, b) => Math.abs(a - CENTRE_COL) - Math.abs(b - CENTRE_COL) || a - b,
);

interface Counter {
  nodes: number;
}

/** Negamax value of `board` for `turn` (the side to move), `ply` plies below the root. */
function negamax(
  board: Cell[],
  turn: Player,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
  counter: Counter,
): number {
  counter.nodes++;
  // The previous move may have won: that is a loss for the side to move. Faster losses score lower.
  if (winner(board) === other(turn)) return ply - WIN_SCORE;
  if (depth === 0) return evaluate(board, turn);
  let best = -Infinity;
  let moved = false;
  for (const col of SEARCH_ORDER) {
    const row = dropRow(board, col);
    if (row === -1) continue;
    moved = true;
    const i = index(row, col);
    board[i] = turn;
    const value = -negamax(board, other(turn), depth - 1, ply + 1, -beta, -alpha, counter);
    board[i] = null;
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return moved ? best : 0; // a full board with no winner is a draw
}

export interface C4Decision {
  /** Column, 0-based. */
  move: number;
  /** From the AI's point of view: near WIN_SCORE is a forced win it can see, near -WIN_SCORE a forced loss. */
  score: number;
  depth: number;
  /** Positions visited by the search. */
  nodes: number;
}

/**
 * Picks a column for `player`, searching `depth` plies. Ties go to the column nearest the centre
 * (the search order), so the AI is deterministic and testable.
 */
export function chooseColumn(board: readonly Cell[], player: Player, depth: number): C4Decision {
  if (depth < 1) throw new Error("chooseColumn: depth must be at least 1");
  if (board.length !== SIZE) throw new Error("chooseColumn: bad board size");
  const moves = legalMoves(board);
  if (moves.length === 0) throw new Error("chooseColumn: no legal moves");
  const work: Board = [...board];
  const counter: Counter = { nodes: 0 };
  let bestMove = -1;
  let bestScore = -Infinity;
  let alpha = -Infinity;
  for (const col of SEARCH_ORDER) {
    const row = dropRow(work, col);
    if (row === -1) continue;
    const i = index(row, col);
    work[i] = player;
    const value = -negamax(work, other(player), depth - 1, 1, -Infinity, -alpha, counter);
    work[i] = null;
    if (value > bestScore) {
      bestScore = value;
      bestMove = col;
    }
    if (bestScore > alpha) alpha = bestScore;
  }
  return { move: bestMove, score: bestScore, depth, nodes: counter.nodes };
}

/** Plain-language reading of a decision's score, for the status panel. */
export function describeDecision(d: C4Decision): string {
  if (d.score >= WIN_SCORE - SIZE) {
    const plies = WIN_SCORE - d.score;
    if (plies === 1) return "This move wins.";
    return `It sees a forced win in ${Math.ceil(plies / 2)} of its moves.`;
  }
  if (d.score <= -(WIN_SCORE - SIZE)) return "It sees that you can force a win.";
  return `No forced result within ${d.depth} plies; position score ${d.score > 0 ? "+" : ""}${d.score}.`;
}
