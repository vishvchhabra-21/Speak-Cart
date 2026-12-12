import { test } from "node:test";
import assert from "node:assert/strict";
import { addItem, cleanCart, MAX_QTY, setQuantity, viewCart } from "../lib/cart.ts";
import { products } from "../lib/catalog.ts";

const [a, b] = products;

test("cleanCart drops unknown ids, bad quantities and merges duplicates", () => {
  const cart = cleanCart([
    { id: a.id, quantity: 2 },
    { id: a.id, quantity: 3 },
    { id: 999999, quantity: 1 },
    { id: b.id, quantity: 0 },
    { id: b.id, quantity: "x" },
    null,
  ]);
  assert.deepEqual(cart, [{ id: a.id, quantity: 5 }]);
  assert.deepEqual(cleanCart("nope"), []);
});

test("addItem adds and caps quantity", () => {
  let cart = addItem([], a.id, 2);
  cart = addItem(cart, a.id, 100);
  assert.deepEqual(cart, [{ id: a.id, quantity: MAX_QTY }]);
});

test("setQuantity updates, adds and removes", () => {
  let cart = setQuantity([], a.id, 3);
  assert.deepEqual(cart, [{ id: a.id, quantity: 3 }]);
  cart = setQuantity(cart, a.id, 1);
  assert.deepEqual(cart, [{ id: a.id, quantity: 1 }]);
  cart = setQuantity(cart, a.id, 0);
  assert.deepEqual(cart, []);
});

test("viewCart totals use catalog prices", () => {
  const view = viewCart([{ id: a.id, quantity: 2 }, { id: b.id, quantity: 1 }]);
  assert.equal(view.count, 3);
  assert.equal(view.total, Math.round((a.price_inr * 2 + b.price_inr) * 100) / 100);
  assert.equal(view.items[0].name, a.name);
});
