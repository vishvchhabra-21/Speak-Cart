import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLimit, visitorId } from "../lib/rate-limit.ts";

test("blocks after 12 requests a minute, then recovers", () => {
  const now = 1_000_000;
  for (let i = 0; i < 12; i++) assert.equal(checkLimit("v1", now + i).ok, true);
  const blocked = checkLimit("v1", now + 20);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfter > 0 && blocked.retryAfter <= 60);
  assert.equal(checkLimit("v1", now + 61_000).ok, true);
  assert.equal(checkLimit("v2", now).ok, true);
});

test("visitorId reads forwarded headers", () => {
  assert.equal(visitorId(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" })), "1.2.3.4");
  assert.equal(visitorId(new Headers({ "x-real-ip": "9.9.9.9" })), "9.9.9.9");
  assert.equal(visitorId(new Headers()), "unknown");
});
