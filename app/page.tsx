import { categories, products } from "@/lib/catalog.ts";
import type { Item } from "./ui/types.ts";
import { Shop } from "./ui/shop.tsx";

// Only the fields the store grid needs reach the browser (no descriptions or keywords).
const items: Item[] = products.map(({ id, name, type, price_inr, store, category }) => ({ id, name, type, price_inr, store, category }));

export default function Page() {
  return <Shop items={items} categories={categories.map((c) => ({ name: c.name, count: c.count }))} />;
}
