# Learning notes

Short explanations of the ideas this project actually uses, and why they matter. Each one points at a file.

## Minimax versus alpha-beta

Tic-tac-toe is small enough that the AI can search the whole game tree and never lose. Plain minimax (`minimaxValue` in `src/lib/ttt/minimax.ts`) looks at every legal continuation and scores a win as `10 − plies` and a loss as `plies − 10`, so it prefers a fast win and a slow loss. Alpha-beta (`alphaBetaValue`) returns the same score and the same best move, but it stops a branch as soon as a better alternative already exists (`alpha >= beta`). From the empty board that is 34,202 positions instead of 549,945. Each root move is searched with a fresh full window so the two algorithms can be compared move by move; that comparison is tested in every reachable position.

See `src/lib/ttt/minimax.ts` and `src/test/ttt.test.ts`.

## Markov backoff in rock-paper-scissors

The pattern model is an n-gram over the player's last 1, 2 or 3 moves. After each throw it updates every context length it can form. When it has to predict, it starts at the longest context and only uses a row that has been seen at least twice (`MIN_OBSERVATIONS`). If the long pattern is still rare it backs off to a shorter one, and if none of those are trusted it falls back to the frequency model (how often each move has been played, with Laplace smoothing and a slow decay). That is how it can catch a cycle such as R, P, S, R, P, S without inventing a pattern from a single example.

See `MarkovPredictor` in `src/lib/rps/models.ts`.

## Depth-limited search in Connect Four

Connect Four has about 4.5 trillion positions, so unlike tic-tac-toe the AI cannot search to the end of the game. `chooseColumn` in `src/lib/c4/ai.ts` runs the same alpha-beta idea, written as negamax (one function; the score flips sign each ply because good for one side is bad for the other), but stops after a fixed number of plies: 2 on Easy, 4 on Medium, 6 on Hard (`LEVEL_DEPTH`). Even Easy looks two plies, which is the minimum to see "I can win now" and "they can win next move".

At the horizon the position is scored by `evaluate`, from the side to move's point of view:

- **Win**: a four found inside the search is `WIN_SCORE − plies` (100,000 minus the distance), far above any heuristic total, so a real win always beats a nice-looking position and a faster win beats a slower one.
- **Centre control**: +3 for every disc in the middle column (`WEIGHTS.CENTRE`). That column is part of more four-cell windows than any other.
- **Runs of two and three**: every one of the 69 four-cell windows (`LINES` in `src/lib/c4/engine.ts`) that holds only one side's discs counts. Two of mine and two empty is +2, three of mine and one empty is +5. The opponent's windows count the other way, with their threes at −6 instead of −5, so with nothing forced the AI would rather defuse a threat than build an equal one.
- A window with both colours can never be won and counts 0.

Columns are tried centre-first (`SEARCH_ORDER`: 4, 3, 5, 2, 6, 1, 7 in human numbering). Good moves early mean alpha-beta cuts more branches, and ties go to the more central column, which keeps the AI deterministic and testable.

The tests in `src/test/c4.test.ts` check, at every difficulty, that the AI takes an immediate win, blocks an immediate horizontal and vertical threat, and prefers its own win to a block. The rules tests cover full columns, wrong turns, all four win directions and a full-board draw. `src/test/c4-ui.test.tsx` covers keyboard play (arrows, Home, End, Enter, number keys) and the live status line.

## Playing as O

X always moves first, so to play second you let the AI open. The Settings control "Who moves first" stores `you` or `ai` and assigns you X or O (`humanFor` in `src/games/ttt/TicTacToe.tsx`). When the AI has just moved, the live status names the square (`Your turn (O). AI played centre.`), and the why panel, if it is on, explains that same X opening rather than an O reply.

## Gloss themes and a static default

The arcade uses three named gloss themes: Khaki, Graphite and Midnight. Contrast is tested (AA 4.5:1 for text, 3:1 for controls). Older saves still load: `themeSchema` maps the first-release names light to Khaki and dark or contrast to Graphite, so a returning visitor is not dumped back to the default.

The background sheen is off unless you turn it on. The saved choice is `static` or `animated` under `arcade.v1.motion`, and `prefers-reduced-motion` always forces static.

See `src/theme/themes.ts`, `src/lib/storage.ts`, `src/theme/motion.ts` and `src/test/theme.test.tsx`.

`npm run e2e` (`scripts/e2e-shots.mjs`) checks all three games, including a Connect Four game played to the end, in the three themes for axe violations and horizontal overflow at 1280 px, 390 px and 360 px, and tabs to the motion toggle (with no reduced-motion preference, so the control is not locked).

### Why 360 px needed its own fix (ARC-11)

A flex row of `white-space: nowrap` tabs has a minimum width equal to its text. On a dev machine with Noto Sans that fits in 328 px of content; on a GitHub runner the system font is DejaVu Sans, which is wider, so the tabs measured 363 px and pulled every parent in the page 19 px wider than the screen. Only the 360 px check caught it. The fix is a media query for narrow screens only: the tabs share the row equally (`flex: 1 1 0; min-width: 0`) and a long name wraps at its hyphen. Lesson: test with the font your CI uses (point `FONTCONFIG_FILE` at a config that prefers DejaVu Sans), and add the width to the e2e list so the regression cannot return.
