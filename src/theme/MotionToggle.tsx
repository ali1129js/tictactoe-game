import type { Motion } from "../lib/storage";

interface Props {
  value: Motion;
  onChange: (motion: Motion) => void;
  /** True when the operating system asks for reduced motion: the toggle is then locked to static. */
  locked?: boolean;
}

export function MotionToggle({ value, onChange, locked = false }: Props) {
  const on = value === "animated" && !locked;
  return (
    <button
      type="button"
      className="icon-toggle"
      aria-pressed={on}
      disabled={locked}
      aria-label={
        locked ? "Animated background (off: reduced motion is on)" : "Animated background"
      }
      title={on ? "Background: animated" : "Background: static"}
      onClick={() => onChange(on ? "static" : "animated")}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        {on ? (
          <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" />
        ) : (
          <path d="M8 5v14l11-7z" fill="currentColor" />
        )}
      </svg>
    </button>
  );
}
