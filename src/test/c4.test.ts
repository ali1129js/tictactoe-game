import { describe, expect, it } from "vitest";
import {
  COLS,
  LINES,
  ROWS,
  dropRow,
  emptyBoard,
  index,
  isFull,
  isOver,
  legalMoves,
  nextPlayer,
  parseBoard,
  play,
  winner,
  winnerLine,
} from "../lib/c4/engine";
import type { Board } from "../lib/c4/engine";
import {
  LEVELS,
  LEVEL_DEPTH,
  SEARCH_ORDER,
  WEIGHTS,
  WIN_SCORE,
  chooseColumn,
  evaluate,
} from "../lib/c4/ai";
import { c4Reducer, initialC4 } from "../games/c4/state";

describe("Connect Four engine", () => {
  it("has 69 winning lines of four", () => {
    expect(LINES).toHaveLength(69);
    for (const line of LINES) expect(new Set(line).size).toBe(4);
  });

  it("drops discs to the lowest empty row and alternates X then O", () => {
    let b = emptyBoard();
    expect(nextPlayer(b)).toBe("X");
    b = play(b, 3, "X");
    expect(b[index(ROWS - 1, 3)]).toBe("X");
    expect(nextPlayer(b)).toBe("O");
    b = play(b, 3, "O");
    expect(b[index(ROWS - 2, 3)]).toBe("O");
    expect(dropRow(b, 3)).toBe(ROWS - 3);
  });

  it("lists every column as legal on an empty board and drops a full column", () => {
    expect(legalMoves(emptyBoard())).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const b = parseBoard(["O......", "X......", "O......", "X......", "O......", "X......"]);
    expect(dropRow(b, 0)).toBe(-1);
    expect(legalMoves(b)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("rejects illegal moves: full column, off the board, wrong turn, finished game", () => {
    const full = parseBoard(["O......", "X......", "O......", "X......", "O......", "X......"]);
    expect(() => play(full, 0, "X")).toThrow(/full/);
    expect(() => play(emptyBoard(), 7, "X")).toThrow();
    expect(() => play(emptyBoard(), -1, "X")).toThrow();
    expect(() => play(emptyBoard(), 0, "O")).toThrow(/turn/);
    const won = parseBoard([".......", ".......", ".......", ".......", "OOO....", "XXXX..."]);
    expect(() => play(won, 5, "O")).toThrow(/over/);
    expect(legalMoves(won)).toEqual([]);
  });

  it("detects horizontal, vertical and both diagonal wins", () => {
    const cases: [string[], number[]][] = [
      [
        [".......", ".......", ".......", ".......", "OOO....", "XXXX..."],
        [35, 36, 37, 38],
      ],
      [
        [".......", ".......", "X......", "XO.....", "XO.....", "XO....."],
        [14, 21, 28, 35],
      ],
      [
        [".......", ".......", "...X...", "..XO...", ".XOO...", "XOXO..."],
        [35, 29, 23, 17],
      ],
      [
        [".......", ".......", "X......", "OX.....", "OOX....", "XOOX..X"],
        [14, 22, 30, 38],
      ],
    ];
    for (const [rows, cells] of cases) {
      const b = parseBoard(rows);
      expect(winner(b)).toBe("X");
      expect([...(winnerLine(b)?.line ?? [])].sort((a, c) => a - c)).toEqual(
        [...cells].sort((a, c) => a - c),
      );
      expect(isOver(b)).toBe(true);
    }
  });

  it("does not count three in a row as a win", () => {
    const b = parseBoard([".......", ".......", ".......", ".......", "OOO....", "XXX...."]);
    expect(winner(b)).toBeNull();
    expect(isOver(b)).toBe(false);
  });

  it("detects a draw on a full board with no four in a row", () => {
    // Columns stacked in pairs so no line of four forms in any direction.
    const b = parseBoard(["XXOOXXO", "OOXXOOX", "XXOOXXO", "OOXXOOX", "XXOOXXO", "OOXXOOX"]);
    expect(isFull(b)).toBe(true);
    expect(winner(b)).toBeNull();
    expect(isOver(b)).toBe(true);
    expect(legalMoves(b)).toEqual([]);
  });
});

describe("Connect Four evaluation", () => {
  it("is zero on an empty board and symmetric between the players", () => {
    expect(evaluate(emptyBoard(), "X")).toBe(0);
    const b = parseBoard([".......", ".......", ".......", ".......", "...O...", "..XX..."]);
    // X's view of the board is O's view negated, apart from the extra weight on the opponent's threes.
    expect(evaluate(b, "X")).toBe(-evaluate(b, "O"));
  });

  it("rewards the centre column", () => {
    const centre = play(emptyBoard(), 3, "X");
    const edge = play(emptyBoard(), 0, "X");
    expect(evaluate(centre, "X")).toBeGreaterThan(evaluate(edge, "X"));
    expect(evaluate(centre, "X")).toBeGreaterThanOrEqual(WEIGHTS.CENTRE);
  });

  it("scores an open three above an open two", () => {
    const two = parseBoard([".......", ".......", ".......", ".......", "OO.....", "XX....."]);
    const three = parseBoard([".......", ".......", ".......", "O......", "OO.....", "XXX...."]);
    expect(evaluate(three, "X")).toBeGreaterThan(evaluate(two, "X"));
  });

  it("searches the centre column first", () => {
    expect(SEARCH_ORDER).toEqual([3, 2, 4, 1, 5, 0, 6]);
  });
});

describe("Connect Four AI", () => {
  // X to move with three in a row on the bottom: column 4 (index 3) wins at once.
  const winNow = parseBoard([".......", ".......", ".......", ".......", "OOO....", "XXX...."]);
  // O to move; X threatens four on the bottom row at column 4 (index 3). O must block there.
  const blockNow = parseBoard([".......", ".......", ".......", ".......", "......O", "XXX...O"]);
  // O to move; X has a vertical three in column 6 (index 5).
  const blockVertical = parseBoard([
    ".......",
    ".......",
    ".....X.",
    ".....X.",
    "O....X.",
    "O.X..OO",
  ]);
  // X to move, may win now (column 1) or block O's vertical threat (column 7): winning comes first.
  const winOverBlock = parseBoard([
    ".......",
    ".......",
    ".......",
    "OOO...O",
    "XXX...O",
    "OXX.XXO",
  ]);

  for (const level of LEVELS) {
    const depth = LEVEL_DEPTH[level];
    it(`takes an immediate win (${level}, depth ${depth})`, () => {
      const d = chooseColumn(winNow, "X", depth);
      expect(d.move).toBe(3);
      expect(d.score).toBe(WIN_SCORE - 1);
      expect(winner(play(winNow, d.move, "X"))).toBe("X");
    });

    it(`blocks an immediate horizontal threat (${level})`, () => {
      expect(chooseColumn(blockNow, "O", depth).move).toBe(3);
    });

    it(`blocks an immediate vertical threat (${level})`, () => {
      expect(chooseColumn(blockVertical, "O", depth).move).toBe(5);
    });

    it(`prefers its own win to a block (${level})`, () => {
      expect(chooseColumn(winOverBlock, "X", depth).move).toBe(3);
    });
  }

  it("opens in the centre", () => {
    expect(chooseColumn(emptyBoard(), "X", LEVEL_DEPTH.hard).move).toBe(3);
  });

  it("only ever plays legal columns, even when most are full", () => {
    const b = parseBoard(["XO.OXO.", "OX.XOX.", "XO.OXO.", "OX.XOX.", "XO.OXO.", "OX.XOX."]);
    // 30 discs, 15 each, so it is X's turn; only columns 3 and 7 have room.
    expect(nextPlayer(b)).toBe("X");
    const d = chooseColumn(b, "X", LEVEL_DEPTH.hard);
    expect([2, 6]).toContain(d.move);
  });

  it("refuses a finished game and a depth below 1", () => {
    expect(() => chooseColumn(play(winNow, 3, "X"), "O", 2)).toThrow();
    expect(() => chooseColumn(emptyBoard(), "X", 0)).toThrow();
  });

  it("finishes a whole self-played game on hard with only legal moves", () => {
    let b: Board = emptyBoard();
    let moves = 0;
    while (!isOver(b)) {
      const p = nextPlayer(b);
      const d = chooseColumn(b, p, p === "X" ? LEVEL_DEPTH.hard : LEVEL_DEPTH.easy);
      expect(legalMoves(b)).toContain(d.move);
      b = play(b, d.move, p);
      moves++;
    }
    expect(moves).toBeLessThanOrEqual(ROWS * COLS);
    // The deeper search should not lose to the 2-ply one.
    expect(winner(b)).not.toBe("O");
  });
});

describe("Connect Four state", () => {
  it("ignores moves out of turn and into full columns, and counts results", () => {
    let s = initialC4("X");
    s = c4Reducer(s, { type: "drop", col: 0, by: "ai" });
    expect(s.board.every((c) => c === null)).toBe(true);
    for (const col of [0, 1, 0, 1, 0, 1]) {
      s = c4Reducer(s, {
        type: "drop",
        col,
        by: s.board.filter(Boolean).length % 2 ? "ai" : "human",
      });
    }
    s = c4Reducer(s, { type: "drop", col: 0, by: "human" });
    expect(winner(s.board)).toBe("X");
    expect(s.scores).toEqual({ you: 1, ai: 0, draws: 0 });
    const after = c4Reducer(s, { type: "drop", col: 2, by: "ai" });
    expect(after).toBe(s);
    s = c4Reducer(s, { type: "new" });
    expect(s.board.every((c) => c === null)).toBe(true);
    expect(s.scores.you).toBe(1);
  });
});
