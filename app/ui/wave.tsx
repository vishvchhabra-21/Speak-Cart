import type { Phase } from "./machine.ts";
import css from "./wave.module.css";

const BARS = 7;

// Decorative only: a CSS animation, so no second microphone stream is opened to draw it.
export function Wave({ phase }: { phase: Phase }) {
  return (
    <span className={css.wave} data-phase={phase} aria-hidden="true">
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className={css.bar} style={{ animationDelay: `${(i % 4) * 0.12 + (i > 3 ? 0.06 : 0)}s` }} />
      ))}
    </span>
  );
}
