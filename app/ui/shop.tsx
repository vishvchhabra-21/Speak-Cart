"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ChatError, sendChat } from "./api.ts";
import { BottomBar } from "./bottom-bar.tsx";
import { addLine, cartCount, cartTotal, describeChange, sameCart, setQty, toLine } from "./cart.ts";
import { CartView } from "./cart-view.tsx";
import { isHindi, rupees, shortName } from "./format.ts";
import { History } from "./history.tsx";
import { Icon } from "./icons.tsx";
import { reduce, START, type VoiceEvent } from "./machine.ts";
import { listen, micSupported, UNSUPPORTED } from "./mic.ts";
import { Orb } from "./orb.tsx";
import { EMPTY, load, save, type Saved } from "./saved.ts";
import { Sheet } from "./sheet.tsx";
import { initSpeech, speak, stopSpeech, unlockSpeech } from "./speech.ts";
import { Store } from "./store.tsx";
import { Talk, type Failure } from "./talk.tsx";
import { textFor } from "./text.ts";
import { Toast, type ToastData } from "./toast.tsx";
import { TopBar } from "./top-bar.tsx";
import type { CategoryTile, Item, Lang, Line } from "./types.ts";
import css from "./shop.module.css";

const HISTORY_SENT = 20;
const SLOW_MS = 6_000;
const TIMEOUT_MS = 60_000;
const TOAST_MS = 8_000;
// Silent listening rounds in voice mode before the mic pauses itself (saves battery, avoids an always-on mic).
const QUIET_ROUNDS = 3;

interface Props {
  items: Item[];
  categories: CategoryTile[];
}

const lastOf = (saved: Saved, role: "user" | "assistant") =>
  [...saved.history].reverse().find((m) => m.role === role)?.content ?? "";

export function Shop({ items, categories }: Props) {
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [voice, dispatch] = useReducer(reduce, START);
  const [ai, setAi] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [typing, setTyping] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [draft, setDraft] = useState("");
  const [asked, setAsked] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [sheet, setSheet] = useState<"cart" | "history" | null>(null);
  const [privacyNow, setPrivacyNow] = useState(false);

  // Async callbacks (speech end, mic results, replies) read these refs so they always see the current state.
  const latest = useRef(saved);
  latest.current = saved;
  const live = useRef({ ai, typing, muted });
  live.current = { ai, typing, muted };
  const phase = useRef(START);
  const quiet = useRef(0);
  const request = useRef<AbortController | null>(null);
  const mic = useRef<ReturnType<typeof listen>>(null);
  const dock = useRef<HTMLElement>(null);
  const shopPane = useRef<HTMLDivElement>(null);
  const talkPane = useRef<HTMLDivElement>(null);

  const text = textFor(saved.lang);
  const busy = voice.phase === "thinking";
  const update = useCallback((patch: Partial<Saved>) => setSaved((s) => ({ ...s, ...patch })), []);

  // Dispatches and tracks the new phase right away, so the next line of code can rely on it.
  const go = (event: VoiceEvent) => {
    phase.current = reduce(phase.current, event);
    dispatch(event);
  };

  // Voice mode: the assistant is open, the shopper hasn't switched to typing and hasn't muted the mic.
  const voiceMode = () => live.current.ai && !live.current.typing && !live.current.muted;

  useEffect(() => {
    const s = load();
    setSaved(s);
    setAsked(lastOf(s, "user"));
    setLoaded(true);
    initSpeech();
    return () => {
      request.current?.abort();
      mic.current?.cancel();
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (loaded) save(saved);
  }, [saved, loaded]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (voice.phase !== "thinking") return;
    const t = setTimeout(() => go({ type: "slow" }), SLOW_MS);
    return () => clearTimeout(t);
  }, [voice.phase]);

  const notify = (text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo });

  const showError = (message: string, retry?: () => void) => {
    setAi(true);
    setFailure({ message, retry });
    go({ type: "fail", error: message });
  };

  // In voice mode the mic opens again as soon as the reply has been spoken, so the shopper never has to tap.
  const afterReply = () => {
    if (voiceMode()) startListening();
  };

  async function send(input: string) {
    const message = input.trim().slice(0, 500);
    if (!message || request.current) return;
    unlockSpeech();
    stopSpeech();

    const s = latest.current;
    const before = s.cart;
    setAi(true);
    setFailure(null);
    setToast(null);
    setAsked(message);
    setDraft("");
    talkPane.current?.scrollTo({ top: 0 });
    go({ type: "think" });

    const controller = new AbortController();
    request.current = controller;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, TIMEOUT_MS);

    try {
      const data = await sendChat(
        {
          message,
          history: s.history.slice(-HISTORY_SENT),
          cart: before.map(({ id, quantity }) => ({ id, quantity })),
          requirements: s.requirements,
          onScreen: s.cards.map((p) => p.id),
          lang: s.lang,
        },
        controller.signal,
      );
      const cart = data.cart.items.map((i) => toLine(i, i.quantity));
      const changed = !sameCart(before, cart);
      // New products replace the old ones. After a cart change ("add the second one") the old cards stay when the
      // reply brings nothing new, so the other options remain. Otherwise old cards would be stale next to a new answer.
      const keep = changed && data.products.every((p) => s.cards.some((c) => c.id === p.id));
      setSaved((cur) => ({
        ...cur,
        history: [...cur.history, { role: "user", content: message }, { role: "assistant", content: data.reply }],
        cart,
        requirements: data.requirements ?? cur.requirements,
        cards: keep ? cur.cards : data.products,
        sections: keep ? cur.sections : (data.sections ?? []),
      }));
      if (changed) notify(`${describeChange(before, cart)} · Total ${rupees(cartTotal(cart))}`, () => update({ cart: before }));

      const spoke =
        live.current.ai &&
        latest.current.voice &&
        speak(data.reply, isHindi(data.reply) ? "hi-IN" : "en-IN", () => {
          go({ type: "done" });
          afterReply();
        });
      if (spoke) go({ type: "speak" });
      else {
        go({ type: "done" });
        afterReply();
      }
    } catch (e) {
      if (controller.signal.aborted && !timedOut) {
        go({ type: "done" });
        setDraft(message);
        setAsked(lastOf(latest.current, "user"));
        return;
      }
      const reason = timedOut
        ? "This is taking too long. Please try again."
        : e instanceof ChatError
          ? `${e.message}${e.retryAfter ? ` Try again in ${e.retryAfter}s.` : ""}`
          : "Something went wrong. Please try again.";
      showError(reason, () => send(message));
    } finally {
      clearTimeout(timer);
      request.current = null;
    }
  }

  function startListening() {
    if (phase.current.phase === "thinking" || phase.current.phase === "listening") return;
    unlockSpeech();
    stopSpeech();
    if (!micSupported()) {
      setTyping(true);
      return showError(UNSUPPORTED);
    }
    setFailure(null);
    setPaused(false);
    setPrivacyNow(!latest.current.privacySeen);
    if (!latest.current.privacySeen) update({ privacySeen: true });
    go({ type: "listen" });
    mic.current = listen(latest.current.lang, {
      onInterim: (t) => go({ type: "hear", text: t }),
      onFinal: (t) => {
        mic.current = null;
        quiet.current = 0;
        send(t);
      },
      onError: (message, code) => {
        mic.current = null;
        if (code === "no-speech" && voiceMode()) {
          go({ type: "done" });
          if (++quiet.current < QUIET_ROUNDS) setTimeout(() => voiceMode() && startListening(), 250);
          else {
            quiet.current = 0;
            setPaused(true);
          }
          return;
        }
        if (code !== "no-speech") setTyping(true);
        showError(message);
      },
      onCancel: () => {
        mic.current = null;
        go({ type: "done" });
      },
    });
  }

  // Orb or status pill: send now while listening, interrupt while speaking, otherwise start listening.
  function onTalk() {
    if (phase.current.phase === "listening") return mic.current?.stop();
    if (phase.current.phase === "speaking") {
      stopSpeech();
      go({ type: "done" });
    }
    setMuted(false);
    quiet.current = 0;
    startListening();
  }

  function onMute() {
    if (muted) {
      setMuted(false);
      quiet.current = 0;
      if (phase.current.phase !== "speaking") startListening();
      return;
    }
    mic.current?.cancel();
    setMuted(true);
  }

  function onTyping(on: boolean) {
    setTyping(on);
    if (on) return mic.current?.cancel();
    setMuted(false);
    quiet.current = 0;
    startListening();
  }

  function addProduct(p: Item) {
    if (busy) return;
    const before = saved.cart;
    const result = addLine(before, p);
    if (result.error) return notify(result.error);
    update({ cart: result.cart });
    notify(`Added ${shortName(p.name, 4)} · Total ${rupees(cartTotal(result.cart))}`, () => update({ cart: before }));
  }

  function changeQty(id: number, quantity: number) {
    if (busy) return;
    update({ cart: setQty(saved.cart, id, quantity) });
  }

  function toggleVoice() {
    if (saved.voice && voice.phase === "speaking") {
      stopSpeech();
      go({ type: "done" });
      afterReply();
    }
    update({ voice: !saved.voice });
  }

  function openCart() {
    if (window.matchMedia("(min-width: 1024px)").matches) dock.current?.focus();
    else setSheet("cart");
  }

  function backToTop() {
    shopPane.current?.focus({ preventScroll: true });
    shopPane.current?.scrollTo({ top: 0 });
  }

  function startOver() {
    request.current?.abort();
    mic.current?.cancel();
    stopSpeech();
    go({ type: "done" });
    update({ history: [], cart: [], requirements: {}, cards: [], sections: [] });
    setAsked("");
    setFailure(null);
    setToast(null);
    setSheet(null);
  }

  // The assistant opens in voice mode and starts listening straight away (the bubble tap allows the mic).
  function openAi(message?: string) {
    const canTalk = micSupported();
    live.current = { ai: true, typing: !canTalk, muted: false };
    setAi(true);
    setTyping(!canTalk);
    setMuted(false);
    setPaused(false);
    quiet.current = 0;
    if (message) send(message);
    else if (canTalk) startListening();
  }

  function closeAi() {
    mic.current?.cancel();
    stopSpeech();
    if (["speaking", "listening", "error"].includes(phase.current.phase)) go({ type: "done" });
    if (!failure?.retry) setFailure(null);
    live.current = { ...live.current, ai: false };
    setAi(false);
  }

  const closeSheet = useCallback(() => setSheet(null), []);
  const count = cartCount(saved.cart);
  const cartPanel = (cart: Line[]) => <CartView cart={cart} busy={busy} onQty={changeQty} />;

  return (
    <div className={css.app}>
      <div className={css.bg} aria-hidden="true">
        <span className={css.blobA} />
        <span className={css.blobB} />
        <span className={css.blobC} />
      </div>

      <div className={css.frame}>
        <TopBar
          lang={saved.lang}
          voice={ai ? saved.voice : undefined}
          count={count}
          onLang={(lang: Lang) => update({ lang })}
          onVoice={toggleVoice}
          onCart={openCart}
          onBack={ai ? closeAi : undefined}
        />

        <main className={css.main}>
          <div
            ref={shopPane}
            tabIndex={-1}
            className={css.pane}
            hidden={ai}
            onScroll={({ currentTarget }) => setShowTop(currentTarget.scrollTop > currentTarget.clientHeight * 0.7)}
          >
            <Store text={text} items={items} categories={categories} cart={saved.cart} busy={busy} onAdd={addProduct} onAsk={openAi} />
          </div>
          <div ref={talkPane} className={`${css.pane} ${css.aiPane}`} hidden={!ai}>
            <Talk
              text={text}
              lang={saved.lang}
              voice={voice}
              asked={asked}
              reply={lastOf(saved, "assistant")}
              cards={saved.cards}
              sections={saved.sections}
              failure={failure}
              cart={saved.cart}
              busy={busy}
              showPrivacy={privacyNow}
              onOrb={onTalk}
              onCancel={() => request.current?.abort()}
              onSend={send}
              onAdd={addProduct}
            />
          </div>
        </main>

        {ai ? (
          <BottomBar
            text={text}
            phase={voice.phase}
            typing={typing}
            muted={muted}
            paused={paused}
            draft={draft}
            onDraft={setDraft}
            onTyping={onTyping}
            onTalk={onTalk}
            onMute={onMute}
            onSend={send}
            onHistory={() => setSheet("history")}
            onShop={closeAi}
          />
        ) : (
          <div className={css.shelf}>
            <button type="button" className={css.bubble} onClick={() => openAi()}>
              <Orb phase={voice.phase} size="md" label="" />
              <span>{text.askAiLong}</span>
              <Icon name="mic" size={19} />
            </button>
            {showTop ? (
              <button type="button" className={css.toTop} aria-label={text.top} onClick={backToTop}>
                <Icon name="up" />
              </button>
            ) : null}
          </div>
        )}
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>

      <aside ref={dock} className={`${css.dock} glass`} aria-label="Cart" tabIndex={-1}>
        <h2 className={css.dockTitle}>
          <Icon name="cart" /> Your cart
          <span aria-label={`${count} items`}>{count}</span>
        </h2>
        <div className={css.dockBody}>{cartPanel(saved.cart)}</div>
      </aside>

      <Sheet open={sheet === "cart"} title="Your cart" onClose={closeSheet} className={css.mobileOnly}>
        {cartPanel(saved.cart)}
      </Sheet>
      <Sheet open={sheet === "history"} title="Chat history" onClose={closeSheet}>
        <History history={saved.history} you={text.you} onStartOver={startOver} />
      </Sheet>
    </div>
  );
}
