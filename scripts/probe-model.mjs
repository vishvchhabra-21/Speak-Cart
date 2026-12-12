// Checks a model answers, makes tool calls, and how fast it is.
// Usage: node --env-file=.env.local scripts/probe-model.mjs [model] [nvidia|groq]
import OpenAI from "openai";

const provider = process.argv[3] || "nvidia";
const client =
  provider === "groq"
    ? new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1" })
    : new OpenAI({ apiKey: process.env.NVIDIA_API_KEY, baseURL: process.env.NVIDIA_BASE_URL });
const model = process.argv[2] || (provider === "groq" ? process.env.GROQ_MODEL : process.env.NVIDIA_MODEL);

const tools = [{
  type: "function",
  function: {
    name: "search_products",
    description: "Search the shop catalog",
    parameters: { type: "object", properties: { query: { type: "string" }, max_price: { type: "number" } }, required: ["query"] },
  },
}];

const variants =
  provider === "groq"
    ? { default: {} }
    : {
        "thinking on": { chat_template_kwargs: { enable_thinking: true } },
        "thinking off": { chat_template_kwargs: { enable_thinking: false } },
      };

for (const [label, extra] of Object.entries(variants)) {
  for (const prompt of ["Find me a gym t-shirt under 500 rupees", "Reply with only this JSON: {\"ok\":true}"]) {
    const t0 = Date.now();
    try {
      const res = await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: "You are a shopping assistant. Use tools to find products." },
          { role: "user", content: prompt },
        ],
        tools,
        temperature: 0.3,
        max_tokens: 1024,
        ...extra,
      });
      const c = res.choices[0];
      console.log(`[${model} ${label}] ${Date.now() - t0}ms finish=${c.finish_reason}`,
        "| content:", JSON.stringify(c.message.content)?.slice(0, 80), "| tools:", c.message.tool_calls?.map((t) => t.function.arguments).join(" "));
    } catch (e) {
      console.log(`[${model} ${label}] ${Date.now() - t0}ms ERROR ${e.status}: ${e.message?.slice(0, 120)}`);
    }
  }
}
