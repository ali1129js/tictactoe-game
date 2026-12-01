import { useEffect, useState } from "react";
import { GamePicker } from "./components/GamePicker";
import { GAME_LABELS } from "./components/games";
import { ConnectFour } from "./games/c4/ConnectFour";
import { Rps } from "./games/rps/Rps";
import { TicTacToe } from "./games/ttt/TicTacToe";
import { useStoredState } from "./hooks/useStoredState";
import { KEYS, gameSchema, motionSchema, themeSchema } from "./lib/storage";
import { applyMotion } from "./theme/motion";
import { MotionToggle } from "./theme/MotionToggle";
import { applyTheme, preferredTheme } from "./theme/themes";
import { ThemeSwitcher } from "./theme/ThemeSwitcher";

export function App() {
  const [theme, setTheme] = useStoredState(KEYS.theme, themeSchema, preferredTheme());
  const [game, setGame] = useStoredState(KEYS.game, gameSchema, "tictactoe");

  const [motion, setMotion] = useStoredState(KEYS.motion, motionSchema, "static");
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  useEffect(() => applyMotion(motion), [motion, reduced]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to the game
      </a>
      <header className="app-header">
        <div>
          <h1 className="app-title">Game Arcade</h1>
          <p className="muted tagline">Three classic games against AI that you can see thinking.</p>
        </div>
        <div className="controls">
          <ThemeSwitcher value={theme} onChange={setTheme} />
          <MotionToggle value={motion} onChange={setMotion} locked={reduced} />
        </div>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <GamePicker value={game} onChange={setGame} />
        <div
          role="tabpanel"
          id={`panel-${game}`}
          aria-labelledby={`tab-${game}`}
          className="tabpanel"
        >
          <h2 className="game-title">{GAME_LABELS[game]}</h2>
          {game === "tictactoe" && <TicTacToe />}
          {game === "rps" && <Rps />}
          {game === "connect4" && <ConnectFour />}
        </div>
      </main>
      <footer className="app-footer muted small">
        Rebuilt in 2026 (originally two 2018 projects), with Connect Four added. Minimax with
        alpha-beta pruning, a depth-limited Connect Four search, and a bot that learns your habits.
      </footer>
    </div>
  );
}
