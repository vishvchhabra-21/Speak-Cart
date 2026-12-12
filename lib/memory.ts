// Short-term memory: recent chat turns plus a running list of the shopper's requirements.

export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export type Requirements = Record<string, string>;

export const MAX_MESSAGE_CHARS = 500;
const MAX_HISTORY_CHARS = 2000;
const MAX_REQUIREMENTS = 20;
const MAX_KEY_CHARS = 40;
const MAX_VALUE_CHARS = 150;

export function historyLimit(): number {
  const n = Number(process.env.CHAT_HISTORY_LIMIT);
  return Number.isInteger(n) && n >= 2 && n <= 60 ? n : 20;
}

// Keeps the last N valid turns, merges same-role neighbours and makes sure it starts with the user.
export function cleanHistory(input: unknown, limit = historyLimit()): ChatMessage[] {
  if (!Array.isArray(input)) return [];
  const merged: ChatMessage[] = [];
  for (const raw of input) {
    if (raw?.role !== "user" && raw?.role !== "assistant") continue;
    if (typeof raw.content !== "string") continue;
    const content = raw.content.trim().slice(0, MAX_HISTORY_CHARS);
    if (!content) continue;
    const last = merged[merged.length - 1];
    if (last?.role === raw.role) last.content = `${last.content}\n${content}`.slice(-MAX_HISTORY_CHARS);
    else merged.push({ role: raw.role, content });
  }
  const recent = merged.slice(-limit);
  while (recent.length && recent[0].role !== "user") recent.shift();
  return recent;
}

const PLACEHOLDER =
  /^(not specified|not mentioned|unspecified|unknown|none|null|undefined|n\/?a|-|any|value|yes|no|she|he|her|him|they|them|it|this|that)$|\b(add it|sounds good|first one)\b/i;

const cleanKey = (key: string) => {
  const k = key.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, MAX_KEY_CHARS);
  return k.startsWith("cart") ? "" : k;
};

const isPlaceholder = (value: string) => PLACEHOLDER.test(value.trim());

export function cleanRequirements(input: unknown): Requirements {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const out: Requirements = {};
  for (const [k, v] of Object.entries(input).slice(0, MAX_REQUIREMENTS)) {
    const key = cleanKey(k);
    if (key && typeof v === "string" && v.trim() && !isPlaceholder(v)) out[key] = v.trim().slice(0, MAX_VALUE_CHARS);
  }
  return out;
}

export const EXTRACT_PROMPT = `You extract shopping requirements from a chat between a shopper and a shop assistant.
Return ONLY a JSON object of facts stated by the shopper in their LATEST message, using short snake_case English keys and short values translated to English (even if the shopper writes in Hindi).
Key names to use when they apply: recipient, recipient_age, gender, budget, size, occasion, trip_destination, interests, use_case, preferred_colour, preferred_brand, quantity, product_type.
Most messages contain only 0-2 facts. Never fill in keys the shopper didn't mention.
Values must be concrete facts like "mom", "55", "cooking", "Rs 2000". Never use pronouns ("she") or commands ("add it", "first one") as values.
Interpret short answers using the assistant's last question (e.g. "around 2000" after "what's your budget?" means {"budget":"around Rs 2000"}).
Only include facts the shopper actually stated. Never output placeholder values like "not specified" or "unknown".
Never extract facts from the assistant's message, and never include cart contents or totals.
Return {} if the latest message states no new facts (e.g. "add it", "what's in my cart?").`;

// Pulls a JSON object out of model text that may contain extra words or code fences.
export function parseFacts(text: string | null | undefined): Requirements {
  const match = (text ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").match(/\{[\s\S]*\}/);
  if (!match) return {};
  try {
    const data = JSON.parse(match[0]);
    const facts: Requirements = {};
    for (const [k, v] of Object.entries(data ?? {})) {
      if (v != null && typeof v !== "object" && String(v).trim()) facts[k] = String(v);
    }
    return cleanRequirements(facts);
  } catch {
    return {};
  }
}

const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]{3,}|\d+/g) ?? []);

// Keeps only facts whose value shares a word or number with what was actually said.
// Stops the extractor from inventing details. Only safe for English input.
export function groundFacts(facts: Requirements, said: string): Requirements {
  const saidWords = words(said);
  const out: Requirements = {};
  for (const [k, v] of Object.entries(facts)) {
    if ([...words(v)].some((w) => saidWords.has(w) || saidWords.has(w.replace(/s$/, "")))) out[k] = v;
  }
  return out;
}

// Applies key/value updates; an empty value removes the key.
export function updateRequirements(current: Requirements, updates: unknown): Requirements {
  const next = { ...current };
  if (!Array.isArray(updates)) return next;
  for (const u of updates) {
    const key = typeof u?.key === "string" ? cleanKey(u.key) : "";
    if (!key) continue;
    const value = typeof u.value === "string" ? u.value.trim().slice(0, MAX_VALUE_CHARS) : "";
    if (isPlaceholder(value)) continue;
    if (value) next[key] = value;
    else delete next[key];
  }
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_REQUIREMENTS))) delete next[k];
  return next;
}
