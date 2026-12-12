// Replays one turn and prints every tool call the model makes, by watching the provider requests:
// node --env-file=.env.local scripts/trace-turn.ts
import { runAgent } from "../lib/agent.ts";

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const res = await realFetch(url, init);
  const body = JSON.parse(String(init?.body ?? "{}"));
  if (body.tools) {
    const data = await res.clone().json();
    for (const call of data.choices?.[0]?.message?.tool_calls ?? []) console.log(`  tool: ${call.function.name} ${call.function.arguments}`);
  }
  return res;
};

const input = {
  message: "I need a steel water bottle under 600",
  history: [
    { role: "user" as const, content: "Gift ideas for dad" },
    { role: "assistant" as const, content: "What kind of gift are you looking for, something like clothing, gadgets, or something for his hobbies, and do you have a budget in mind?" },
    { role: "user" as const, content: "Under Rs 500" },
    { role: "assistant" as const, content: "Does he prefer something practical like a gadget or accessory, or something personal like clothing or grooming items?" },
  ],
  cart: [],
  requirements: { recipient: "dad", budget: "under 500" },
  onScreen: [],
  lang: "en-IN" as const,
};

for (let i = 0; i < 3; i++) {
  console.log(`#${i}`);
  const out = await runAgent(input);
  console.log(`  reply: ${out.reply}\n  cards: ${out.products.map((p) => p.id).join(", ")}`);
}
