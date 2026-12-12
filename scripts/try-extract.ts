// Shows raw requirement-extraction output: node --env-file=.env.local scripts/try-extract.ts
import { complete } from "../lib/llm.ts";
import { EXTRACT_PROMPT, parseFacts } from "../lib/memory.ts";

const cases = [
  ["What's your budget for the gift?", "She is 55 and loves cooking"],
  ["(none)", "मुझे गोवा ट्रिप के लिए कुछ चीज़ें चाहिए"],
  ["आपको किस तरह की चीज़ें चाहिए?", "बजट 3000 रुपये है, मैं पुरुष हूँ"],
];

for (const [assistant, shopper] of cases) {
  const t0 = Date.now();
  const res = await complete(
    {
      messages: [
        { role: "system", content: EXTRACT_PROMPT },
        { role: "user", content: `Assistant's previous message: ${assistant}\nShopper's latest message: ${shopper}` },
      ],
      temperature: 0,
      max_tokens: 400,
    },
    { fast: true },
  );
  const msg: any = res.choices[0].message;
  console.log(`\n${shopper} (${Date.now() - t0}ms, ${res.model}, finish=${res.choices[0].finish_reason})`);
  console.log("raw:", JSON.stringify(msg.content));
  console.log("parsed:", parseFacts(msg.content));
}
