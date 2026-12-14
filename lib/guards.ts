import type { Product } from "./catalog.ts";

// Checks on the model's reply. Smaller, faster models slip on these, so the server verifies instead of trusting.

// The reply says the cart changed. Used to catch "added" when no cart tool was called.
export function claimsCartChange(text: string): boolean {
  return /\b(added|adding|removed|removing|cleared|updated your cart|(is|are) now in your cart)\b|जोड़ (दिया|दी|दिए|रहा|रही)|हटा (दिया|दी|दिए)/i.test(text);
}

const CART_INTENT =
  /\b(add|adding|buy|purchase|order|take|get|give|cart|remove|delete|drop|clear|empty|replace|swap|instead|increase|decrease|reduce|quantity|qty|more|less|yes|yeah|yep|yup|sure|ok|okay|go ahead|both|first|second|third|last|one|daal|dal|lelo|le lo|hata)\b|जोड़|डाल|ले लो|लेना|लूंगा|लूँगा|खरीद|हटा|निकाल|बदल|हाँ|हां|ठीक|पहला|पहली|दूसरा|दूसरी|तीसरा|दोनों|कार्ट|ऑर्डर/i;

const BROWSE_MORE = /\b(more|other|different|another|new)\s+(options?|choices?|products?|items?|ideas?|styles?|suggestions?|ones)\b|\bshow\s+(me\s+)?more\b|\bsuggest\b|और (विकल्प|दिखा|ऑप्शन)/i;
const EXPLICIT_ADD = /\b(add|buy|purchase|order|cart)\b|जोड़|डाल|खरीद|कार्ट/i;

// The shopper's message could be asking to change the cart. Cart tools are blocked otherwise.
// "Show me more options" is browsing, even though "more" can also mean "one more of this".
export const wantsCartChange = (message: string): boolean =>
  CART_INTENT.test(message) && (!BROWSE_MORE.test(message) || EXPLICIT_ADD.test(message));

const CATALOGUE_NEED =
  /\b(trip|travel|travell?ing|vacation|holiday|tour|trek|packing|pack for|puppy|puppies|kitten|new (dog|cat|pet)|baby|newborn|hostel|college|moving|new (home|house|flat)|wedding|party|picnic|camping|essentials|starter|kit|gifts?|(going|heading|flying|visiting|off) to|\d+[- ]days?)\b|यात्रा|ट्रिप|घूमने|पैकिंग|पिल्ला|बच्चे|शादी|पार्टी|ज़रूरी चीज़ें/i;

// Trips, pets, events and "essentials" need a small catalogue with sections, not one product type.
export const wantsCatalogue = (message: string): boolean => CATALOGUE_NEED.test(message);

const PRICE = /(?:rs\.?|₹|inr)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:rupees|रुपये|रुपए)/gi;

const toNumber = (s: string) => Math.round(Number(s.replace(/,/g, "")));

export function pricesIn(text: string): number[] {
  return [...text.matchAll(PRICE)].map((m) => toNumber(m[1] ?? m[2])).filter(Number.isFinite);
}

export function numbersIn(text: string): number[] {
  return (text.match(/\d[\d,]*/g) ?? []).map(toNumber).filter(Number.isFinite);
}

// Amounts the reply may mention: product prices, small multiples, sums of two products, and any extra numbers (budgets, totals).
// Compared in whole rupees, because prices like Rs 224.1 are often spoken as "Rs 224".
export function allowedAmounts(products: Product[], extra: number[]): Set<number> {
  const allowed = new Set(extra.map(Math.round));
  for (const [i, p] of products.entries()) {
    for (let q = 1; q <= 5; q++) allowed.add(Math.round(p.price_inr * q));
    for (const other of products.slice(i + 1)) allowed.add(Math.round(p.price_inr + other.price_inr));
  }
  return allowed;
}

export function wrongPrices(text: string, allowed: Set<number>): number[] {
  return [...new Set(pricesIn(text))].filter((n) => !allowed.has(n));
}

// Keeps only the first question, so the shopper is asked one thing at a time.
export function firstQuestionOnly(text: string): string {
  const first = text.indexOf("?");
  if (first < 0 || text.indexOf("?", first + 1) < 0) return text;
  return text.slice(0, first + 1);
}

const nameWords = (p: Product) =>
  p.name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !/^\d+$/.test(w));

// Products the reply talks about: its exact price is spoken along with a word from its name.
export function mentionedProducts(reply: string, pool: Product[]): Product[] {
  const text = reply.toLowerCase();
  const prices = new Set(pricesIn(reply));
  return pool.filter((p) => prices.has(Math.round(p.price_inr)) && nameWords(p).some((w) => text.includes(w)));
}
