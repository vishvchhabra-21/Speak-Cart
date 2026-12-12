import type { CategoryTile } from "./types.ts";

export type Group =
  | "clothes"
  | "shoes"
  | "bags"
  | "travel"
  | "accessories"
  | "tech"
  | "appliances"
  | "kitchen"
  | "food"
  | "beauty"
  | "care"
  | "cleaning"
  | "bedding"
  | "office"
  | "fitness"
  | "baby"
  | "pets";

const GROUPS: [RegExp, Group][] = [
  [/footwear/i, "shoes"],
  [/bags|luggage/i, "bags"],
  [/travel/i, "travel"],
  [/watches|eyewear|jewellery/i, "accessories"],
  [/electronics|computer|mobile/i, "tech"],
  [/appliances/i, "appliances"],
  [/kitchen/i, "kitchen"],
  [/groceries|snacks/i, "food"],
  [/makeup|skincare|hair/i, "beauty"],
  [/personal care|health/i, "care"],
  [/cleaning/i, "cleaning"],
  [/bedding/i, "bedding"],
  [/stationery/i, "office"],
  [/fitness/i, "fitness"],
  [/baby/i, "baby"],
  [/pet/i, "pets"],
];

export const groupOf = (category: string): Group => GROUPS.find(([re]) => re.test(category))?.[1] ?? "clothes";

const TABS: { name: string; match: RegExp }[] = [
  { name: "Fashion", match: /^(Men|Women) |Swimwear|Sleepwear|Footwear|Watches/ },
  { name: "Beauty", match: /Makeup|Skincare|Hair|Personal Care/ },
  { name: "Home", match: /Kitchen|Appliances|Cleaning|Bedding/ },
  { name: "Tech", match: /Electronics|Computer/ },
  { name: "Daily", match: /Groceries|Snacks|Health|Baby|Pet/ },
  { name: "More", match: /.*/ },
];

// Each category lands in the first tab that matches, so every category shows exactly once.
export function tabsOf(categories: CategoryTile[]): { name: string; items: CategoryTile[] }[] {
  const tabs = TABS.map((t) => ({ name: t.name, items: [] as CategoryTile[] }));
  for (const c of categories) tabs[TABS.findIndex((t) => t.match.test(c.name))].items.push(c);
  return tabs.filter((t) => t.items.length);
}
