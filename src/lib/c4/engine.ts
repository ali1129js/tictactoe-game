/**
 * Connect Four rules on a 7-column, 6-row board.
 *
 * The board is a flat array, row-major, with row 0 at the top and row 5 at the bottom, so the
 * cell in row r and column c is `r * COLS + c`. Discs fall to the lowest empty cell of a column.
 * X always moves first (as in tic-tac-toe); the UI draws X as a solid disc and O as a ring.
 */
export const COLS = 7;
export const ROWS = 6;
export const SIZE = COLS * ROWS;
export const CONNECT = 4;

export type Player = "X" | "O";
export type Cell = Player | null;
export type Board = Cell[];

export const other = (p: Player): Player => (p === "X" ? "O" : "X");

export function emptyBoard(): Board {
  return Array<Cell>(SIZE).fill(null);
}

export const index = (row: number, col: number): number => row * COLS + col;

/**
 * Every run of four cells that can win: horizontal, vertical and both diagonals.
 * 24 + 21 + 12 + 12 = 69 lines. The evaluation in `ai.ts` scores these same windows.
 */
export const LINES: readonly (readonly number[])[] = (() => {
  const lines: number[][] = [];
  const directions = [
    [0, 1], // horizontal
    [1, 0], // vertical
    [1, 1], // diagonal down-right
    [1, -1], // diagonal down-left
  ] as const;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of directions) {
        const endR = r + dr * (CONNECT - 1);
        const endC = c + dc * (CONNECT - 1);
        if (endR < 0 || endR >= ROWS || endC < 0 || endC >= COLS) continue;
        const line: number[] = [];
        for (let k = 0; k < CONNECT; k++) line.push(index(r + dr * k, c + dc * k));
        lines.push(line);
      }
    }
  }
  return lines;
})();

/** The row a disc dropped into `col` would land in, or -1 if the column is full. */
export function dropRow(board: readonly Cell[], col: number): number {
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return -1;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[index(r, col)] === null) return r;
  }
  return -1;
}

export function winnerLine(
  board: readonly Cell[],
): { player: Player; line: readonly number[] } | null {
  for (const line of LINES) {
    const first = board[line[0] ?? -1];
    if (first !== null && first !== undefined && line.every((i) => board[i] === first)) {
      return { player: first, line };
    }
  }
  return null;
}

export const winner = (board: readonly Cell[]): Player | null => winnerLine(board)?.player ?? null;

export const isFull = (board: readonly Cell[]): boolean => board.every((c) => c !== null);

export const isOver = (board: readonly Cell[]): boolean => winner(board) !== null || isFull(board);

/** Columns that still have room, left to right. Empty once the game is over. */
export function legalMoves(board: readonly Cell[]): number[] {
  if (winner(board) !== null) return [];
  const moves: number[] = [];
  for (let c = 0; c < COLS; c++) if (dropRow(board, c) !== -1) moves.push(c);
  return moves;
}

/** X moves first, so whoever has fewer discs is to move. */
export function nextPlayer(board: readonly Cell[]): Player {
  let x = 0;
  let o = 0;
  for (const c of board) {
    if (c === "X") x++;
    else if (c === "O") o++;
  }
  return x === o ? "X" : "O";
}

/** Returns a new board with `player`'s disc in `col`. Throws on a full column, a finished game or the wrong turn. */
export function play(board: readonly Cell[], col: number, player: Player): Board {
  if (isOver(board)) throw new Error("play: the game is over");
  if (player !== nextPlayer(board)) throw new Error(`play: it is not ${player}'s turn`);
  const row = dropRow(board, col);
  if (row === -1) throw new Error(`play: column ${col + 1} is full or does not exist`);
  const next = [...board];
  next[index(row, col)] = player;
  return next;
}

/** Builds a board from rows of text, top row first: "X", "O", "." for empty. For tests and docs. */
export function parseBoard(rows: readonly string[]): Board {
  if (rows.length !== ROWS) throw new Error(`parseBoard: need ${ROWS} rows`);
  const board = emptyBoard();
  rows.forEach((row, r) => {
    if (row.length !== COLS) throw new Error(`parseBoard: row ${r} needs ${COLS} cells`);
    [...row].forEach((ch, c) => {
      board[index(r, c)] = ch === "X" ? "X" : ch === "O" ? "O" : null;
    });
  });
  return board;
}
