# Game Arcade

Three classic games against AI you can watch thinking: two rebuilt in 2026 from 2018 projects
(`tictactoe-game` and `rps-game`), plus Connect Four, added in 2026. React 19, TypeScript in strict mode, Vite. No backend, no
tracking, no external requests.

Live app: https://ali1129js.github.io/tictactoe-game/

See [docs/LEARN.md](docs/LEARN.md) for how minimax compares to alpha-beta, and how the RPS Markov model backs off to shorter contexts.

## The games

### Tic-tac-toe: an AI that cannot lose

- **Perfect**: minimax with alpha-beta pruning. It never loses (this is tested over every reachable position).
- **Medium**: plays the best move, but about 3 times in 10 plays a random one instead.
- **Random**: plays any legal move.
- **Show why the AI moved** opens a panel with the position the AI saw, the verdict for every move it
  considered (win in N, draw, lose in N), and how many positions the search visited with and without
  pruning.

Scores are exact: a win scores `10 − plies`, a loss `plies − 10`, so the AI prefers faster wins and
slower losses. Each root move gets its own full-window search, so alpha-beta and plain minimax report
the same value for every move; pruning only changes how much work is done. From the empty board, plain
minimax visits 549,945 positions and alpha-beta 34,202 (about 16× fewer).

### Connect Four: a depth-limited search

- **Easy / Medium / Hard** search 2, 4 or 6 plies ahead with alpha-beta pruning (negamax form),
  columns tried centre-first. Even Easy sees a one-move win or threat.
- Past the horizon the position is scored by a documented evaluation: +3 per disc in the centre
  column, +2 for an open run of two, +5 for an open three, and −2 / −6 for the opponent's open twos
  and threes. A real win inside the horizon outranks any heuristic score, and faster wins rank higher.
- **Last AI move** shows the column, how many positions were searched, and whether the search sees a
  forced win or loss.
- Keyboard: arrow keys, Home and End move between columns, Enter or Space drops a disc, or press 1–7.
  Your disc is solid or a ring, so colour is never the only cue.

### Rock-paper-scissors: a bot that learns you

The bot predicts your next move, then plays the move that beats it. Two models, switchable at any time
without losing your history:

- **Frequency**: how often you played each move, with Laplace smoothing and a slow decay so recent habits count more.
- **Pattern (Markov)**: an n-gram model over your last 1, 2 or 3 moves. It uses the longest context it has
  seen at least twice and backs off to shorter ones, then to plain frequency. It picks up cycles
  (R, P, S, R, P, S…) that frequency counting cannot see.

Live stats show rounds, wins, the bot's win rate, how often its favourite guess was right, a win-rate
chart against the 33% chance line, and the model's current probabilities and confidence.
Play with the buttons or the keys R / P / S (or 1 / 2 / 3).

## What the tests prove

`npm test` runs 137 tests, including:

- **Minimax never loses**: exhaustively, as X and as O, branching over every opponent move and every equally-good AI move.
- **Alpha-beta equals minimax**: identical evaluations and best moves in all 5,478 reachable positions; node counts are verified (549,945 for plain minimax from the empty board) and pruning always visits fewer.
- **The bot beats predictable players**: above 60% against a biased player (70/20/10) and above 60% against a fixed cycle, over 1,000 rounds with seeded randomness (across 30 seeds the biased result was 67–73%, the cycle 99%).
- **The bot is near 33% against uniform random play**, between 28% and 39% over 3,000 rounds (30 seeds: 32–35%).
- **Connect Four**: legal moves (full columns, wrong turn, finished game), horizontal, vertical and
  diagonal wins, a full-board draw, and at every difficulty that the AI takes an immediate win, blocks
  an immediate horizontal or vertical threat, and prefers winning to blocking.
- Themes meet WCAG contrast (AA 4.5:1 for text in Khaki, Graphite and Midnight, 3:1 for borders, controls and focus rings), settings are validated on load, keyboard play and screen-reader labels work.

## Accessibility

Keyboard: arrow keys move around the board, Enter/Space plays, arrow keys switch game tabs, R/P/S play
rock-paper-scissors. Squares have names ("top left, empty"), results and AI moves are announced through a
live region, the chart has a text equivalent, and colour is never the only cue (X and O are letters; move
verdicts use dashed/dotted borders and words). Three gloss themes (Khaki, Graphite, Midnight) are
remembered; a dark operating system starts on Graphite, otherwise Khaki. Themes saved by the first release
still load (light becomes Khaki, dark and the removed High contrast become Graphite). The background is
static by default; the play/pause button next to the themes turns the animated sheen on, and
`prefers-reduced-motion` always forces static. Axe reports
no violations in any theme at 1280px, 390px and 360px.

## Development

```sh
npm install
npm run dev          # http://localhost:5173/tictactoe-game/
npm test             # vitest
npm run lint && npm run typecheck && npm run format:check
npm run build
npm run e2e          # axe, overflow and motion-toggle keyboard check (run npm run build first; needs Chrome)
```

`npm run e2e` (`scripts/e2e-shots.mjs`) drives a built preview in headless Chrome, takes screenshots
of all three games (Connect Four mid-game and finished) in Khaki, Graphite and Midnight at 1280px, 390px and 360px, runs axe and overflow checks, and
tabs to the motion toggle to turn the sheen on. It starts `vite preview` on port 4173 itself (unless
`APP_URL` is set) and stops it afterwards, and needs a Chrome binary (`CHROME`, default
`/usr/bin/google-chrome`). Screenshots go to `OUT`, or to a temp folder. The `e2e` job in
`.github/workflows/pages.yml` runs the same check on GitHub for every push and pull request.

## Deploying

`.github/workflows/pages.yml` runs on every push to `master` (and `main`): lint, typecheck, test and
build, then it deploys `dist` to GitHub Pages. Pull requests run the same checks without deploying.
The app is built with `base: "/tictactoe-game/"` and is live at
https://ali1129js.github.io/tictactoe-game/. `docs/deploy.workflow.yml` is an identical leftover
copy; GitHub only runs the one in `.github/workflows`.

## Layout

```
src/lib/ttt     engine, minimax + alpha-beta, difficulty levels
src/lib/rps     moves, predictors (frequency, Markov), bot, simulations
src/lib/c4      Connect Four rules, depth-limited alpha-beta and evaluation
src/games       the three game screens
src/theme       theme tokens, contrast maths, switcher
src/test        tests
```
