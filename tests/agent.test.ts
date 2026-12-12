import { test } from "node:test";
import assert from "node:assert/strict";
import { fillSections, limitReply, parseReply, pickCards } from "../lib/agent.ts";
import { getProduct, products } from "../lib/catalog.ts";

test("limitReply removes repeated sentences and caps length", () => {
  const loop = "मैं नेमोट्रॉन हूँ। मुझे चीज़ें चाहिए। ".repeat(50);
  assert.equal(limitReply(loop), "मैं नेमोट्रॉन हूँ। मुझे चीज़ें चाहिए।");
  assert.equal(limitReply("One. Two. Three. Four. Five."), "One. Two. Three. Four.");
  assert.ok(limitReply("word ".repeat(300)).length <= 603);
});

test("limitReply keeps decimal prices whole", () => {
  assert.equal(limitReply("The Lifelong bottle is Rs 224.1 and the Borosil is Rs 365.2. Which one?"), "The Lifelong bottle is Rs 224.1 and the Borosil is Rs 365.2. Which one?");
});

test("splits reply and meta", () => {
  const { text, meta } = parseReply('What is your budget?\n<meta>{"show":[],"remember":{"recipient":"mom"}}</meta>');
  assert.equal(text, "What is your budget?");
  assert.deepEqual(meta, { show: [], sections: [], remember: { recipient: "mom" } });
});

test("reads catalogue sections and drops empty ones", () => {
  const { meta } = parseReply('Here you go. <meta>{"show":[],"sections":[{"title":"Beachwear","ids":[1,"2"]},{"title":"","ids":[3]},{"title":"Footwear","ids":[]}],"remember":{}}</meta>');
  assert.deepEqual(meta.sections, [{ title: "Beachwear", ids: [1, 2] }]);
});

test("pickCards keeps listed and named products, only ones seen this turn", () => {
  const a = getProduct(461)!;
  const b = getProduct(462)!;
  const c = getProduct(463)!;
  const text = `The ${c.name.split(" ")[0]} bottle is Rs ${c.price_inr}.`;
  const { products, sections } = pickCards(text, { show: [a.id, 99999, b.id], sections: [], remember: {} }, [a, b, c]);
  assert.deepEqual(products.map((p) => p.id), [a.id, b.id, c.id]);
  assert.deepEqual(sections, []);
});

test("fillSections tops up thin sections and builds them from searches when missing", () => {
  const log = [
    { query: "dog food", ids: [1, 2, 3] },
    { query: "dog toys", ids: [4, 5, 6] },
    { query: "Dog food", ids: [7] },
  ];
  const sections = [
    { title: "Food", ids: [2] },
    { title: "Toys", ids: [4] },
  ];
  assert.deepEqual(fillSections(sections, log), [
    { title: "Food", ids: [2, 1, 3] },
    { title: "Toys", ids: [4, 5, 6] },
  ]);
  assert.deepEqual(fillSections([{ title: "Food", ids: [1, 4] }], log), [
    { title: "Dog food", ids: [1, 2, 3] },
    { title: "Dog toys", ids: [4, 5, 6] },
  ]);
});

test("pickCards caps sections and never repeats a product", () => {
  const known = products.slice(0, 20);
  const meta = {
    show: [],
    sections: [
      { title: "One", ids: known.slice(0, 5).map((p) => p.id) },
      { title: "Two", ids: [known[0].id, known[5].id] },
    ],
    remember: {},
  };
  const out = pickCards("", meta, known);
  assert.deepEqual(out.sections.map((s) => s.ids.length), [3, 1]);
  assert.equal(new Set(out.products.map((p) => p.id)).size, out.products.length);
});

test("handles missing closing tag and bad ids", () => {
  const { text, meta } = parseReply('Try these. <meta>{"show":[12,"x",3.5,"7"],"remember":{}}');
  assert.equal(text, "Try these.");
  assert.deepEqual(meta.show, [12, 7]);
});

test("malformed meta is ignored", () => {
  const { text, meta } = parseReply("Hello! <meta>{oops</meta>");
  assert.equal(text, "Hello!");
  assert.deepEqual(meta, { show: [], sections: [], remember: {} });
});

test("strips think tags and markdown", () => {
  const { text } = parseReply("<think>hmm</think>Options:\n1. **Pigeon Set** - Rs 1,244\n- Kai Knives");
  assert.equal(text, "Options: Pigeon Set - Rs 1,244 Kai Knives");
});

test("removes spoken product ids", () => {
  assert.equal(parseReply("Pigeon Set - Rs 1,318 (id 454) is great.").text, "Pigeon Set - Rs 1,318 is great.");
});

test("empty input gives empty text", () => {
  assert.equal(parseReply(null).text, "");
});
