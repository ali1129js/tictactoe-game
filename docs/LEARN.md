# Learning notes

Short explanations of the ideas this project actually uses, and why they matter. Each one points at a file.

## Minimax versus alpha-beta

Tic-tac-toe is small enough that the AI can search the whole game tree and never lose. Plain minimax (`minimaxValue` in `src/lib/ttt/minimax.ts`) looks at every legal continuation and scores a win as `10 − plies` and a loss as `plies − 10`, so it prefers a fast win and a slow loss. Alpha-beta (`alphaBetaValue`) returns the same score and the same best move, but it stops a branch as soon as a better alternative already exists (`alpha >= beta`). From the empty board that is 34,202 positions instead of 549,945. Each root move is searched with a fresh full window so the two algorithms can be compared move by move; that comparison is tested in every reachable position.

See `src/lib/ttt/minimax.ts` and `src/test/ttt.test.ts`.

## Markov backoff in rock-paper-scissors

The pattern model is an n-gram over the player's last 1, 2 or 3 moves. After each throw it updates every context length it can form. When it has to predict, it starts at the longest context and only uses a row that has been seen at least twice (`MIN_OBSERVATIONS`). If the long pattern is still rare it backs off to a shorter one, and if none of those are trusted it falls back to the frequency model (how often each move has been played, with Laplace smoothing and a slow decay). That is how it can catch a cycle such as R, P, S, R, P, S without inventing a pattern from a single example.

See `MarkovPredictor` in `src/lib/rps/models.ts`.

## Playing as O

X always moves first, so to play second you let the AI open. The Settings control "Who moves first" stores `you` or `ai` and assigns you X or O (`humanFor` in `src/games/ttt/TicTacToe.tsx`). When the AI has just moved, the live status names the square (`Your turn (O). AI played centre.`), and the why panel, if it is on, explains that same X opening rather than an O reply.

## Gloss themes and a static default

The arcade uses three named gloss themes: Khaki, Graphite and Midnight. Contrast is tested (AA 4.5:1 for text, 3:1 for controls). Older saves still load: `themeSchema` maps the first-release names light to Khaki and dark or contrast to Graphite, so a returning visitor is not dumped back to the default.

The background sheen is off unless you turn it on. The saved choice is `static` or `animated` under `arcade.v1.motion`, and `prefers-reduced-motion` always forces static.

See `src/theme/themes.ts`, `src/lib/storage.ts`, `src/theme/motion.ts` and `src/test/theme.test.tsx`.

`npm run e2e` (`scripts/e2e-shots.mjs`) checks the three themes for axe violations and horizontal overflow at 1280 px and 390 px, and tabs to the motion toggle (with no reduced-motion preference, so the control is not locked).
