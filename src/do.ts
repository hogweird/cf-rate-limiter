import { DurableObject } from "cloudflare:workers";
import { take, type BucketConfig, type BucketState } from "./bucket";

export class RateLimiter extends DurableObject {
  async take(cfg: BucketConfig, cost = 1) {
    // get+put without awaiting anything else in between, input gates keep this atomic
    const state = await this.ctx.storage.get<BucketState>("bucket");
    const res = take(state, cfg, Date.now(), cost);
    console.log("take", JSON.stringify(state), JSON.stringify(res));
    await this.ctx.storage.put("bucket", res.state);
    return { allowed: res.allowed, remaining: res.remaining, retryAfterMs: res.retryAfterMs };
  }
}
