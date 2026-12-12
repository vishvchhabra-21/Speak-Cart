import { shortName } from "./format.ts";
import type { Line } from "./types.ts";

// Same limits as lib/cart.ts, which the server enforces again.
export const MAX_QTY = 20;
export const MAX_LINES = 50;

type Basic = Omit<Line, "quantity">;

export const toLine = (p: Basic, quantity: number): Line => ({
  id: p.id,
  quantity,
  name: p.name,
  price_inr: p.price_inr,
  store: p.store,
  category: p.category,
});

export function addLine(cart: Line[], p: Basic): { cart: Line[]; error?: string } {
  const existing = cart.find((l) => l.id === p.id);
  if (existing) {
    if (existing.quantity >= MAX_QTY) return { cart, error: `You can add up to ${MAX_QTY} of one item.` };
    return { cart: cart.map((l) => (l.id === p.id ? { ...l, quantity: l.quantity + 1 } : l)) };
  }
  if (cart.length >= MAX_LINES) return { cart, error: `Your cart can hold up to ${MAX_LINES} different items.` };
  return { cart: [...cart, toLine(p, 1)] };
}

export function setQty(cart: Line[], id: number, quantity: number): Line[] {
  if (quantity <= 0) return cart.filter((l) => l.id !== id);
  return cart.map((l) => (l.id === id ? { ...l, quantity: Math.min(quantity, MAX_QTY) } : l));
}

export const cartCount = (cart: Line[]) => cart.reduce((n, l) => n + l.quantity, 0);

export const cartTotal = (cart: Line[]) => Math.round(cart.reduce((n, l) => n + l.price_inr * l.quantity, 0) * 100) / 100;

export const sameCart = (a: Line[], b: Line[]) =>
  a.length === b.length && a.every((l, i) => l.id === b[i].id && l.quantity === b[i].quantity);

// Short summary of how the cart changed, for the toast.
export function describeChange(before: Line[], after: Line[]): string {
  if (!after.length) return "Cart cleared";
  const parts: string[] = [];
  for (const line of after) {
    const old = before.find((l) => l.id === line.id);
    if (!old) parts.push(`Added ${line.quantity > 1 ? `${line.quantity} x ` : ""}${shortName(line.name, 4)}`);
    else if (old.quantity !== line.quantity) parts.push(`${shortName(line.name, 4)}: ${old.quantity} to ${line.quantity}`);
  }
  for (const line of before) {
    if (!after.some((l) => l.id === line.id)) parts.push(`Removed ${shortName(line.name, 4)}`);
  }
  return parts.length > 2 ? `${parts.length} cart changes` : parts.join(", ") || "Cart updated";
}
