import { products, resolveCategory, type Product } from "./catalog.ts";

export interface SearchParams {
  query?: string;
  category?: string;
  min_price?: number;
  max_price?: number;
  gender?: "men" | "women" | "unisex" | "any";
  sort?: "relevance" | "price_asc" | "price_desc";
  limit?: number;
}

export interface SearchResult {
  products: Product[];
  totalMatches: number;
  appliedCategory?: string;
}

const STOPWORDS = new Set([
  "a", "an", "the", "for", "of", "to", "in", "on", "and", "or", "with", "my", "me", "i", "we", "our",
  "want", "need", "looking", "show", "find", "get", "buy", "some", "any", "please", "under", "below",
  "above", "over", "rs", "inr", "rupees", "rupee", "price", "cheap", "best", "good", "nice", "item",
  "items", "product", "products", "something", "that", "this", "is", "are", "be", "it", "from",
]);

const SYNONYMS: Record<string, string[]> = {
  tee: ["tshirt"],
  tees: ["tshirt"],
  phone: ["mobile", "smartphone"],
  mobile: ["phone", "smartphone"],
  specs: ["eyewear", "glasses"],
  spectacles: ["eyewear", "glasses"],
  sunglass: ["sunglasses", "eyewear"],
  chappal: ["slippers", "sandals", "flip", "flops"],
  slipper: ["slippers", "flip", "flops"],
  sneaker: ["sneakers", "shoes"],
  trainers: ["shoes", "sneakers"],
  pant: ["trousers", "pants"],
  trouser: ["trousers", "pants"],
  jogger: ["joggers", "track", "pants"],
  sweater: ["pullover", "knit"],
  hoodie: ["sweatshirt", "hooded"],
  jacket: ["jackets", "coat"],
  bra: ["lingerie", "innerwear"],
  undies: ["innerwear", "briefs"],
  nightwear: ["sleepwear", "pyjama"],
  pajama: ["pyjama", "sleepwear"],
  pyjamas: ["pyjama", "sleepwear"],
  laptop: ["notebook", "computer"],
  earphones: ["earbuds", "headphones"],
  earbuds: ["earphones", "headphones"],
  headphone: ["headphones", "earphones"],
  charger: ["charging", "adapter"],
  fridge: ["refrigerator"],
  ac: ["air", "conditioner"],
  atta: ["flour", "wheat"],
  dal: ["lentils", "pulses"],
  chawal: ["rice"],
  biscuit: ["biscuits", "cookies"],
  chocolate: ["chocolates", "cocoa"],
  shampoo: ["hair", "wash"],
  moisturiser: ["moisturizer", "cream", "lotion"],
  moisturizer: ["moisturiser", "cream", "lotion"],
  lipstick: ["lip", "makeup"],
  diaper: ["diapers", "nappy"],
  diapers: ["diaper", "nappy"],
  dog: ["pet", "puppy"],
  cat: ["pet", "kitten"],
  suitcase: ["luggage", "trolley"],
  backpack: ["bag", "rucksack"],
  yoga: ["mat", "fitness"],
  gym: ["fitness", "workout", "training"],
  kurti: ["kurta", "ethnic"],
  kurta: ["kurti", "ethnic"],
  saree: ["sari", "ethnic"],
  winter: ["warm", "woollen", "thermal"],
  summer: ["cotton", "breathable", "light"],
};

const FIELD_WEIGHTS = { name: 3, type: 4, keywords: 3, category: 2, store: 1.5, description: 1 } as const;
type Field = keyof typeof FIELD_WEIGHTS;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bt[\s-]?shirts?\b/g, "tshirt")
    .replace(/[^a-z0-9\s]+/g, " ");
}

function stem(token: string): string {
  if (token.length > 4 && token.endsWith("ies")) return token.slice(0, -3) + "y";
  if (token.length > 4 && token.endsWith("es") && /(ches|shes|sses|xes)$/.test(token)) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string): string[] {
  return normalize(text)
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

interface IndexedProduct {
  product: Product;
  fields: Record<Field, Set<string>>;
  phrases: string;
  gender: "men" | "women" | "unisex";
}

function detectGender(p: Product): "men" | "women" | "unisex" {
  const cat = p.category.toLowerCase();
  if (cat.startsWith("men ")) return "men";
  if (cat.startsWith("women ")) return "women";
  const words = new Set(normalize(`${p.name} ${p.type}`).split(/\s+/));
  const men = words.has("men") || words.has("mens") || words.has("man") || words.has("boys");
  const women = words.has("women") || words.has("womens") || words.has("woman") || words.has("ladies") || words.has("girls");
  if (men && !women) return "men";
  if (women && !men) return "women";
  return "unisex";
}

const index: IndexedProduct[] = products.map((p) => ({
  product: p,
  fields: {
    name: new Set(tokenize(p.name)),
    type: new Set(tokenize(p.type)),
    keywords: new Set(tokenize(p.keywords.join(" "))),
    category: new Set(tokenize(p.category)),
    store: new Set(tokenize(p.store)),
    description: new Set(tokenize(p.description)),
  },
  phrases: normalize(`${p.name} | ${p.type} | ${p.keywords.join(" | ")}`).replace(/\s+/g, " "),
  gender: detectGender(p),
}));

// Keyword weights: a word found in few products ("steel", "kurti") says more about what the shopper wants than a word
// found in many ("men", "set", "water"). Rare words get more weight, so the specific part of a query decides the ranking.
const TOKEN_FIELDS: Field[] = ["name", "type", "keywords", "category", "store"];
const docFreq = new Map<string, number>();
for (const it of index) {
  const seen = new Set<string>();
  for (const field of TOKEN_FIELDS) for (const t of it.fields[field]) seen.add(t);
  for (const t of seen) docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
}

// Rarity from 0.3 (in nearly every product) up to about 6.7 (in one product). Words not in the catalog count as rare.
const rarity = (token: string) => Math.max(0.3, Math.log((index.length + 1) / ((docFreq.get(token) ?? 0) + 1)));

// Who it's for is common in the catalog but never a detail: "running shoes men" must not return women's shoes.
const WHO_WORDS = new Set(["men", "man", "women", "woman", "lady", "ladie", "girl", "boy", "kid"]);
const WHO_RARITY = 2.5;

// A synonym is another way to say the word, so a word known only through its synonym borrows the synonym's rarity.
function tokenRarity(token: string): number {
  if (WHO_WORDS.has(token)) return Math.max(rarity(token), WHO_RARITY);
  if (docFreq.has(token) || !SYNONYMS[token]) return rarity(token);
  return Math.max(...SYNONYMS[token].map((s) => rarity(stem(s))));
}

// Weights for one query, scaled to average 1 so a one-word query and the phrase bonus behave as before.
export function keywordWeights(tokens: string[]): number[] {
  const raw = tokens.map(tokenRarity);
  const mean = raw.reduce((a, b) => a + b, 0) / (raw.length || 1);
  return raw.map((r) => r / mean);
}

function tokenScore(item: IndexedProduct, token: string): number {
  let best = 0;
  for (const field of Object.keys(FIELD_WEIGHTS) as Field[]) {
    const set = item.fields[field];
    const w = FIELD_WEIGHTS[field];
    if (set.has(token)) {
      best = Math.max(best, w);
    } else if (token.length >= 4 && w * 0.5 > best) {
      for (const t of set) {
        if (t.length >= 4 && (t.startsWith(token) || token.startsWith(t))) {
          best = w * 0.5;
          break;
        }
      }
    }
  }
  return best;
}

function scoreItem(item: IndexedProduct, tokens: string[], weights: number[], phrase: string): number {
  if (tokens.length === 0) return 0;
  let total = 0;
  let matched = 0;
  tokens.forEach((token, i) => {
    let s = tokenScore(item, token);
    if (s === 0 && SYNONYMS[token]) {
      for (const syn of SYNONYMS[token]) s = Math.max(s, tokenScore(item, stem(syn)) * 0.7);
    }
    if (s > 0) matched += weights[i];
    total += s * weights[i];
  });
  if (matched === 0) return 0;
  // Coverage is weighted too: missing the rare word hurts more than missing a common one.
  const coverage = matched / tokens.length;
  let score = total * (0.4 + 0.6 * coverage * coverage);
  if (phrase.length > 3 && item.phrases.includes(phrase)) score += 4;
  return score;
}

const clampLimit = (n: number | undefined) => Math.min(Math.max(Math.trunc(Number(n) || 6), 1), 10);

// A category's best match must reach this share of the best match anywhere, or the category is treated as a wrong guess.
const CATEGORY_TRUST = 0.6;
// Matches below this share of the best one are dropped, so a price sort can't put loose matches first.
const KEEP_SHARE = 0.5;

export function searchProducts(params: SearchParams): SearchResult {
  const tokens = [...new Set(tokenize(params.query ?? ""))];
  const weights = keywordWeights(tokens);
  const phrase = normalize(params.query ?? "").replace(/\s+/g, " ").trim();
  let category = resolveCategory(params.category);
  const min = Number.isFinite(params.min_price) ? Number(params.min_price) : 0;
  const max = Number.isFinite(params.max_price) && Number(params.max_price) > 0 ? Number(params.max_price) : Infinity;
  // The shopper's words can say who it's for ("running shoes men") even when the model left the gender filter out.
  const said = tokens.includes("women") || tokens.includes("woman") ? "women" : tokens.includes("men") || tokens.includes("man") ? "men" : undefined;
  const gender = params.gender === "men" || params.gender === "women" ? params.gender : said;
  const limit = clampLimit(params.limit);

  const everywhere = index
    .filter((it) => {
      const p = it.product;
      if (p.price_inr < min || p.price_inr > max) return false;
      if (gender && it.gender !== "unisex" && it.gender !== gender) return false;
      return true;
    })
    .map((it) => ({ it, score: tokens.length ? scoreItem(it, tokens, weights, phrase) : 1 }))
    .filter((x) => x.score > 0);

  let scored = category ? everywhere.filter((x) => x.it.product.category === category) : everywhere;

  // The model sometimes guesses the wrong category (e.g. "Travel Essentials" for a steel water bottle).
  // If the words match much better elsewhere, search everywhere instead.
  const best = (list: typeof everywhere) => list.reduce((m, x) => Math.max(m, x.score), 0);
  if (category && tokens.length && best(scored) < best(everywhere) * CATEGORY_TRUST) {
    scored = everywhere;
    category = undefined;
  }

  if (tokens.length) {
    const floor = best(scored) * KEEP_SHARE;
    scored = scored.filter((x) => x.score >= floor);
  }

  // If a category filter was given but the words matched nothing anywhere, fall back to the whole category.
  if (scored.length === 0 && category && tokens.length) {
    scored = index
      .filter((it) => it.product.category === category && it.product.price_inr >= min && it.product.price_inr <= max)
      .filter((it) => !gender || it.gender === "unisex" || it.gender === gender)
      .map((it) => ({ it, score: 1 }));
  }

  const sort = params.sort ?? "relevance";
  scored.sort((a, b) => {
    if (sort === "price_asc") return a.it.product.price_inr - b.it.product.price_inr || b.score - a.score;
    if (sort === "price_desc") return b.it.product.price_inr - a.it.product.price_inr || b.score - a.score;
    return b.score - a.score || a.it.product.price_inr - b.it.product.price_inr;
  });

  return {
    products: scored.slice(0, limit).map((x) => x.it.product),
    totalMatches: scored.length,
    appliedCategory: category,
  };
}

