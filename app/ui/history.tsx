import { useState } from "react";
import type { ChatMessage } from "./types.ts";
import css from "./history.module.css";

interface Props {
  history: ChatMessage[];
  you: string;
  onStartOver: () => void;
}

export function History({ history, you, onStartOver }: Props) {
  const [confirm, setConfirm] = useState(false);

  return (
    <div className={css.root}>
      {history.length ? (
        <ol className={css.list}>
          {history.map((m, i) => (
            <li key={i} className={css.msg} data-role={m.role} lang={/[\u0900-\u097F]/.test(m.content) ? "hi" : undefined}>
              <span className={css.who}>{m.role === "user" ? you : "SpeakCart"}</span>
              <p>{m.content}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className={css.empty}>No messages yet.</p>
      )}
      <button
        type="button"
        className={css.reset}
        data-confirm={confirm}
        onClick={() => {
          if (!confirm) return setConfirm(true);
          setConfirm(false);
          onStartOver();
        }}
        onBlur={() => setConfirm(false)}
      >
        {confirm ? "Tap again to clear chat, cart and memory" : "Start over"}
      </button>
    </div>
  );
}
