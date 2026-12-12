import type { ChatMessage, ChatReply, Lang, Requirements } from "./types.ts";

export interface ChatRequest {
  message: string;
  history: ChatMessage[];
  cart: { id: number; quantity: number }[];
  requirements: Requirements;
  onScreen: number[];
  lang: Lang;
}

export class ChatError extends Error {
  status: number;
  retryAfter: number;

  constructor(status: number, message: string, retryAfter = 0) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const FALLBACK: Record<number, string> = {
  413: "That message is too large. Please send something shorter.",
  429: "Too many messages right now. Please wait a moment and try again.",
  503: "The AI service is unavailable right now. Please try again shortly.",
};

export async function sendChat(body: ChatRequest, signal: AbortSignal): Promise<ChatReply> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new ChatError(0, "Can't reach SpeakCart. Check your connection and try again.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const retryAfter = Number(res.headers.get("Retry-After")) || 0;
    const message = typeof data?.error === "string" ? data.error : FALLBACK[res.status] ?? "Something went wrong. Please try again.";
    throw new ChatError(res.status, message, retryAfter);
  }
  if (typeof data?.reply !== "string" || !Array.isArray(data.products) || !Array.isArray(data.cart?.items)) {
    throw new ChatError(500, "Got an unexpected reply. Please try again.");
  }
  return data as ChatReply;
}
