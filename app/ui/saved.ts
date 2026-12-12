import type { ChatMessage, Lang, Line, Product, Requirements, Section } from "./types.ts";

export interface Saved {
  history: ChatMessage[];
  cart: Line[];
  requirements: Requirements;
  cards: Product[];
  sections: Section[];
  lang: Lang;
  voice: boolean;
  privacySeen: boolean;
}

const KEY = "speakcart:v1";
const OLD_KEY = "cartly:v1";
const MAX_SAVED_MESSAGES = 100;

export const EMPTY: Saved = {
  history: [],
  cart: [],
  requirements: {},
  cards: [],
  sections: [],
  lang: "en-IN",
  voice: true,
  privacySeen: false,
};

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// Storage can be full, disabled (private mode) or hold old data, so every read is checked.
export function load(): Saved {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? "null");
    if (!isObject(data)) return EMPTY;
    return {
      history: Array.isArray(data.history)
        ? data.history.filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
        : [],
      cart: Array.isArray(data.cart)
        ? data.cart.filter((l: any) => Number.isInteger(l?.id) && l.quantity > 0 && typeof l.name === "string" && l.price_inr > 0)
        : [],
      requirements: isObject(data.requirements) ? (data.requirements as Requirements) : {},
      cards: Array.isArray(data.cards) ? data.cards.filter((p: any) => Number.isInteger(p?.id) && typeof p.name === "string") : [],
      sections: Array.isArray(data.sections)
        ? data.sections.filter((s: any) => typeof s?.title === "string" && Array.isArray(s.ids) && s.ids.every(Number.isInteger))
        : [],
      lang: data.lang === "hi-IN" ? "hi-IN" : "en-IN",
      voice: data.voice !== false,
      privacySeen: data.privacySeen === true,
    };
  } catch {
    return EMPTY;
  }
}

export function save(state: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, history: state.history.slice(-MAX_SAVED_MESSAGES) }));
  } catch {
    // Not saving is fine; the session still works in memory.
  }
}
