export interface BucketConfig {
  capacity: number;
  refillPerSec: number;
}

export interface BucketState {
  tokens: number;
  updatedAt: number;
}

export interface TakeResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
  state: BucketState;
}

export function take(
  state: BucketState | undefined,
  cfg: BucketConfig,
  now: number,
  cost = 1,
): TakeResult {
  const prev = state ?? { tokens: cfg.capacity, updatedAt: now };
  const elapsed = (now - prev.updatedAt) / 1000;
  const tokens = Math.min(cfg.capacity, prev.tokens + elapsed * cfg.refillPerSec);

  if (tokens >= cost) {
    const next = { tokens: tokens - cost, updatedAt: now };
    return { allowed: true, remaining: Math.floor(next.tokens), retryAfterMs: 0, state: next };
  }

  const missing = cost - tokens;
  return {
    allowed: false,
    remaining: Math.floor(tokens),
    retryAfterMs: Math.ceil((missing / cfg.refillPerSec) * 1000),
    state: { tokens, updatedAt: now },
  };
}
