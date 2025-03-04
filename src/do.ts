import { DurableObject } from "cloudflare:workers";
import { take, type BucketConfig, type BucketState } from "./bucket";

export class RateLimiter extends DurableObject {
  // TODO this dies with the instance, should go to storage
  state: BucketState | undefined;

  async take(cfg: BucketConfig, cost = 1) {
    const res = take(this.state, cfg, Date.now(), cost);
    console.log("take", JSON.stringify(this.state), JSON.stringify(res));
    this.state = res.state;
    return { allowed: res.allowed, remaining: res.remaining, retryAfterMs: res.retryAfterMs };
  }
}
