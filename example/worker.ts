import { Hono } from "hono";
import { RateLimiter } from "../src/do";

export { RateLimiter };

type Env = {
  LIMITER: DurableObjectNamespace<RateLimiter>;
};

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => c.text("ok"));

app.get("/check/:key", async (c) => {
  const id = c.env.LIMITER.idFromName(c.req.param("key"));
  const res = await c.env.LIMITER.get(id).take({ capacity: 5, refillPerSec: 1 });
  return c.json(res, res.allowed ? 200 : 429);
});

export default app;
