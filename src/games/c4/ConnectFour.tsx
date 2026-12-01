import { useEffect, useReducer, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Segmented } from "../../components/Segmented";
import { useStoredState } from "../../hooks/useStoredState";
import { DEFAULT_C4, KEYS, c4SettingsSchema } from "../../lib/storage";
import type { C4Settings } from "../../lib/storage";
import { LEVELS, LEVEL_DEPTH, LEVEL_LABELS, chooseColumn, describeDecision } from "../../lib/c4/ai";
import { COLS, ROWS, dropRow, index, isOver, nextPlayer, winnerLine } from "../../lib/c4/engine";
import type { Cell, Player } from "../../lib/c4/engine";
import { c4Reducer, initialC4 } from "./state";

interface Props {
  /** Pause before the AI moves, so the move is visible. Tests pass 0. */
  aiDelayMs?: number;
}

const humanFor = (first: C4Settings["first"]): Player => (first === "you" ? "X" : "O");
const CENTRE = Math.floor(COLS / 2);

export function ConnectFour({ aiDelayMs = 350 }: Props) {
  const [settings, setSettings] = useStoredState(KEYS.c4, c4SettingsSchema, DEFAULT_C4);
  const [state, dispatch] = useReducer(c4Reducer, settings.first, (first) =>
    initialC4(humanFor(first)),
  );
  const [focusCol, setFocusCol] = useState(CENTRE);
  const columns = useRef<(HTMLButtonElement | null)[]>([]);

  const ai: Player = state.human === "X" ? "O" : "X";
  const over = isOver(state.board);
  const aiTurn = !over && nextPlayer(state.board) === ai;
  const result = winnerLine(state.board);
  const { level } = settings;
  const depth = LEVEL_DEPTH[level];

  useEffect(() => {
    if (!aiTurn) return;
    const timer = setTimeout(() => {
      const decision = chooseColumn(state.board, ai, depth);
      dispatch({ type: "drop", col: decision.move, by: "ai", decision });
    }, aiDelayMs);
    return () => clearTimeout(timer);
  }, [aiTurn, state.board, ai, depth, aiDelayMs]);

  const update = (patch: Partial<C4Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (next.level !== settings.level || next.first !== settings.first) {
      dispatch({ type: "configure", human: humanFor(next.first) });
    }
  };

  const drop = (col: number) => {
    if (!over && !aiTurn && dropRow(state.board, col) !== -1) {
      dispatch({ type: "drop", col, by: "human" });
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, col: number) => {
    let next: number;
    if (event.key === "ArrowLeft") next = (col + COLS - 1) % COLS;
    else if (event.key === "ArrowRight") next = (col + 1) % COLS;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = COLS - 1;
    else if (/^[1-7]$/.test(event.key)) {
      event.preventDefault();
      next = Number(event.key) - 1;
      columns.current[next]?.focus();
      drop(next);
      return;
    } else return;
    event.preventDefault();
    columns.current[next]?.focus();
  };

  const who = (cell: Cell): string =>
    cell === null ? "empty" : cell === state.human ? "yours" : "AI's";

  let status: string;
  if (result) {
    status = result.player === state.human ? "You win! Four in a row." : "AI wins, four in a row.";
  } else if (over) {
    status = "It's a draw. The board is full.";
  } else if (aiTurn) {
    status = "AI is thinking…";
  } else {
    status = "Your turn.";
    if (state.last?.by === "ai") status += ` AI dropped in column ${state.last.col + 1}.`;
  }

  const { you, ai: aiWins, draws } = state.scores;

  return (
    <div className="game">
      <div className="game-grid">
        <div className="game-main">
          <p className="status" role="status" aria-live="polite">
            {status}
          </p>
          <div role="group" aria-label="Connect Four board" className="c4-board">
            {Array.from({ length: COLS }, (_, col) => {
              const full = dropRow(state.board, col) === -1;
              const playable = !full && !over && !aiTurn;
              const filled: string[] = [];
              for (let r = ROWS - 1; r >= 0; r--) {
                const cell = state.board[index(r, col)] ?? null;
                if (cell !== null) filled.push(who(cell));
              }
              const label =
                `Column ${col + 1}, ` +
                (filled.length === 0
                  ? "empty"
                  : `${filled.length} of ${ROWS}${full ? ", full" : ""}, from the bottom: ${filled.join(", ")}`);
              return (
                <button
                  key={col}
                  ref={(el) => {
                    columns.current[col] = el;
                  }}
                  type="button"
                  className={`c4-col${state.last?.col === col ? " last" : ""}`}
                  aria-label={label}
                  aria-disabled={!playable}
                  tabIndex={focusCol === col ? 0 : -1}
                  onFocus={() => setFocusCol(col)}
                  onKeyDown={(event) => onKeyDown(event, col)}
                  onClick={() => drop(col)}
                >
                  {Array.from({ length: ROWS }, (_, row) => {
                    const i = index(row, col);
                    const cell = state.board[i] ?? null;
                    const winning = result?.line.includes(i) === true;
                    return (
                      <span
                        key={row}
                        className={`c4-slot${cell ? ` disc disc-${cell}` : ""}${winning ? " win" : ""}`}
                        aria-hidden="true"
                      />
                    );
                  })}
                </button>
              );
            })}
          </div>
          <p className="hint muted">
            Use the arrow keys to pick a column, Enter or Space to drop a disc, or press 1 to 7.
            {state.human === "X"
              ? " You are the solid disc, the AI is the ring."
              : " You are the ring, the AI is the solid disc."}
          </p>
          <dl className="scoreboard" aria-label="Scoreboard">
            <div>
              <dt>You</dt>
              <dd>{you}</dd>
            </div>
            <div>
              <dt>AI</dt>
              <dd>{aiWins}</dd>
            </div>
            <div>
              <dt>Draws</dt>
              <dd>{draws}</dd>
            </div>
          </dl>
        </div>

        <div className="game-side">
          <div className="panel">
            <h3 className="panel-title">Settings</h3>
            <div className="field">
              <span className="field-label">Difficulty</span>
              <Segmented
                label="Difficulty"
                value={level}
                options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))}
                onChange={(l) => update({ level: l })}
              />
              <p className="muted small">
                Searches {depth} plies ahead (alpha-beta), then scores the position: centre discs
                and open runs of two and three.
              </p>
            </div>
            <div className="field">
              <span className="field-label">Who moves first</span>
              <Segmented
                label="Who moves first"
                value={settings.first}
                options={[
                  { value: "you", label: "You" },
                  { value: "ai", label: "AI" },
                ]}
                onChange={(first) => update({ first })}
              />
            </div>
            <button type="button" className="button" onClick={() => dispatch({ type: "new" })}>
              New game
            </button>
          </div>
          {state.decision && (
            <div className="panel">
              <h3 className="panel-title">Last AI move</h3>
              <p className="small c4-why">
                Column {state.decision.move + 1}, after looking at{" "}
                {state.decision.nodes.toLocaleString("en")} positions.{" "}
                {describeDecision(state.decision)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
