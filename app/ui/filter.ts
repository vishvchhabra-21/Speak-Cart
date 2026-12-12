import { groupOf } from "./groups.ts";
import type { Item } from "./types.ts";

export type Sort = "relevance" | "low" | "high";

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));

// Every query word must start a word in the name, type, category or store. Name hits rank higher.
export function filterItems(items: Item[], query: string, categories: string[] | null, sort: Sort): Item[] {
  const q = words(query);
  const found: { item: Item; score: number }[] = [];

  for (const item of items) {
    if (categories && !categories.includes(item.category)) continue;
    let score = 0;
    if (q.length) {
      const name = words(item.name);
      const rest = words(`${item.type} ${item.category} ${item.store}`);
      const hits = q.map((w): number => (name.some((n) => n.startsWith(w)) ? 2 : rest.some((n) => n.startsWith(w)) ? 1 : 0));
      if (hits.includes(0)) continue;
      score = hits.reduce((a, b) => a + b, 0);
    }
    found.push({ item, score });
  }

  if (sort === "low") found.sort((a, b) => a.item.price_inr - b.item.price_inr);
  else if (sort === "high") found.sort((a, b) => b.item.price_inr - a.item.price_inr);
  else if (q.length) found.sort((a, b) => b.score - a.score);
  else return mix(found.map((f) => f.item));
  return found.map((f) => f.item);
}

// Takes one product from each group (clothes, tech, beauty...) in turn, so a browse list isn't one category after another.
function mix(items: Item[]): Item[] {
  const byGroup = new Map<string, Item[]>();
  for (const item of items) {
    const group = groupOf(item.category);
    const list = byGroup.get(group);
    if (list) list.push(item);
    else byGroup.set(group, [item]);
  }
  const lists = [...byGroup.values()];
  const out: Item[] = [];
  for (let i = 0; out.length < items.length; i++) {
    for (const list of lists) if (i < list.length) out.push(list[i]);
  }
  return out;
}
