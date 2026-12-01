import { emptyBoard, isOver, nextPlayer, play, winner } from "../../lib/c4/engine";
import type { Board, Player } from "../../lib/c4/engine";
import type { C4Decision } from "../../lib/c4/ai";

export interface Scores {
  you: number;
  ai: number;
  draws: number;
}

export interface C4State {
  board: Board;
  human: Player;
  scores: Scores;
  /** Last column played, and by whom. */
  last: { col: number; by: "human" | "ai" } | null;
  /** The AI's most recent decision, for the status panel. */
  decision: C4Decision | null;
}

export type C4Action =
  | { type: "drop"; col: number; by: "human" | "ai"; decision?: C4Decision }
  | { type: "new" }
  | { type: "configure"; human: Player };

const ZERO: Scores = { you: 0, ai: 0, draws: 0 };

export function initialC4(human: Player): C4State {
  return { board: emptyBoard(), human, scores: ZERO, last: null, decision: null };
}

export function c4Reducer(state: C4State, action: C4Action): C4State {
  switch (action.type) {
    case "new":
      return { ...state, board: emptyBoard(), last: null, decision: null };
    case "configure":
      return initialC4(action.human);
    case "drop": {
      if (isOver(state.board)) return state;
      const mover = nextPlayer(state.board);
      // Only the side whose turn it is may move.
      if ((action.by === "human") !== (mover === state.human)) return state;
      let board: Board;
      try {
        board = play(state.board, action.col, mover);
      } catch {
        return state; // full column: ignore
      }
      let scores = state.scores;
      if (isOver(board)) {
        const won = winner(board);
        scores =
          won === null
            ? { ...scores, draws: scores.draws + 1 }
            : won === state.human
              ? { ...scores, you: scores.you + 1 }
              : { ...scores, ai: scores.ai + 1 };
      }
      return {
        ...state,
        board,
        scores,
        last: { col: action.col, by: action.by },
        decision: action.decision ?? state.decision,
      };
    }
  }
}
