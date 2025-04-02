import type { Context, MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import type { BucketConfig } from "./bucket";
import type { Limiter } from "./limiter";
import { hashKey, type KeyRecord, type KeyStore } from "./keys";

export interface RateLimitOptions {
	namespace: (c: Context) => DurableObjectNamespace<Limiter>;
	key: (c: Context) => string;
	limit: BucketConfig | ((c: Context) => BucketConfig);
	cost?: number;
	// "window": capacity requests per (capacity / refillPerSec) seconds, same long-run rate as the bucket
	algorithm?: "bucket" | "window";
}

export function rateLimit(opts: RateLimitOptions): MiddlewareHandler {
	return async (c, next) => {
		const ns = opts.namespace(c);
		const limit = typeof opts.limit === "function" ? opts.limit(c) : opts.limit;
		const stub = ns.get(ns.idFromName(opts.key(c)));
		const cost = opts.cost ?? 1;
		const res =
			(opts.algorithm ?? "window") === "window"
				? await stub.hit({ limit: limit.capacity, windowMs: (limit.capacity / limit.refillPerSec) * 1000 }, cost)
				: await stub.take(limit, cost);

		c.header("RateLimit-Limit", String(limit.capacity));
		c.header("RateLimit-Remaining", String(res.remaining));

		if (!res.allowed) {
			// Retry-After is delta-seconds, an integer. "1.964" gets ignored by most clients
			c.header("Retry-After", String(Math.ceil(res.retryAfterMs / 1000)));
			return c.json({ error: "rate limited" }, 429);
		}
		await next();
	};
}

export interface ApiKeyOptions {
	store: (c: Context) => DurableObjectStub<KeyStore>;
	header?: string;
}

// per-isolate cache so every request doesn't go through the one KeyStore object.
// off for now: a revoked key keeps working until the isolate goes away
// const cache = new Map<string, { record: KeyRecord; at: number }>();
// const CACHE_TTL = 30_000;

export function apiKey(opts: ApiKeyOptions) {
	const header = opts.header ?? "x-api-key";
	return createMiddleware<{ Variables: { apiKey: KeyRecord } }>(async (c, next) => {
		const raw = c.req.header(header);
		if (!raw) return c.json({ error: "missing api key" }, 401);

		const record = await opts.store(c).lookup(await hashKey(raw));
		if (!record) return c.json({ error: "invalid api key" }, 401);

		c.set("apiKey", record);
		await next();
	});
}
