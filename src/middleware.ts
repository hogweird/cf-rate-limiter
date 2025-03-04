import type { Context, MiddlewareHandler } from "hono";
import type { BucketConfig } from "./bucket";
import type { RateLimiter } from "./do";

export interface RateLimitOptions {
  namespace: (c: Context) => DurableObjectNamespace<RateLimiter>;
  key: (c: Context) => string;
  limit: BucketConfig;
  cost?: number;
}

export function rateLimit(opts: RateLimitOptions): MiddlewareHandler {
  return async (c, next) => {
    const ns = opts.namespace(c);
    const stub = ns.get(ns.idFromName(opts.key(c)));
    const res = await stub.take(opts.limit, opts.cost ?? 1);

    c.header("RateLimit-Limit", String(opts.limit.capacity));
    c.header("RateLimit-Remaining", String(res.remaining));

    if (!res.allowed) {
      c.header("Retry-After", String(res.retryAfterMs / 1000));
      return c.json({ error: "rate limited" }, 429);
    }
    await next();
  };
}
