import { Hono } from "hono";
import { RateLimiter } from "../src/do";

export { RateLimiter };

type Env = {
  LIMITER: DurableObjectNamespace<RateLimiter>;
};

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => c.text("ok"));

export default app;
