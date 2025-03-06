import { describe, expect, it } from "vitest";
import { take, type BucketState } from "../src/bucket";

const cfg = { capacity: 3, refillPerSec: 1 };

describe("token bucket", () => {
  it("starts full", () => {
    const r = take(undefined, cfg, 0);
    expect(r.allowed).toBe(true);
    expect(r.remaining).toBe(2);
  });

  it("runs dry", () => {
    let s: BucketState | undefined;
    for (let i = 0; i < 3; i++) s = take(s, cfg, 0).state;
    const r = take(s, cfg, 0);
    expect(r.allowed).toBe(false);
    expect(r.retryAfterMs).toBe(1000);
  });

  it("refills, but not past capacity", () => {
    const s = take(undefined, cfg, 0, 3).state;
    expect(take(s, cfg, 1500).remaining).toBe(0); // 1.5 - 1, floored
    expect(take(s, cfg, 60_000).remaining).toBe(2);
  });
});
