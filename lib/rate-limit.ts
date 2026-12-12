// Best-effort per-visitor limit. Serverless instances don't share memory, so this is a soft guard.

const PER_MINUTE = 12;
const PER_DAY = 200;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_VISITORS = 5000;

const visits = new Map<string, number[]>();

export interface LimitResult {
  ok: boolean;
  retryAfter: number;
}

export function checkLimit(visitor: string, now = Date.now()): LimitResult {
  const times = (visits.get(visitor) ?? []).filter((t) => now - t < DAY);
  const lastMinute = times.filter((t) => now - t < MINUTE);

  if (lastMinute.length >= PER_MINUTE) {
    visits.set(visitor, times);
    return { ok: false, retryAfter: Math.ceil((lastMinute[0] + MINUTE - now) / 1000) };
  }
  if (times.length >= PER_DAY) {
    visits.set(visitor, times);
    return { ok: false, retryAfter: Math.ceil((times[0] + DAY - now) / 1000) };
  }

  times.push(now);
  visits.delete(visitor);
  visits.set(visitor, times);
  if (visits.size > MAX_VISITORS) visits.delete(visits.keys().next().value!);
  return { ok: true, retryAfter: 0 };
}

export function visitorId(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}
