import { runAgent } from "@/lib/agent.ts";
import { cleanCart } from "@/lib/cart.ts";
import { getProduct } from "@/lib/catalog.ts";
import { AiError } from "@/lib/llm.ts";
import { cleanHistory, cleanRequirements, MAX_MESSAGE_CHARS } from "@/lib/memory.ts";
import type { Lang } from "@/lib/prompt.ts";
import { checkLimit, visitorId } from "@/lib/rate-limit.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 64 * 1024;

function cleanIds(input: unknown): number[] {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.map(Number).filter((id) => getProduct(id)))].slice(0, 12);
}

function fail(status: number, error: string, headers?: HeadersInit) {
  return Response.json({ error }, { status, headers });
}

export async function POST(req: Request) {
  const limit = checkLimit(visitorId(req.headers));
  if (!limit.ok) {
    return fail(429, "You're sending messages too fast. Please wait a moment and try again.", {
      "Retry-After": String(limit.retryAfter),
    });
  }

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return fail(413, "Request is too large.");

  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "Invalid JSON body.");
  }
  if (!body || typeof body !== "object") return fail(400, "Invalid request body.");

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return fail(400, "Message is empty.");
  if (message.length > MAX_MESSAGE_CHARS) {
    return fail(400, `Message is too long. Please keep it under ${MAX_MESSAGE_CHARS} characters.`);
  }

  const lang: Lang = body.lang === "hi-IN" ? "hi-IN" : "en-IN";

  try {
    const result = await runAgent({
      message,
      history: cleanHistory(body.history),
      cart: cleanCart(body.cart),
      requirements: cleanRequirements(body.requirements),
      onScreen: cleanIds(body.onScreen),
      lang,
    });
    return Response.json(result);
  } catch (e) {
    if (e instanceof AiError) {
      console.error(`[chat] ${e.kind}: ${e.message}`);
      if (e.kind === "quota") {
        return fail(429, "The AI is busy or the free quota has run out. Please try again in a little while.");
      }
      if (e.kind === "config") return fail(500, "The AI service isn't configured correctly.");
      return fail(503, "The AI service is unavailable right now. Please try again shortly.");
    }
    console.error("[chat] unexpected error:", e);
    return fail(500, "Something went wrong. Please try again.");
  }
}
