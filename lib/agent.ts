import type OpenAI from "openai";
import { getProduct, type Product } from "./catalog.ts";
import { viewCart, type CartLine, type CartView } from "./cart.ts";
import { EXTRACT_PROMPT, groundFacts, parseFacts, updateRequirements, type ChatMessage, type Requirements } from "./memory.ts";
import { buildSystemPrompt, type Lang } from "./prompt.ts";
import { runTool, tools, type TurnState } from "./tools.ts";
import { complete } from "./llm.ts";
import {
  allowedAmounts,
  claimsCartChange,
  firstQuestionOnly,
  mentionedProducts,
  numbersIn,
  wantsCartChange,
  wantsCatalogue,
  wrongPrices,
} from "./guards.ts";

type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

const MAX_STEPS = 6;
const MAX_CARDS = 12;
const MAX_SECTIONS = 5;
const MAX_PER_SECTION = 3;
const MAX_SENTENCES = 4;
const MAX_REPLY_CHARS = 600;
const TIME_BUDGET_MS = 30_000;
const REMINDER = "Now reply in 1-3 short spoken sentences (under 50 words, at most 3 products named, no lists, no ids), then the <meta> line.";

export interface AgentInput {
  message: string;
  history: ChatMessage[];
  cart: CartLine[];
  requirements: Requirements;
  onScreen: number[];
  lang: Lang;
}

export interface Section {
  title: string;
  ids: number[];
}

export interface AgentOutput {
  reply: string;
  products: Product[];
  sections: Section[];
  cart: CartView;
  requirements: Requirements;
}

export interface Meta {
  show: number[];
  sections: Section[];
  remember: Record<string, unknown>;
}

const ids = (list: unknown): number[] => (Array.isArray(list) ? list.map(Number).filter(Number.isInteger) : []);

function parseSections(list: unknown): Section[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && typeof s.title === "string" && s.title.trim())
    .map((s) => ({ title: String(s.title).trim().slice(0, 30), ids: ids(s.ids) }))
    .filter((s) => s.ids.length);
}

const FALLBACK_REPLY: Record<Lang, string> = {
  "en-IN": "Sorry, I didn't catch that. Could you tell me a bit more about what you need?",
  "hi-IN": "माफ़ कीजिए, मैं समझ नहीं पाया। क्या आप थोड़ा और बता सकते हैं कि आपको क्या चाहिए?",
};

// Splits the model output into the spoken reply and the trailing <meta> JSON.
export function parseReply(raw: string | null | undefined): { text: string; meta: Meta } {
  const meta: Meta = { show: [], sections: [], remember: {} };
  let text = (raw ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/<\/?think>/gi, "");

  const match = text.match(/<meta>([\s\S]*?)(<\/meta>|$)/i);
  if (match) {
    text = text.slice(0, match.index);
    try {
      const data = JSON.parse(match[1].trim());
      meta.show = ids(data?.show);
      meta.sections = parseSections(data?.sections);
      if (data?.remember && typeof data.remember === "object" && !Array.isArray(data.remember)) meta.remember = data.remember;
    } catch {
      // Malformed meta is ignored; the spoken reply is still usable.
    }
  }

  text = text
    .replace(/\s*\((?:ids?|product id)[:\s#]*[\d,\s]+\)/gi, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/\s*\n+\s*/g, " ")
    .trim();
  return { text: firstQuestionOnly(limitReply(text)), meta };
}

// Guards against runaway output: drops repeated sentences and caps length for speech.
export function limitReply(text: string): string {
  const sentences = text.match(/(?:\.(?=\d)|[^.!?।])+[.!?।]*/g) ?? [];
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const s of sentences) {
    const key = s.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push(s.trim());
    if (kept.length === MAX_SENTENCES) break;
  }
  let out = kept.join(" ");
  if (out.length > MAX_REPLY_CHARS) {
    const cut = out.slice(0, MAX_REPLY_CHARS);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("। "));
    out = end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}...`;
  }
  return out;
}

function screenContext(ids: number[]): string {
  const lines = ids
    .map(getProduct)
    .filter((p): p is Product => !!p)
    .map((p, i) => `${i + 1}. ${p.name} - Rs ${p.price_inr} (id ${p.id})`);
  return lines.length ? `\n\nPRODUCTS ON SCREEN (in order, from your last reply):\n${lines.join("\n")}` : "";
}

const NUDGE: Message = { role: "user", content: `(The shopper is waiting. ${REMINDER})` };

// Every product the model has seen this turn: search results, products on screen and cart items.
function knownProducts(input: AgentInput, state: TurnState): Product[] {
  const ids = new Set([...input.onScreen, ...input.cart.map((l) => l.id), ...state.found.keys(), ...state.cart.map((l) => l.id)]);
  return [...ids].map(getProduct).filter((p): p is Product => !!p);
}

const CATALOGUE_HINT =
  "(Server note: this is a broad need. Build a CATALOGUE: plan 3-5 sections that cover it (2 is fine for pets), call search_sections once with all of them, and put them in meta \"sections\". Don't ask a question first.)";

// Mistakes the reply makes that the server can prove: claimed cart changes that didn't happen, wrong prices,
// and a broad need answered with one product type.
function findProblems(text: string, meta: Meta, input: AgentInput, state: TurnState): string[] {
  const problems: string[] = [];
  const searched = new Set(state.log?.map((s) => s.query.toLowerCase())).size;
  if (wantsCatalogue(input.message) && meta.sections.length < 2 && searched < 2 && state.cart === input.cart) {
    problems.push(
      "This is a broad need (trip, pet, event or essentials). Answer with a catalogue: call search_sections once with 3-5 sections (2 for pets) and fill meta \"sections\" with titles and ids.",
    );
  }
  if (JSON.stringify(state.cart) === JSON.stringify(input.cart) && claimsCartChange(text)) {
    problems.push(
      "The cart did NOT change. If the shopper asked to add, remove or change items, call the cart tool now. Otherwise don't say anything was added or removed.",
    );
  }

  const known = knownProducts(input, state);
  const said = [input.message, ...input.history.filter((m) => m.role === "user").map((m) => m.content), ...Object.values(input.requirements)];
  const totals = [viewCart(input.cart), viewCart(state.cart)].flatMap((v) => [v.total, ...v.items.map((i) => i.line_total)]);
  const wrong = wrongPrices(text, allowedAmounts(known, [...numbersIn(said.join(" ")), ...totals]));
  if (wrong.length) {
    const real = known.slice(0, 15).map((p) => `${p.name} = Rs ${p.price_inr}`).join("; ");
    problems.push(`These prices are wrong: ${wrong.map((n) => `Rs ${n}`).join(", ")}. Real prices: ${real}. Use only these exact prices.`);
  }
  return problems;
}

// Calls the model, runs any tool calls, and repeats until it answers in text. Returns the raw answer.
async function runLoop(messages: Message[], state: TurnState, start: number): Promise<string> {
  for (let step = 0; step < MAX_STEPS; step++) {
    const lastStep = step === MAX_STEPS - 1 || Date.now() - start > TIME_BUDGET_MS;
    const res = await complete(
      {
        messages: lastStep ? [...messages, NUDGE] : messages,
        tools,
        tool_choice: lastStep ? "none" : "auto",
        temperature: 0.3,
        max_tokens: 2048,
      },
      { think: true },
    );
    const msg = res.choices[0]?.message;
    const calls = (msg?.tool_calls ?? []).filter((c) => c.type === "function");

    if (!calls.length || lastStep) return msg?.content ?? "";

    messages.push({ role: "assistant", content: msg?.content ?? null, tool_calls: calls });
    for (const call of calls) {
      const result = runTool(call.function.name, call.function.arguments, state);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify({ result, reminder: REMINDER }) });
    }
  }
  return "";
}

// Main model: searches, edits the cart and writes the spoken reply.
async function reply(input: AgentInput) {
  const state: TurnState = {
    cart: input.cart,
    found: new Map(),
    searches: 0,
    canEditCart: wantsCartChange(input.message),
    shown: input.onScreen,
    log: [],
  };

  const messages: Message[] = [
    { role: "system", content: buildSystemPrompt(input.lang, input.requirements, input.cart) + screenContext(input.onScreen) },
    ...input.history,
    { role: "user", content: wantsCatalogue(input.message) ? `${input.message}\n\n${CATALOGUE_HINT}` : input.message },
  ];

  const start = Date.now();
  const raw = await runLoop(messages, state, start);
  let { text, meta } = parseReply(raw);

  const problems = findProblems(text, meta, input, state);
  if (problems.length) {
    console.warn("[agent] reply failed checks, asking the model to fix it:", problems.join(" | ").slice(0, 300));
    messages.push(
      { role: "assistant", content: raw },
      { role: "user", content: `(System check: ${problems.join(" ")} Rewrite your reply. ${REMINDER})` },
    );
    const fixed = parseReply(await runLoop(messages, state, start));
    if (fixed.text) ({ text, meta } = fixed);
  }
  if (!text) {
    console.warn("[agent] empty reply, retrying. Raw:", JSON.stringify(raw).slice(0, 300));
    const res = await complete(
      { messages: [...messages, NUDGE], tools, tool_choice: "none", temperature: 0.5, max_tokens: 1024 },
      { fast: true },
    );
    ({ text, meta } = parseReply(res.choices[0]?.message?.content));
  }

  if (wantsCatalogue(input.message) && state.cart === input.cart) meta.sections = fillSections(meta.sections, state.log ?? []);
  const { products, sections } = pickCards(text, meta, knownProducts(input, state));
  return {
    text: text || FALLBACK_REPLY[input.lang],
    products,
    sections,
    cart: viewCart(state.cart),
    remember: meta.remember,
  };
}

const title = (query: string) => query.charAt(0).toUpperCase() + query.slice(1);

// Models often list one product per section, or forget sections. Each section is topped up from the search it came from,
// and with no sections at all, every search becomes a section.
export function fillSections(sections: Section[], log: { query: string; ids: number[] }[]): Section[] {
  const seen = new Set<string>();
  const searches = log.filter((s) => !seen.has(s.query.toLowerCase()) && seen.add(s.query.toLowerCase()));
  if (sections.length < 2 && searches.length >= 2) {
    return searches.map((s) => ({ title: title(s.query), ids: s.ids.slice(0, MAX_PER_SECTION) }));
  }
  return sections.map((s) => {
    const source = log.find((l) => l.ids.some((id) => s.ids.includes(id)));
    return source ? { ...s, ids: [...new Set([...s.ids, ...source.ids])] } : s;
  });
}

// Cards are the products the model listed plus any the reply names, but only ones it actually saw this turn.
// A catalogue keeps its sections; products named in the reply but missing from every section go in "More".
export function pickCards(text: string, meta: Meta, known: Product[]): { products: Product[]; sections: Section[] } {
  const byId = new Map(known.map((p) => [p.id, p]));
  const named = mentionedProducts(text, known);
  const used = new Set<number>();
  const take = (list: number[], max: number) => {
    const out: number[] = [];
    for (const id of list) {
      if (out.length >= max) break;
      if (!byId.has(id) || used.has(id)) continue;
      used.add(id);
      out.push(id);
    }
    return out;
  };

  const sections = meta.sections
    .slice(0, MAX_SECTIONS)
    .map((s) => ({ title: s.title, ids: take(s.ids, Math.min(MAX_PER_SECTION, MAX_CARDS - used.size)) }))
    .filter((s) => s.ids.length);

  if (sections.length) {
    const extra = take(named.map((p) => p.id), MAX_CARDS - used.size);
    if (extra.length) sections.push({ title: "More", ids: extra });
    return { products: sections.flatMap((s) => s.ids).map((id) => byId.get(id)!), sections };
  }

  const listed = take(meta.show, MAX_CARDS);
  const extra = take(named.map((p) => p.id), MAX_CARDS - listed.length);
  return { products: [...listed, ...extra].map((id) => byId.get(id)!), sections: [] };
}

// The assistant's last question gives meaning to short answers like "around 2000".
// Only the question is passed, so product names in the reply aren't mistaken for shopper facts.
function lastQuestion(history: ChatMessage[]): string {
  const text = [...history].reverse().find((m) => m.role === "assistant")?.content ?? "";
  const questions = text.match(/[^.!?।]*\?/g);
  return questions?.at(-1)?.trim() || "(none)";
}

// Grounding compares English words, so it only runs on English messages.
const isEnglish = (text: string) => !/[\u0900-\u097F]/.test(text);

// Fast model: pulls requirements from the latest message. Runs alongside reply(), so it adds no wait.
async function extractRequirements(input: AgentInput): Promise<Requirements> {
  const question = lastQuestion(input.history);
  try {
    const res = await complete(
      {
        messages: [
          { role: "system", content: EXTRACT_PROMPT },
          { role: "user", content: `Assistant's last question: ${question}\nShopper's latest message: ${input.message}` },
        ],
        temperature: 0,
        max_tokens: 400,
      },
      { fast: true },
    );
    const facts = parseFacts(res.choices[0]?.message?.content);
    return isEnglish(input.message) ? groundFacts(facts, `${question} ${input.message}`) : facts;
  } catch (e) {
    console.error("[agent] requirement extraction failed:", e instanceof Error ? e.message : e);
    return {};
  }
}

export async function runAgent(input: AgentInput): Promise<AgentOutput> {
  const [result, facts] = await Promise.all([reply(input), extractRequirements(input)]);
  const remembered = parseFacts(JSON.stringify(result.remember));
  const fromReply = isEnglish(input.message)
    ? groundFacts(remembered, `${lastQuestion(input.history)} ${input.message}`)
    : remembered;
  const updates = Object.entries({ ...fromReply, ...facts }).map(([key, value]) => ({ key, value }));

  return {
    reply: result.text,
    products: result.products,
    sections: result.sections,
    cart: result.cart,
    requirements: updateRequirements(input.requirements, updates),
  };
}
