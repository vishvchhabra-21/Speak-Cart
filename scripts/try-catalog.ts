// Live checks for "show first", catalogues and "more options":
// node --env-file=.env.local scripts/try-catalog.ts
import { runAgent, type AgentInput, type AgentOutput } from "../lib/agent.ts";

const base: AgentInput = { message: "", history: [], cart: [], requirements: {}, onScreen: [], lang: "en-IN" };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function print(label: string, out: AgentOutput, ms: number) {
  console.log(`\n=== ${label} (${ms}ms)\n${out.reply}`);
  if (out.sections.length) for (const s of out.sections) console.log(`  [${s.title}] ${s.ids.map((id) => out.products.find((p) => p.id === id)?.type).join(", ")}`);
  else console.log(`  cards: ${out.products.map((p) => p.type).join(", ") || "(none)"}`);
}

async function turn(label: string, input: AgentInput) {
  const t0 = Date.now();
  const out = await runAgent(input);
  print(label, out, Date.now() - t0);
  await wait(30_000);
  return out;
}

await turn("Goa trip", { ...base, message: "Suggest items for a 5 day Goa trip for me and my girlfriend" });
await turn("Puppy", { ...base, message: "Show me something for my puppy" });
const tee = await turn("T-shirt (no size asked?)", { ...base, message: "I want a t-shirt" });
await turn("More options", {
  ...base,
  message: "Show me more options",
  history: [
    { role: "user", content: "I want a t-shirt" },
    { role: "assistant", content: tee.reply },
  ],
  onScreen: tee.products.map((p) => p.id),
});
await turn("Gift for dad", { ...base, message: "Gift for my dad" });
