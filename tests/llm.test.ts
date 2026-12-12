import { test } from "node:test";
import assert from "node:assert/strict";
import { AiError, complete } from "../lib/llm.ts";

test("complete reports a config error when no key is set", async () => {
  const saved = { nvidia: process.env.NVIDIA_API_KEY, groq: process.env.GROQ_API_KEY };
  delete process.env.NVIDIA_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    await assert.rejects(complete({ messages: [{ role: "user", content: "hi" }] }), (e: unknown) => {
      return e instanceof AiError && e.kind === "config";
    });
  } finally {
    if (saved.nvidia) process.env.NVIDIA_API_KEY = saved.nvidia;
    if (saved.groq) process.env.GROQ_API_KEY = saved.groq;
  }
});
