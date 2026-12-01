import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ConnectFour } from "../games/c4/ConnectFour";
import { KEYS } from "../lib/storage";

const renderGame = () => render(<ConnectFour aiDelayMs={0} />);
const board = () => screen.getByRole("group", { name: "Connect Four board" });
const columns = () => within(board()).getAllByRole("button");
const column = (n: number) => columns()[n - 1] as HTMLElement;
const status = () => screen.getByRole("status").textContent ?? "";
const discs = (kind: "X" | "O") => board().querySelectorAll(`.disc-${kind}`).length;

describe("Connect Four screen", () => {
  it("shows seven column buttons with one tab stop on the centre column", () => {
    renderGame();
    expect(columns()).toHaveLength(7);
    expect(columns().filter((c) => c.tabIndex === 0)).toEqual([column(4)]);
    expect(column(1)).toHaveAccessibleName("Column 1, empty");
    expect(status()).toBe("Your turn.");
  });

  it("drops your disc on click, then the AI answers and the live region names its column", async () => {
    const user = userEvent.setup();
    renderGame();
    await user.click(column(4));
    await waitFor(() => expect(discs("O")).toBe(1));
    expect(discs("X")).toBe(1);
    expect(status()).toMatch(/^Your turn\. AI dropped in column [1-7]\.$/);
    expect(column(4).getAttribute("aria-label")).toMatch(
      /^Column 4, \d of 6, from the bottom: yours/,
    );
    expect(screen.getByRole("heading", { name: "Last AI move" })).toBeInTheDocument();
  });

  it("can be played with the keyboard: arrows, Home, End, Enter and number keys", async () => {
    const user = userEvent.setup();
    renderGame();
    column(4).focus();
    await user.keyboard("{ArrowRight}");
    expect(column(5)).toHaveFocus();
    await user.keyboard("{End}");
    expect(column(7)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(column(1)).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(column(7)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(column(1)).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(column(1).getAttribute("aria-label")).toMatch(/from the bottom: yours/);
    await waitFor(() => expect(discs("O")).toBe(1));
    await user.keyboard("2");
    expect(column(2)).toHaveFocus();
    await waitFor(() => expect(discs("O")).toBe(2));
    expect(discs("X")).toBe(2);
  });

  it("lets the AI open when it moves first, in the centre", async () => {
    localStorage.setItem(KEYS.c4, JSON.stringify({ level: "hard", first: "ai" }));
    renderGame();
    await waitFor(() => expect(discs("X")).toBe(1));
    expect(status()).toBe("Your turn. AI dropped in column 4.");
    expect(screen.getByText(/You are the ring/)).toBeInTheDocument();
  });

  it("remembers the difficulty and falls back on corrupt settings", async () => {
    const user = userEvent.setup();
    const { unmount } = renderGame();
    await user.click(screen.getByRole("button", { name: "Hard" }));
    expect(JSON.parse(localStorage.getItem(KEYS.c4) ?? "null")).toEqual({
      level: "hard",
      first: "you",
    });
    unmount();
    localStorage.setItem(KEYS.c4, JSON.stringify({ level: "impossible", first: "you" }));
    renderGame();
    expect(screen.getByRole("button", { name: "Medium" })).toHaveAttribute("aria-pressed", "true");
  });

  it("announces a win and disables the board", async () => {
    const user = userEvent.setup();
    localStorage.setItem(KEYS.c4, JSON.stringify({ level: "hard", first: "ai" }));
    renderGame();
    // Play until the game ends, always in the leftmost open column; the hard AI wins.
    for (let i = 0; i < 30 && !/wins|draw/.test(status()); i++) {
      await waitFor(() => expect(status()).toMatch(/Your turn|wins|draw/));
      if (/wins|draw/.test(status())) break;
      const open = columns().find((c) => c.getAttribute("aria-disabled") === "false");
      if (!open) break;
      await user.click(open);
    }
    await waitFor(() => expect(status()).toBe("AI wins, four in a row."));
    expect(columns().every((c) => c.getAttribute("aria-disabled") === "true")).toBe(true);
    expect(board().querySelectorAll(".win")).toHaveLength(4);
    expect(screen.getByLabelText("Scoreboard").textContent).toContain("AI1");
  });
});
