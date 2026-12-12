"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./icons.tsx";
import css from "./sheet.module.css";

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

// Bottom sheet: stays mounted so it can slide, and is inert while closed.
export function Sheet({ open, title, onClose, children, className }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, [open, onClose]);

  return (
    <div className={`${css.root} ${className ?? ""}`} data-open={open} inert={!open}>
      <div className={css.backdrop} onClick={onClose} />
      <div ref={panel} className={`${css.panel} glass`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className={css.head}>
          <h2 className={css.title}>{title}</h2>
          <button type="button" className={css.close} onClick={onClose} aria-label={`Close ${title}`}>
            <Icon name="close" />
          </button>
        </div>
        <div className={css.body}>{children}</div>
      </div>
    </div>
  );
}
