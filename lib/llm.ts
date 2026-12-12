import OpenAI from "openai";

type CreateParams = Omit<OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming, "model">;

export type AiErrorKind = "quota" | "config" | "unavailable";

export class AiError extends Error {
  kind: AiErrorKind;

  constructor(kind: AiErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

interface Target {
  provider: "nvidia" | "groq";
  model: string;
}

export interface CompleteOptions {
  fast?: boolean;
  think?: boolean;
}

const RATE_LIMIT_WAIT_MS = 3000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const clients = new Map<Target["provider"], OpenAI>();

function getClient(provider: Target["provider"]): OpenAI {
  const existing = clients.get(provider);
  if (existing) return existing;
  const client =
    provider === "nvidia"
      ? new OpenAI({
          apiKey: process.env.NVIDIA_API_KEY,
          baseURL: process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1",
          timeout: 20_000,
          maxRetries: 0,
        })
      : new OpenAI({
          apiKey: process.env.GROQ_API_KEY,
          baseURL: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
          timeout: 20_000,
          maxRetries: 0,
        });
  clients.set(provider, client);
  return client;
}

// A provider's models: main first, or the smaller fallback first when `fast`.
function providerTargets(provider: Target["provider"], fast: boolean): Target[] {
  const env = provider === "nvidia" ? "NVIDIA" : "GROQ";
  if (!process.env[`${env}_API_KEY`]) return [];
  const main = process.env[`${env}_MODEL`] || (provider === "nvidia" ? "nvidia/nemotron-3-ultra-550b-a55b" : "");
  const fallback = process.env[`${env}_MODEL_FALLBACK`];
  if (!main) return [];
  const models = fallback && fallback !== main ? (fast ? [fallback, main] : [main, fallback]) : [main];
  return models.map((model) => ({ provider, model }));
}

// Order of models to try. AI_PROVIDER picks which provider goes first; the other is the backup.
function targets(fast: boolean): Target[] {
  const groqFirst = process.env.AI_PROVIDER === "groq";
  const nvidia = providerTargets("nvidia", fast);
  const groq = providerTargets("groq", fast);
  return groqFirst ? [...groq, ...nvidia] : [...nvidia, ...groq];
}

// Each provider has its own reasoning switch, and rejects fields it doesn't know.
function reasoningFields(target: Target, think: boolean) {
  if (target.provider === "nvidia") {
    return { chat_template_kwargs: { enable_thinking: think && process.env.NVIDIA_THINKING === "on" } };
  }
  if (target.model.startsWith("openai/gpt-oss")) {
    return { reasoning_effort: think ? process.env.GROQ_REASONING || "medium" : "low" };
  }
  return {};
}

function request(target: Target, params: CreateParams, think: boolean) {
  return getClient(target.provider).chat.completions.create({
    ...params,
    ...reasoningFields(target, think),
    model: target.model,
  } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);
}

// Tries each model in order. `fast` puts the smaller model first; `think` turns on reasoning (main reply only).
// Free tiers throttle short bursts (429), so if anything was throttled it waits once and retries the first model.
// A rejected key moves on to the next provider; if every provider fails, the most useful error is reported.
export async function complete(
  params: CreateParams,
  { fast = false, think = false }: CompleteOptions = {},
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const order = targets(fast);
  if (!order.length) throw new AiError("config", "No AI API key is set (NVIDIA_API_KEY or GROQ_API_KEY).");

  const attempts = [...order, order[0]];
  let lastError: unknown;
  let throttled = false;
  let rejected = false;

  for (const [i, target] of attempts.entries()) {
    if (i === order.length) {
      if (!throttled) break;
      await sleep(RATE_LIMIT_WAIT_MS);
    }
    try {
      return await request(target, params, think);
    } catch (e) {
      lastError = e;
      const status = e instanceof OpenAI.APIError ? e.status : undefined;
      throttled ||= status === 429;
      rejected ||= status === 401 || status === 403;
      console.error(`[llm] ${target.provider}/${target.model} failed:`, status ?? "", e instanceof Error ? e.message : e);
    }
  }

  if (throttled) throw new AiError("quota", "AI quota or rate limit reached.");
  if (rejected) throw new AiError("config", "An AI API key was rejected.");
  throw new AiError("unavailable", lastError instanceof Error ? lastError.message : "AI service unavailable.");
}
