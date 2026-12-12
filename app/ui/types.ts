import type { Product } from "@/lib/catalog.ts";
import type { CartItem } from "@/lib/cart.ts";
import type { ChatMessage, Requirements } from "@/lib/memory.ts";
import type { Lang } from "@/lib/prompt.ts";
import type { Section } from "@/lib/agent.ts";

export type { Product, CartItem, ChatMessage, Requirements, Lang, Section };

// The slim product shape sent to the browser for browsing; AI replies send full products.
export type Item = Pick<Product, "id" | "name" | "type" | "price_inr" | "store" | "category">;

export interface Line {
  id: number;
  quantity: number;
  name: string;
  price_inr: number;
  store: string;
  category: string;
}

export interface ChatReply {
  reply: string;
  products: Product[];
  sections?: Section[];
  cart: { items: CartItem[]; count: number; total: number };
  requirements: Requirements;
}

export interface CategoryTile {
  name: string;
  count: number;
}