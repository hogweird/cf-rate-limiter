import { DurableObject } from "cloudflare:workers";
import { take, type BucketConfig, type BucketState } from "./bucket";
import { hit, type WindowConfig, type WindowState } from "./window";

export class RateLimiter extends DurableObject {
  async take(cfg: BucketConfig, cost = 1) {
    // get+put without awaiting anything else in between, input gates keep this atomic
    const state = await this.ctx.storage.get<BucketState>("bucket");
    const res = take(state, cfg, Date.now(), cost);
    console.log("take", JSON.stringify(state), JSON.stringify(res));
    await this.ctx.storage.put("bucket", res.state);
    return { allowed: res.allowed, remaining: res.remaining, retryAfterMs: res.retryAfterMs };
  }

  // TODO not used by the middleware yet
  async hit(cfg: WindowConfig, cost = 1) {
    const state = await this.ctx.storage.get<WindowState>("window");
    const res = hit(state, cfg, Date.now(), cost);
    await this.ctx.storage.put("window", res.state);
    return { allowed: res.allowed, remaining: res.remaining, retryAfterMs: res.retryAfterMs };
  }
}
