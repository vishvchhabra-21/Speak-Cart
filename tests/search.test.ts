import { test } from "node:test";
import assert from "node:assert/strict";
import { keywordWeights, searchProducts, tokenize } from "../lib/search.ts";
import { products, resolveCategory } from "../lib/catalog.ts";

test("catalog loads without images", () => {
  assert.equal(products.length, 793);
  assert.ok(products.every((p) => !("image" in p)));
});

test("tokenize normalises t-shirts and drops stopwords", () => {
  assert.deepEqual(tokenize("I want a T-Shirt for the gym"), ["tshirt", "gym"]);
  assert.deepEqual(tokenize("Shoes"), ["shoe"]);
});

test("finds gym t-shirts under a budget", () => {
  const r = searchProducts({ query: "gym t-shirt", max_price: 500 });
  assert.ok(r.products.length > 0);
  assert.ok(r.products.every((p) => p.price_inr <= 500));
  assert.match(r.products[0].name.toLowerCase(), /t-shirt|tee/);
});

test("respects category, gender and price range", () => {
  const r = searchProducts({ query: "jacket", category: "Women - Winter Wear", gender: "women", min_price: 500, max_price: 5000 });
  assert.ok(r.products.length > 0);
  for (const p of r.products) {
    assert.equal(p.category, "Women - Winter Wear");
    assert.ok(p.price_inr >= 500 && p.price_inr <= 5000);
  }
});

test("gender filter excludes the other gender's clothing", () => {
  const r = searchProducts({ query: "t-shirt", gender: "women", limit: 10 });
  assert.ok(r.products.every((p) => !p.category.startsWith("Men ")));
});

test("synonyms help: chappal finds footwear", () => {
  const r = searchProducts({ query: "chappal" });
  assert.ok(r.products.some((p) => p.category === "Footwear"));
});

test("sorting by price works", () => {
  const r = searchProducts({ query: "shampoo", sort: "price_asc", limit: 10 });
  const prices = r.products.map((p) => p.price_inr);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test("limit is clamped to 1..10", () => {
  assert.equal(searchProducts({ query: "shirt", limit: 999 }).products.length, 10);
  assert.equal(searchProducts({ query: "shirt", limit: -5 }).products.length, 1);
});

test("nonsense returns nothing, bad input does not throw", () => {
  assert.equal(searchProducts({ query: "zzqxv" }).products.length, 0);
  assert.doesNotThrow(() => searchProducts({ query: undefined, max_price: NaN, category: "nope" }));
});

test("category only search returns that category", () => {
  const r = searchProducts({ category: "Pet Supplies" });
  assert.ok(r.products.length > 0);
  assert.ok(r.products.every((p) => p.category === "Pet Supplies"));
});

test("a wrong category guess is ignored when the words match much better elsewhere", () => {
  const r = searchProducts({ query: "steel water bottle", category: "Travel Essentials", max_price: 600 });
  assert.equal(r.appliedCategory, undefined);
  assert.match(r.products[0].type, /steel water bottle/);
});

test("cheapest-first doesn't put loose matches ahead of real ones", () => {
  const r = searchProducts({ query: "steel water bottle", category: "Travel Essentials", max_price: 600, sort: "price_asc", limit: 5 });
  assert.ok(r.products.length > 0);
  assert.ok(r.products.every((p) => /steel water bottle/.test(p.type)));
});

test("a fitting category is still applied", () => {
  const r = searchProducts({ query: "steel water bottle", category: "Kitchen and Dining" });
  assert.equal(r.appliedCategory, "Kitchen and Dining");
  assert.ok(r.products.every((p) => p.category === "Kitchen and Dining"));
});

test("resolveCategory matches loosely", () => {
  assert.equal(resolveCategory("footwear"), "Footwear");
  assert.equal(resolveCategory("baby"), "Baby Care");
  assert.equal(resolveCategory(""), undefined);
});

test("rare keywords weigh more than common ones, and weights average 1", () => {
  const [kurti, set] = keywordWeights(["kurti", "set"]);
  assert.ok(kurti > set);
  const w = keywordWeights(["steel", "water", "bottle"]);
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) / w.length - 1) < 1e-9);
  assert.deepEqual(keywordWeights(["shoe"]), [1]);
  assert.deepEqual(keywordWeights([]), []);
});

test("the rare word decides the ranking: a hair oil is not a top moisturiser", () => {
  const r = searchProducts({ query: "moisturizer for dry skin", limit: 5 });
  assert.ok(r.products.length > 0);
  assert.ok(r.products.every((p) => !/hair oil/i.test(p.name)));
});

test("who it's for in the words filters the other gender even without the gender filter", () => {
  const r = searchProducts({ query: "running shoes men", limit: 10 });
  assert.ok(r.products.length > 0);
  assert.ok(r.products.every((p) => !/\bwomen/i.test(p.name)));
});


