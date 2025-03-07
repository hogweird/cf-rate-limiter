// sliding window counter (the cheap approximation: two fixed windows, previous one weighted
// by how much of it still overlaps). not a log of timestamps, storage stays O(1).

export interface WindowConfig {
  limit: number;
  windowMs: number;
}

export interface WindowState {
  start: number;
  current: number;
  previous: number;
}

export function hit(state: WindowState | undefined, cfg: WindowConfig, now: number, cost = 1) {
  const start = now - (now % cfg.windowMs);
  let s = state ?? { start, current: 0, previous: 0 };

  if (s.start !== start) {
    // only carry over if the old window is the one right before this one
    const prev = start - s.start === cfg.windowMs ? s.current : 0;
    s = { start, current: 0, previous: prev };
  }

  const weight = 1 - (now - start) / cfg.windowMs;
  const estimate = s.previous * weight + s.current;

  if (estimate + cost > cfg.limit) {
    // FIXME wrong. should be when enough of `previous` has slid out, not the end of the window
    return { allowed: false, remaining: 0, retryAfterMs: start + cfg.windowMs - now, state: s };
  }

  s = { ...s, current: s.current + cost };
  return {
    allowed: true,
    remaining: Math.max(0, Math.floor(cfg.limit - estimate - cost)),
    retryAfterMs: 0,
    state: s,
  };
}
