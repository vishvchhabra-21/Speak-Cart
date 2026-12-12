import { useEffect, useRef, type FormEvent } from "react";
import { Icon } from "./icons.tsx";
import type { Phase } from "./machine.ts";
import type { Text } from "./text.ts";
import { Wave } from "./wave.tsx";
import css from "./bottom-bar.module.css";

const MAX_CHARS = 500;

interface Props {
  text: Text;
  phase: Phase;
  typing: boolean;
  muted: boolean;
  paused: boolean;
  draft: string;
  onDraft: (value: string) => void;
  onTyping: (on: boolean) => void;
  onTalk: () => void;
  onMute: () => void;
  onSend: (message: string) => void;
  onHistory: () => void;
  onShop: () => void;
}

export function BottomBar(props: Props) {
  const { text, phase, typing, muted, paused, draft, onDraft, onTyping, onTalk, onMute, onSend, onHistory, onShop } = props;
  const input = useRef<HTMLInputElement>(null);
  const thinking = phase === "thinking";

  useEffect(() => {
    if (typing) input.current?.focus();
  }, [typing]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const message = draft.trim();
    if (!message || thinking) return;
    onSend(message);
  };

  const status =
    phase === "listening"
      ? text.listening
      : thinking
        ? text.thinkingShort
        : phase === "speaking"
          ? text.speakingShort
          : muted
            ? text.muted
            : paused
              ? text.paused
              : text.tapToTalk;

  return (
    <nav className={css.bar} aria-label="Assistant controls">
      <button type="button" className={css.side} onClick={onHistory} aria-label="Chat history">
        <Icon name="history" />
      </button>

      {typing ? (
        <form className={css.pill} onSubmit={submit}>
          <label htmlFor="message" className="sr-only">
            Message
          </label>
          <input
            ref={input}
            id="message"
            className={css.input}
            value={draft}
            onChange={(e) => onDraft(e.target.value.slice(0, MAX_CHARS))}
            placeholder={text.typeHere}
            maxLength={MAX_CHARS}
            autoComplete="off"
            enterKeyHint="send"
          />
          {draft.length > MAX_CHARS - 100 ? <span className={css.count}>{MAX_CHARS - draft.length}</span> : null}
          <button type="submit" className={css.round} disabled={!draft.trim() || thinking} aria-label="Send message">
            <Icon name="send" size={20} />
          </button>
          <button type="button" className={css.ghost} onClick={() => onTyping(false)} aria-label={text.toVoice}>
            <Icon name="mic" size={20} />
          </button>
        </form>
      ) : (
        <div className={css.pill}>
          <button type="button" className={css.talk} onClick={onTalk} disabled={thinking} aria-label={status}>
            <Wave phase={muted ? "idle" : phase} />
            <span className={css.talkText} aria-live="polite">
              {status}
            </span>
          </button>
          <button
            type="button"
            className={muted ? css.round : css.ghost}
            onClick={onMute}
            aria-pressed={muted}
            aria-label={muted ? text.unmute : text.mute}
          >
            <Icon name={muted ? "micOff" : "mic"} size={20} />
          </button>
          <button type="button" className={css.ghost} onClick={() => onTyping(true)} aria-label={text.toTyping}>
            <Icon name="keyboard" size={20} />
          </button>
        </div>
      )}

      <button type="button" className={css.side} onClick={onShop} aria-label={text.backToShop}>
        <Icon name="bag" />
      </button>
    </nav>
  );
}
