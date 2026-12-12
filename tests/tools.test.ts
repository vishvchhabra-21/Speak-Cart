import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SEARCHES, runTool, type TurnState } from "../lib/tools.ts";
import { products } from "../lib/catalog.ts";

const fresh = (): TurnState => ({ cart: [], found: new Map(), searches: 0, canEditCart: true });

test("search stops after the per-reply limit", () => {
  const state = fresh();
  for (let i = 0; i < MAX_SEARCHES; i++) assert.ok((runTool("search_products", '{"query":"soap"}', state) as any).products);
  assert.match((runTool("search_products", '{"query":"soap"}', state) as any).error, /limit/);
});
const id = products[0].id;

test("search_sections searches every section in one call and logs them", () => {
  const state = { ...fresh(), log: [] as { query: string; ids: number[] }[] };
  const r: any = runTool(
    "search_sections",
    JSON.stringify({ sections: [{ title: "Food", query: "dog food" }, { title: "Toys", query: "pet toys" }] }),
    state,
  );
  assert.equal(r.sections.length, 2);
  assert.ok(r.sections.every((s: any) => s.products.length > 0 && s.products.length <= 3));
  assert.deepEqual(state.log.map((l) => l.query), ["Food", "Toys"]);
  assert.equal(state.searches, 2);
});

test("skip_shown returns new products only", () => {
  const first: any = runTool("search_products", JSON.stringify({ query: "earbuds", limit: 3 }), fresh());
  const shown = first.products.map((p: any) => p.id);
  const more: any = runTool("search_products", JSON.stringify({ query: "earbuds", limit: 3, skip_shown: true }), { ...fresh(), shown });
  assert.ok(more.products.length > 0);
  assert.ok(more.products.every((p: any) => !shown.includes(p.id)));
});

test("search returns brief products without images", () => {
  const state = fresh();
  const r: any = runTool("search_products", JSON.stringify({ query: "earbuds", limit: 3 }), state);
  assert.ok(r.products.length > 0 && r.products.length <= 3);
  assert.ok(r.products.every((p: any) => p.price_inr > 0 && !("image" in p)));
  assert.equal(state.found.size, r.products.length);
});

test("cart tools update state and totals", () => {
  const state = fresh();
  let r: any = runTool("add_to_cart", JSON.stringify({ id, quantity: 2 }), state);
  assert.equal(r.cart.item_count, 2);
  r = runTool("set_cart_quantity", JSON.stringify({ id, quantity: 0 }), state);
  assert.equal(r.cart.item_count, 0);
  runTool("add_to_cart", JSON.stringify({ id }), state);
  r = runTool("clear_cart", "{}", state);
  assert.equal(r.cart.total_inr, 0);
});

test("cart tools are blocked when the shopper didn't ask", () => {
  const state = { ...fresh(), canEditCart: false };
  assert.match((runTool("add_to_cart", JSON.stringify({ id }), state) as any).error, /hasn't asked/);
  assert.match((runTool("clear_cart", "{}", state) as any).error, /hasn't asked/);
  assert.deepEqual(state.cart, []);
});

test("invented ids and bad JSON return errors, not exceptions", () => {
  const state = fresh();
  assert.match((runTool("add_to_cart", '{"id": 123456}', state) as any).error, /No product/);
  assert.match((runTool("search_products", "{oops", state) as any).error, /JSON/);
  assert.match((runTool("nope", "{}", state) as any).error, /Unknown/);
  assert.deepEqual(state.cart, []);
});
