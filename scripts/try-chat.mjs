// End-to-end check against a running server: node scripts/try-chat.mjs [baseUrl]
const base = process.argv[2] || "http://localhost:3000";
const catalog = (await import("../data/catalog.json", { with: { type: "json" } })).default;
const prices = new Map(catalog.map((p) => [p.id, p.price_inr]));
const { allowedAmounts, claimsCartChange, numbersIn, wrongPrices } = await import("../lib/guards.ts");
const issues = { fakeCart: 0, wrongPrice: 0, errors: 0 };

async function post(body, headers = {}) {
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function conversation(title, turns, lang = "en-IN") {
  console.log(`\n=== ${title} ===`);
  let history = [];
  let cart = [];
  let requirements = {};
  let onScreen = [];
  for (const message of turns) {
    const t0 = Date.now();
    const { status, data } = await post({ message, history, cart, requirements, onScreen, lang }, { "x-forwarded-for": title });
    console.log(`\nYOU: ${message}`);
    if (status !== 200) {
      console.log(`ERROR ${status}:`, data);
      issues.errors++;
      return;
    }
    console.log(`AI (${Date.now() - t0}ms): ${data.reply}`);
    if (data.products.length) console.log("  cards:", data.products.map((p) => `${p.name.slice(0, 40)} Rs${p.price_inr}`).join(" | "));
    console.log("  memory:", JSON.stringify(data.requirements));
    console.log(`  cart: ${data.cart.count} items, Rs ${data.cart.total}`);
    for (const item of data.cart.items) {
      if (prices.get(item.id) !== item.price_inr) console.log("  !! PRICE MISMATCH", item);
    }
    const before = JSON.stringify(cart);
    const after = JSON.stringify(data.cart.items.map(({ id, quantity }) => ({ id, quantity })));
    if (before === after && claimsCartChange(data.reply)) {
      console.log("  !! SAYS CART CHANGED BUT IT DIDN'T");
      issues.fakeCart++;
    }
    const said = [message, ...history.filter((m) => m.role === "user").map((m) => m.content)].join(" ");
    const shown = [...data.products, ...data.cart.items];
    const allowed = allowedAmounts(shown, [...numbersIn(said), data.cart.total, ...data.cart.items.map((i) => i.line_total)]);
    const wrong = wrongPrices(data.reply, allowed);
    if (wrong.length) {
      console.log("  !! PRICE NOT ON ANY CARD OR CART:", wrong.join(", "));
      issues.wrongPrice++;
    }
    history = [...history, { role: "user", content: message }, { role: "assistant", content: data.reply }];
    cart = data.cart.items.map(({ id, quantity }) => ({ id, quantity }));
    requirements = data.requirements;
    if (data.products.length) onScreen = data.products.map((p) => p.id);
  }
}

await conversation("vague gift", [
  "I want to buy a gift",
  "It's for my mom",
  "She is 55 and loves cooking",
  "Around 2000 rupees",
  "Something useful for the kitchen",
  "The first one sounds good, add it",
  "What's in my cart?",
]);

await conversation("specific", ["Add two men's gym t-shirts under 500 to my cart"]);

await conversation("hindi", ["मुझे गोवा ट्रिप के लिए कुछ चीज़ें चाहिए", "बजट 3000 रुपये है, मैं पुरुष हूँ"], "hi-IN");

console.log("\n=== validation ===");
console.log("empty:", (await post({ message: "" })).status);
console.log("too long:", (await post({ message: "x".repeat(501) })).status);
console.log("bad json:", (await post("{nope")).status);
let limited = 0;
for (let i = 0; i < 14; i++) if ((await post({ message: "" }, { "x-forwarded-for": "spammer" })).status === 429) limited++;
console.log("rate limited after burst:", limited);
console.log("\n=== issues ===", JSON.stringify(issues));
