import { HttpError } from "@/lib/http";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/**
 * Fixed-window limiter, in-memory. Fine for development and a single instance.
 * On Vercel (many instances) swap this for a shared store such as Upstash Redis.
 */
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    throw new HttpError(429, "Terlalu banyak percobaan, coba lagi nanti", "RATE_LIMITED");
  }
}

export function clientKey(req: Request, scope: string) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return `${scope}:${ip}`;
}

export function __resetRateLimit() {
  buckets.clear();
}
