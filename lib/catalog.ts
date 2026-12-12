import catalogData from "../data/catalog.json" with { type: "json" };

export interface Product {
  id: number;
  category: string;
  type: string;
  name: string;
  price_inr: number;
  store: string;
  description: string;
  keywords: string[];
}

export interface CategoryInfo {
  name: string;
  count: number;
  minPrice: number;
  maxPrice: number;
}

export const products: readonly Product[] = catalogData as Product[];

const byId = new Map<number, Product>(products.map((p) => [p.id, p]));

export function getProduct(id: number): Product | undefined {
  return byId.get(id);
}

export const categories: readonly CategoryInfo[] = (() => {
  const map = new Map<string, CategoryInfo>();
  for (const p of products) {
    const c = map.get(p.category);
    if (c) {
      c.count++;
      c.minPrice = Math.min(c.minPrice, p.price_inr);
      c.maxPrice = Math.max(c.maxPrice, p.price_inr);
    } else {
      map.set(p.category, { name: p.category, count: 1, minPrice: p.price_inr, maxPrice: p.price_inr });
    }
  }
  return [...map.values()];
})();

export function resolveCategory(input: string | undefined): string | undefined {
  if (!input) return undefined;
  const q = input.trim().toLowerCase();
  if (!q) return undefined;
  return (
    categories.find((c) => c.name.toLowerCase() === q)?.name ??
    categories.find((c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()))?.name
  );
}
