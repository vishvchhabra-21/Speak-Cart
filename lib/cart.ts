import { getProduct } from "./catalog.ts";

export const MAX_QTY = 20;
export const MAX_LINES = 50;

export interface CartLine {
  id: number;
  quantity: number;
}

export interface CartItem extends CartLine {
  name: string;
  price_inr: number;
  store: string;
  category: string;
  line_total: number;
}

export interface CartView {
  items: CartItem[];
  count: number;
  total: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

// Drops unknown ids, merges duplicates and clamps quantities.
export function cleanCart(input: unknown): CartLine[] {
  if (!Array.isArray(input)) return [];
  const lines = new Map<number, number>();
  for (const raw of input.slice(0, MAX_LINES * 2)) {
    const id = Number(raw?.id);
    const qty = Math.trunc(Number(raw?.quantity));
    if (!getProduct(id) || !(qty > 0)) continue;
    lines.set(id, Math.min((lines.get(id) ?? 0) + qty, MAX_QTY));
  }
  return [...lines].slice(0, MAX_LINES).map(([id, quantity]) => ({ id, quantity }));
}

export function addItem(cart: CartLine[], id: number, quantity = 1): CartLine[] {
  const qty = Math.max(1, Math.trunc(quantity) || 1);
  const existing = cart.find((l) => l.id === id);
  if (existing) {
    return cart.map((l) => (l.id === id ? { id, quantity: Math.min(l.quantity + qty, MAX_QTY) } : l));
  }
  if (cart.length >= MAX_LINES) throw new Error(`Cart is full (max ${MAX_LINES} different items).`);
  return [...cart, { id, quantity: Math.min(qty, MAX_QTY) }];
}

export function setQuantity(cart: CartLine[], id: number, quantity: number): CartLine[] {
  const qty = Math.trunc(quantity);
  if (!(qty > 0)) return cart.filter((l) => l.id !== id);
  if (!cart.some((l) => l.id === id)) return addItem(cart, id, qty);
  return cart.map((l) => (l.id === id ? { id, quantity: Math.min(qty, MAX_QTY) } : l));
}

export function viewCart(cart: CartLine[]): CartView {
  const items: CartItem[] = [];
  for (const line of cart) {
    const p = getProduct(line.id);
    if (!p) continue;
    items.push({
      id: p.id,
      quantity: line.quantity,
      name: p.name,
      price_inr: p.price_inr,
      store: p.store,
      category: p.category,
      line_total: round(p.price_inr * line.quantity),
    });
  }
  return {
    items,
    count: items.reduce((n, i) => n + i.quantity, 0),
    total: round(items.reduce((n, i) => n + i.line_total, 0)),
  };
}
