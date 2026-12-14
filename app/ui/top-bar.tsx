import { useEffect, useState } from "react";
import { Icon } from "./icons.tsx";
import { textFor } from "./text.ts";
import { toggleTheme } from "./theme.ts";
import type { Lang } from "./types.ts";
import css from "./top-bar.module.css";

interface Props {
  lang: Lang;
  voice?: boolean;
  count: number;
  onLang: (lang: Lang) => void;
  onVoice: () => void;
  onCart: () => void;
  onBack?: () => void;
}

function ThemeButton({ lang }: { lang: Lang }) {
  const [dark, setDark] = useState(false);
  const text = textFor(lang);
  const label = dark ? text.lightMode : text.darkMode;

  function syncTheme() {
    const root = document.documentElement;
    setDark(root.dataset.theme === "dark");
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--header").trim();
  }

  useEffect(syncTheme, []);

  function switchTheme() {
    toggleTheme();
    syncTheme();
  }

  return (
    <button type="button" className={`${css.icon} ${css.theme}`} onClick={switchTheme} aria-label={label} title={label}>
      <Icon name={dark ? "sun" : "moon"} size={21} />
    </button>
  );
}

export function TopBar({ lang, voice, count, onLang, onVoice, onCart, onBack }: Props) {
  const text = textFor(lang);
  return (
    <header className={css.bar}>
      {onBack ? (
        <button type="button" className={css.back} onClick={onBack} aria-label={text.backToShop}>
          <Icon name="prev" size={20} />
          {text.shop}
        </button>
      ) : (
        <span className={css.mark}>
          <svg width="34" height="36" viewBox="0 0 34 36" aria-hidden="true">
            <path d="M10 12V9a7 7 0 0 1 14 0v3" fill="none" stroke="currentColor" strokeWidth="3" />
            <path d="M7 9h20q4 0 4.4 4l1.3 15q.4 6-6 6H7.3q-6.4 0-6-6l1.3-15Q3 9 7 9" fill="var(--accent)" />
            <path d="M17 13q1 7 8.5 8.5Q18 23 17 30q-1-7-8.5-8.5Q16 20 17 13" fill="var(--surface)" />
          </svg>
          SpeakCart
        </span>
      )}
      <div className={css.actions}>
        <div className={css.lang} role="group" aria-label="Language">
          <button type="button" aria-pressed={lang === "en-IN"} onClick={() => onLang("en-IN")} aria-label="English">
            EN
          </button>
          <button type="button" aria-pressed={lang === "hi-IN"} onClick={() => onLang("hi-IN")} aria-label="Hindi" lang="hi">
            हिं
          </button>
        </div>
        <ThemeButton lang={lang} />
        {voice === undefined ? null : (
          <button type="button" className={css.icon} onClick={onVoice} aria-pressed={voice} aria-label={voice ? "Voice replies on" : "Voice replies off"}>
            <Icon name={voice ? "soundOn" : "soundOff"} />
          </button>
        )}
        <button type="button" className={`${css.icon} ${css.cart}`} onClick={onCart} aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`}>
          <Icon name="cart" />
          {count ? <span className={css.badge}>{count > 99 ? "99+" : count}</span> : null}
        </button>
      </div>
    </header>
  );
}
