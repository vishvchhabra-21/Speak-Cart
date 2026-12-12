// Replays the vague "gift for mom" turn through the full agent to check for blank replies:
// node --env-file=.env.local scripts/try-turn.ts
import { runAgent } from "../lib/agent.ts";

const input = {
  message: "It's for my mom",
  history: [
    { role: "user" as const, content: "I want to buy a gift" },
    { role: "assistant" as const, content: "Who is the gift for and what is your budget?" },
  ],
  cart: [],
  requirements: { product_type: "gift" },
  onScreen: [],
  lang: "en-IN" as const,
};

for (let i = 0; i < 5; i++) {
  const t0 = Date.now();
  const out = await runAgent(input);
  console.log(`#${i} ${Date.now() - t0}ms: ${out.reply}`);
}
