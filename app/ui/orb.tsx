import type { Phase } from "./machine.ts";
import css from "./orb.module.css";

interface Props {
  phase: Phase;
  size: "sm" | "md" | "lg";
  label: string;
  onTap?: () => void;
}

export function Orb({ phase, size, label, onTap }: Props) {
  const body = (
    <span className={css.orb} data-phase={phase} data-size={size} aria-hidden="true">
      <span className={css.ring} />
      <span className={css.ring} />
      <span className={css.core}>
        <span className={css.swirl} />
        <span className={css.shine} />
      </span>
    </span>
  );
  if (!onTap) return body;
  return (
    <button type="button" className={css.button} data-size={size} onClick={onTap} aria-label={label}>
      {body}
    </button>
  );
}
