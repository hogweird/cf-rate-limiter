import { Hono } from "hono";
import { RateLimiter, rateLimit } from "../src";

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

app.use(
  "/api/*",
  rateLimit({
    namespace: (c) => c.env.LIMITER,
    key: (c) => c.req.header("cf-connecting-ip") ?? "anon",
    limit: { capacity: 5, refillPerSec: 0.5 },
  }),
);

app.get("/api/hello", (c) => c.json({ hello: "world" }));

export default app;
