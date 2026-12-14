import { test } from "node:test";
import assert from "node:assert/strict";
import { getProduct, products, type Product } from "../lib/catalog.ts";
import {
  allowedAmounts,
  claimsCartChange,
  firstQuestionOnly,
  mentionedProducts,
  pricesIn,
  wantsCartChange,
  wantsCatalogue,
  wrongPrices,
} from "../lib/guards.ts";

test("claimsCartChange spots claimed cart edits", () => {
  assert.ok(claimsCartChange("I've added the Pigeon set to your cart."));
  assert.ok(claimsCartChange("Removed the t-shirt."));
  assert.ok(claimsCartChange("मैंने इसे कार्ट में जोड़ दिया है।"));
  assert.ok(claimsCartChange("Sure, adding the Decathlon tee to your cart."));
  assert.ok(claimsCartChange("The cookware set is now in your cart."));
  assert.ok(!claimsCartChange("Which two would you like me to add?"));
  assert.ok(!claimsCartChange("Would you like me to add it to your cart?"));
  assert.ok(!claimsCartChange("What is your budget?"));
});

test("wantsCartChange only allows cart edits when asked", () => {
  for (const m of ["The first one sounds good, add it", "yes please", "buy both", "remove the knife set", "इसे कार्ट में डाल दो", "हाँ"]) {
    assert.ok(wantsCartChange(m), m);
  }
  for (const m of ["Around 2000 rupees", "Something useful for the kitchen", "She is 55 and loves cooking", "बजट 3000 रुपये है"]) {
    assert.ok(!wantsCartChange(m), m);
  }
});

test("asking for more options is browsing, not a cart change", () => {
  for (const m of ["Show me more options", "any other options?", "suggest me some more products", "show more"]) {
    assert.ok(!wantsCartChange(m), m);
  }
  for (const m of ["add one more", "add more options to cart", "one more of the first"]) {
    assert.ok(wantsCartChange(m), m);
  }
});

test("wantsCatalogue spots trips, pets, events and gifts", () => {
  for (const m of ["Suggest items for a 5 day Goa trip", "I am going to Manali for 5 days", "something for my puppy", "gift for my dad", "गोवा ट्रिप की पैकिंग में मदद करो"]) {
    assert.ok(wantsCatalogue(m), m);
  }
  for (const m of ["I want a t-shirt", "steel water bottle under 600"]) {
    assert.ok(!wantsCatalogue(m), m);
  }
});

test("pricesIn reads Rs, ₹ and rupees", () => {
  assert.deepEqual(pricesIn("Rs 1,244 or ₹749, under 2000 rupees, Rs. 99"), [1244, 749, 2000, 99]);
  assert.deepEqual(pricesIn("A 3-piece set for 2 people"), []);
});

test("wrongPrices flags prices no product has", () => {
  const a = { price_inr: 249 } as Product;
  const b = { price_inr: 1244 } as Product;
  const allowed = allowedAmounts([a, b], [2000]);
  assert.deepEqual(wrongPrices("Knife set Rs 749 and cookware Rs 1,244, under Rs 2,000.", allowed), [749]);
  assert.deepEqual(wrongPrices("Two for Rs 498, both for Rs 1,493.", allowed), []);
});

test("decimal prices are accepted exact or rounded, and still matched to cards", () => {
  const bottle = { name: "Lifelong Stainless Steel Water Bottle", price_inr: 224.1 } as Product;
  const allowed = allowedAmounts([bottle], []);
  assert.deepEqual(wrongPrices("The Lifelong bottle is Rs 224.1.", allowed), []);
  assert.deepEqual(wrongPrices("The Lifelong bottle is Rs 224.", allowed), []);
  assert.deepEqual(wrongPrices("The Lifelong bottle is Rs 249.", allowed), [249]);
  assert.deepEqual(mentionedProducts("The Lifelong bottle is Rs 224.", [bottle]), [bottle]);
});

test("firstQuestionOnly keeps one question", () => {
  assert.equal(firstQuestionOnly("Nice. What's your budget? And her size?"), "Nice. What's your budget?");
  assert.equal(firstQuestionOnly("Which one do you like?"), "Which one do you like?");
  assert.equal(firstQuestionOnly("Added it."), "Added it.");
});

test("mentionedProducts finds products by brand and price", () => {
  const p = products.find((x) => x.name.startsWith("Pigeon") && /knife/i.test(x.name)) ?? getProduct(1)!;
  const brand = p.name.split(" ")[0];
  const found = mentionedProducts(`The ${brand} knife set at Rs ${p.price_inr.toLocaleString("en-IN")} is handy.`, [p]);
  assert.deepEqual(found, [p]);
  assert.deepEqual(mentionedProducts("What is your budget?", [p]), []);
});

test("mentionedProducts ignores products sharing only generic words", () => {
  const knife = { name: "Stainless Steel Professional Kitchen Knife", price_inr: 749 } as Product;
  const pigeon = { name: "Pigeon 6 Pc Stainless Steel Knife Set", price_inr: 498 } as Product;
  assert.deepEqual(mentionedProducts("Try the Pigeon 6-piece stainless steel knife set for Rs 498.", [knife, pigeon]), [pigeon]);
});
