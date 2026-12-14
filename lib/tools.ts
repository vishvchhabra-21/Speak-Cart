import type OpenAI from "openai";
import { categories, getProduct, type Product } from "./catalog.ts";
import { searchProducts } from "./search.ts";
import { addItem, setQuantity, viewCart, type CartLine } from "./cart.ts";

export const MAX_SEARCHES = 8;

export interface TurnState {
  cart: CartLine[];
  found: Map<number, Product>;
  searches: number;
  canEditCart: boolean;
  shown?: number[];
  log?: { query: string; ids: number[] }[];
}

const NO_CART_REQUEST = {
  error: "The shopper hasn't asked to change the cart. Don't change it. Recommend the product and ask if they want it added.",
};

const categoryNames = categories.map((c) => c.name);

export const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "search_products",
      description:
        "Search the shop catalog. Always search before recommending. Query must be in English (translate Hindi). Returns up to 10 products with real prices.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Short English keywords, e.g. 'cotton kurta' or 'wireless earbuds'." },
          category: { type: "string", enum: categoryNames, description: "Optional category filter." },
          min_price: { type: "number", description: "Optional minimum price in INR." },
          max_price: { type: "number", description: "Optional maximum price in INR." },
          gender: { type: "string", enum: ["men", "women", "any"], description: "Optional, for clothing and accessories." },
          sort: { type: "string", enum: ["relevance", "price_asc", "price_desc"] },
          limit: { type: "integer", minimum: 1, maximum: 10 },
          skip_shown: { type: "boolean", description: "True when the shopper wants more or other options: skips products already on screen." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_sections",
      description:
        "Build a catalogue in ONE call: searches several sections at once (e.g. Casual outfits, Footwear, Travel essentials for a trip). Returns up to 3 products per section.",
      parameters: {
        type: "object",
        properties: {
          sections: {
            type: "array",
            minItems: 2,
            maxItems: 5,
            items: {
              type: "object",
              properties: {
                title: { type: "string", description: "Short section title shown to the shopper, e.g. 'Casual outfits'." },
                query: { type: "string", description: "Short English keywords for this section." },
                category: { type: "string", enum: categoryNames },
                max_price: { type: "number" },
                gender: { type: "string", enum: ["men", "women", "any"] },
              },
              required: ["title", "query"],
            },
          },
        },
        required: ["sections"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_product",
      description: "Get full details of one product by id.",
      parameters: {
        type: "object",
        properties: { id: { type: "integer" } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_to_cart",
      description: "Add a product to the cart (adds to existing quantity).",
      parameters: {
        type: "object",
        properties: { id: { type: "integer" }, quantity: { type: "integer", minimum: 1, maximum: 20 } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_cart_quantity",
      description: "Set the exact quantity of a cart item. Quantity 0 removes it.",
      parameters: {
        type: "object",
        properties: { id: { type: "integer" }, quantity: { type: "integer", minimum: 0, maximum: 20 } },
        required: ["id", "quantity"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "clear_cart",
      description: "Remove everything from the cart. Only when the shopper asks.",
      parameters: { type: "object", properties: {} },
    },
  },
];

const brief = (p: Product) => ({
  id: p.id,
  name: p.name,
  price_inr: p.price_inr,
  type: p.type,
  about: p.description.length > 120 ? `${p.description.slice(0, 117)}...` : p.description,
});

const CART_TOOLS = new Set(["add_to_cart", "set_cart_quantity", "clear_cart"]);

function cartResult(cart: CartLine[]) {
  const view = viewCart(cart);
  return {
    items: view.items.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, line_total: i.line_total })),
    item_count: view.count,
    total_inr: view.total,
  };
}

function requireProduct(id: unknown): Product {
  const product = getProduct(Number(id));
  if (!product) throw new Error(`No product with id ${id}. Search first and use an id from the results.`);
  return product;
}

export function runTool(name: string, rawArgs: string, state: TurnState): unknown {
  let args: Record<string, any>;
  try {
    args = rawArgs?.trim() ? JSON.parse(rawArgs) : {};
  } catch {
    return { error: "Arguments were not valid JSON." };
  }
  if (!args || typeof args !== "object") args = {};
  if (CART_TOOLS.has(name) && !state.canEditCart) return NO_CART_REQUEST;

  try {
    switch (name) {
      case "search_products": {
        if (++state.searches > MAX_SEARCHES) {
          return { error: "Search limit reached for this reply. Answer now using the products you already found, or ask the shopper a question." };
        }
        const skip = args.skip_shown === true ? new Set(state.shown ?? []) : new Set<number>();
        const limit = Math.min(Math.max(Math.trunc(Number(args.limit) || 6), 1), 10);
        const result = searchProducts({ ...args, limit: skip.size ? 10 : limit });
        const products = result.products.filter((p) => !skip.has(p.id)).slice(0, limit);
        for (const p of products) state.found.set(p.id, p);
        if (products.length) state.log?.push({ query: String(args.query ?? "").trim(), ids: products.map((p) => p.id) });
        return {
          total_matches: result.totalMatches,
          products: products.map(brief),
          note: products.length
            ? undefined
            : skip.size && result.products.length
              ? "No new products for these words. Try different words or a related item."
              : "Nothing matched. Try broader words, another category or a higher budget.",
        };
      }
      case "search_sections": {
        const list = (Array.isArray(args.sections) ? args.sections : []).filter((s: any) => s && typeof s.query === "string").slice(0, 5);
        if (!list.length) return { error: "Give 2-5 sections, each with a title and a query." };
        if (state.searches + list.length > MAX_SEARCHES) {
          return { error: "Search limit reached for this reply. Answer now using the products you already found." };
        }
        state.searches += list.length;
        return {
          sections: list.map((s: any) => {
            const title = String(s.title || s.query).trim().slice(0, 30);
            const { products } = searchProducts({ ...s, limit: 3 });
            for (const p of products) state.found.set(p.id, p);
            if (products.length) state.log?.push({ query: title, ids: products.map((p) => p.id) });
            return { title, products: products.map(brief), note: products.length ? undefined : "Nothing matched this section." };
          }),
        };
      }
      case "get_product": {
        const p = requireProduct(args.id);
        state.found.set(p.id, p);
        return { ...brief(p), about: p.description, keywords: p.keywords };
      }
      case "add_to_cart": {
        const p = requireProduct(args.id);
        state.cart = addItem(state.cart, p.id, Number(args.quantity) || 1);
        return { added: p.name, cart: cartResult(state.cart) };
      }
      case "set_cart_quantity": {
        const p = requireProduct(args.id);
        state.cart = setQuantity(state.cart, p.id, Number(args.quantity));
        return { updated: p.name, cart: cartResult(state.cart) };
      }
      case "clear_cart": {
        state.cart = [];
        return { cart: cartResult(state.cart) };
      }
      default:
        return { error: `Unknown tool ${name}.` };
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Tool failed." };
  }
}
