// Headless e2e + screenshot check: axe, horizontal overflow, tap-target size, console errors and
// external requests for all three games in Khaki, Graphite and Midnight at 1280, 390 and 360 px, plus a
// keyboard check of the motion toggle.
// Runs in CI as the `e2e` job in .github/workflows/pages.yml (the runner's Chrome), and locally with:
//   npm run build && npm run e2e
// Unless APP_URL is set, the script starts `vite preview` on the existing build itself and stops it
// at the end, also on failure. Needs a Chrome binary (CHROME, default /usr/bin/google-chrome).
// Screenshots go to OUT, or to a temp folder when OUT is not set.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  process.env.NODE_PATH ? `${process.env.NODE_PATH}/x.js` : import.meta.url,
);
const { chromium } = require("playwright-core");
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PORT = 4173;
const URL_ = process.env.APP_URL ?? "http://localhost:" + PORT + "/tictactoe-game/";
const OUT = process.env.OUT ?? mkdtempSync(join(tmpdir(), "arcade-e2e-"));
mkdirSync(OUT, { recursive: true });

let server;
function stopServer() {
  if (server && server.exitCode === null) {
    // npx may hand the signal on late, so stop the whole process group.
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      server.kill("SIGTERM");
    }
  }
}
process.on("exit", stopServer);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

if (!process.env.APP_URL) {
  server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
    stdio: "ignore",
    detached: true,
  });
  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    try {
      up = (await fetch(URL_)).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await new Promise((r) => setTimeout(r, 200));
  }
  if (!up) {
    console.error("vite preview did not start on " + URL_ + ". Run npm run build first.");
    stopServer();
    process.exit(1);
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
const problems = [];

async function check(page, label, viewport) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  if (overflow > 0) problems.push(`${label}: horizontal overflow ${overflow}px`);
  // The tab row and the board must not scroll sideways inside themselves either (ARC-11).
  const inner = await page.evaluate(() =>
    [".tabs", ".board", ".c4-board"]
      .map((sel) => document.querySelector(sel))
      .filter((el) => el !== null)
      .filter((el) => el.scrollWidth > el.clientWidth)
      .map((el) => el.className),
  );
  if (inner.length) problems.push(`${label}: inner overflow in ${inner.join(", ")}`);
  await page.evaluate(axeSource);
  const axe = await page.evaluate(() =>
    axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }),
  );
  for (const v of axe.violations)
    problems.push(`${label}: axe ${v.id} (${v.impact}) x${v.nodes.length}`);
  // Tap targets on the phone: every button, and every checkbox's label, should be at least 24px tall (WCAG 2.2 minimum target).
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button, input[type=checkbox]")]
      .filter((el) => (el.closest("label") ?? el).getBoundingClientRect().height < 24)
      .map((el) => el.textContent?.trim() || el.getAttribute("aria-label")),
  );
  if (small.length) problems.push(`${label}: tiny controls ${small.join(", ")}`);
  console.log(
    label,
    `${viewport.width}px`,
    "overflow:",
    overflow,
    "axe violations:",
    axe.violations.length,
  );
}

async function run(theme, viewport) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await ctx.addInitScript((t) => {
    localStorage.setItem("arcade.v1.theme", JSON.stringify(t));
    localStorage.setItem(
      "arcade.v1.ttt",
      JSON.stringify({ difficulty: "perfect", first: "you", showWhy: true }),
    );
    localStorage.setItem("arcade.v1.c4", JSON.stringify({ level: "hard", first: "you" }));
  }, theme);
  const page = await ctx.newPage();
  const external = new Set();
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "localhost") external.add(u.hostname);
  });
  page.on("pageerror", (e) => problems.push(`${theme}-${viewport.width}: pageerror ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`${theme}-${viewport.width}: console ${m.text()}`);
  });
  await page.goto(URL_, { waitUntil: "networkidle" });
  if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== theme)
    problems.push(`${theme}-${viewport.width}: theme not applied`);

  // Tic-tac-toe, mid-game, with the AI's reasoning showing.
  await page.getByRole("button", { name: "top left, empty" }).click();
  await page.getByRole("button", { name: "centre, O" }).waitFor();
  await page.getByRole("button", { name: "bottom right, empty" }).click();
  await page.getByRole("status").filter({ hasText: "Your turn" }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[aria-label$=", O"]').length === 2);
  await page.getByRole("heading", { name: "Why the AI played that" }).waitFor();
  const labelTtt = `${theme}-${viewport.width}-ttt`;
  await page.screenshot({ path: `${OUT}/${labelTtt}.png`, fullPage: true });
  await check(page, labelTtt, viewport);

  // Rock-paper-scissors after a run of rounds with a simple pattern the bot can learn.
  await page.getByRole("tab", { name: "Rock-paper-scissors" }).click();
  await page.getByRole("group", { name: "Your move" }).waitFor();
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press("rps"[i % 3]);
  }
  const rounds = await page
    .getByText("Rounds", { exact: true })
    .locator("xpath=../dd")
    .textContent();
  if (rounds !== "24")
    problems.push(`${theme}-${viewport.width}: expected 24 rounds, got ${rounds}`);
  const labelRps = `${theme}-${viewport.width}-rps`;
  await page.screenshot({ path: `${OUT}/${labelRps}.png`, fullPage: true });
  await check(page, labelRps, viewport);

  // Connect Four, mid-game, played from the keyboard (number keys on the focused board).
  await page.getByRole("tab", { name: "Connect Four" }).click();
  const c4Board = page.getByRole("group", { name: "Connect Four board" });
  await c4Board.waitFor();
  const c4Discs = () => page.evaluate(() => document.querySelectorAll(".c4-slot.disc").length);
  await c4Board.getByRole("button").nth(3).focus();
  for (const key of ["Enter", "3", "5"]) {
    const before = await c4Discs();
    await page.keyboard.press(key);
    await page.waitForFunction(
      (n) => document.querySelectorAll(".c4-slot.disc").length === n,
      before + 2,
    );
  }
  await page.getByRole("status").filter({ hasText: "Your turn. AI dropped in column" }).waitFor();
  const labelC4 = `${theme}-${viewport.width}-c4-mid`;
  await page.screenshot({ path: `${OUT}/${labelC4}.png`, fullPage: true });
  await check(page, labelC4, viewport);

  // Play on (always the leftmost open column) until the game ends, then check the finished board.
  for (let i = 0; i < 30; i++) {
    const text = (await page.getByRole("status").textContent()) ?? "";
    if (/wins|draw/.test(text)) break;
    const open = c4Board.locator('button[aria-disabled="false"]').first();
    const before = await c4Discs();
    await open.click();
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll(".c4-slot.disc").length >= n + 2 ||
        /wins|draw/.test(document.querySelector("[role=status]")?.textContent ?? ""),
      before,
    );
  }
  const endText = (await page.getByRole("status").textContent()) ?? "";
  if (!/wins|draw/.test(endText))
    problems.push(`${theme}-${viewport.width}: Connect Four did not finish (${endText})`);
  const labelC4End = `${theme}-${viewport.width}-c4-end`;
  await page.screenshot({ path: `${OUT}/${labelC4End}.png`, fullPage: true });
  await check(page, labelC4End, viewport);

  if (external.size)
    problems.push(`${theme}-${viewport.width}: external requests to ${[...external].join(",")}`);
  await ctx.close();
}

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]) {
  for (const theme of ["khaki", "graphite", "midnight"]) await run(theme, viewport);
}

// The theme loop uses reducedMotion so the sheen does not animate under axe. That locks the
// toggle (disabled buttons are skipped in the tab order), so reachability is checked separately
// with no reduced-motion preference.
async function checkMotionToggleKeyboard() {
  const viewport = { width: 1280, height: 900 };
  const ctx = await browser.newContext({ viewport, reducedMotion: "no-preference" });
  await ctx.addInitScript(() => {
    localStorage.setItem("arcade.v1.theme", JSON.stringify("khaki"));
    localStorage.setItem("arcade.v1.motion", JSON.stringify("static"));
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`motion-toggle-keyboard: pageerror ${e.message}`));
  await page.goto(URL_, { waitUntil: "networkidle" });

  const toggle = page.getByRole("button", { name: "Animated background", exact: true });
  await toggle.waitFor();

  let reached = false;
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(
      () => document.activeElement?.getAttribute("aria-label") ?? "",
    );
    if (label === "Animated background") {
      reached = true;
      break;
    }
  }
  if (!reached) {
    problems.push("motion-toggle-keyboard: toggle was not reachable by Tab");
  } else {
    if ((await toggle.getAttribute("aria-pressed")) !== "false")
      problems.push("motion-toggle-keyboard: expected aria-pressed false before Space");
    await page.keyboard.press(" ");
    const pressed = await toggle.getAttribute("aria-pressed");
    const motion = await page.evaluate(() => document.documentElement.dataset.motion);
    if (pressed !== "true" || motion !== "animated")
      problems.push(
        `motion-toggle-keyboard: Space did not turn animation on (pressed=${pressed}, data-motion=${motion})`,
      );
  }
  await ctx.close();
  console.log("motion-toggle-keyboard", reached ? "reachable" : "NOT reachable");
}

await checkMotionToggleKeyboard();
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "e2e: no problems");
process.exit(problems.length ? 1 : 0);
