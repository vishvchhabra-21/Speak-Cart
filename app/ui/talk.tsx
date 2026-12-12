import { Card, SkeletonCard } from "./card.tsx";
import { answerChips } from "./chips.ts";
import { isHindi } from "./format.ts";
import type { Voice } from "./machine.ts";
import { Orb } from "./orb.tsx";
import { ProductRow } from "./product-row.tsx";
import type { Text } from "./text.ts";
import type { Item, Lang, Line, Product, Section } from "./types.ts";
import { Wave } from "./wave.tsx";
import css from "./talk.module.css";

export interface Failure {
  message: string;
  retry?: () => void;
}

interface Props {
  text: Text;
  lang: Lang;
  voice: Voice;
  asked: string;
  reply: string;
  cards: Product[];
  sections: Section[];
  failure: Failure | null;
  cart: Line[];
  busy: boolean;
  showPrivacy: boolean;
  onOrb: () => void;
  onCancel: () => void;
  onSend: (message: string) => void;
  onAdd: (p: Item) => void;
}

export function Talk(props: Props) {
  const { text, lang, voice, asked, reply, cards, sections, failure, cart, busy, showPrivacy, onOrb, onCancel, onSend, onAdd } = props;
  const thinking = voice.phase === "thinking";
  const listening = voice.phase === "listening";
  const fresh = !reply && !asked;
  const card = (p: Product) => (
    <Card key={p.id} product={p} number={cards.indexOf(p) + 1} inCart={cart.find((l) => l.id === p.id)?.quantity ?? 0} busy={busy} onAdd={onAdd} />
  );
  const sectionsWithItems = sections
    .map((s) => ({ title: s.title, items: s.ids.map((id) => cards.find((p) => p.id === id)).filter((p): p is Product => !!p) }))
    .filter((g) => g.items.length);
  const groups = sectionsWithItems.length ? sectionsWithItems : [{ title: text.suggestions, items: cards }];
  const chips =
    thinking || failure ? [] : fresh ? text.chips : answerChips(reply, lang).map((c) => ({ label: c, message: c }));
  const label =
    voice.phase === "speaking" ? text.speaking : voice.phase === "listening" ? text.listening : thinking ? text.thinking : "";

  return (
    <div className={css.talk}>
      <div className={css.top}>
        <Orb
          phase={voice.phase}
          size="md"
          label={voice.phase === "speaking" ? "Stop speaking" : listening ? "Done talking, send" : "Start talking"}
          onTap={onOrb}
        />
        <Wave phase={voice.phase} />
        {label ? <span className={css.state}>{label}</span> : null}
      </div>

      {listening ? (
        <p className={`${css.asked} ${css.live}`} lang={isHindi(voice.interim) ? "hi" : undefined}>
          {voice.interim || text.speakNow}
        </p>
      ) : asked ? (
        <p className={css.asked} lang={isHindi(asked) ? "hi" : undefined}>
          <span className="sr-only">{text.you}: </span>
          {asked}
        </p>
      ) : null}

      <div className={css.replyBox} aria-live="polite" aria-atomic="true">
        {thinking ? (
          <div className={css.thinking}>
            <p className={css.reply}>{text.thinking}</p>
            {voice.slow ? <p className={css.slow}>{text.slow}</p> : null}
            <button type="button" className={css.ghost} onClick={onCancel}>
              Cancel
            </button>
          </div>
        ) : failure ? (
          <div className={css.thinking}>
            <p className={css.error}>{failure.message}</p>
            {failure.retry ? (
              <button type="button" className={css.primary} onClick={failure.retry}>
                Retry
              </button>
            ) : null}
          </div>
        ) : (
          <p key={reply} className={`${css.reply} ${reply.length > 140 ? css.long : ""}`} lang={isHindi(reply) ? "hi" : undefined}>
            {reply || text.greeting}
          </p>
        )}
      </div>

      {chips.length ? (
        <div className={css.chips}>
          {chips.map((c) => (
            <button key={c.label} type="button" className={css.chip} onClick={() => onSend(c.message)}>
              {c.label}
            </button>
          ))}
        </div>
      ) : null}

      {thinking ? (
        <div className={css.scroller} aria-hidden="true">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : cards.length ? (
        groups.map(({ title, items }) => (
          <ProductRow key={items.map((p) => p.id).join(",")} title={title} text={text}>
            {items.map(card)}
          </ProductRow>
        ))
      ) : null}

      {showPrivacy ? <p className={css.privacy}>{text.privacy}</p> : null}
    </div>
  );
}
