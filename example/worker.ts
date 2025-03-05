import { Hono } from "hono";
import { bearerAuth } from "hono/bearer-auth";
import { KeyStore, RateLimiter, apiKey, rateLimit, type KeyRecord } from "../src";

export { KeyStore, RateLimiter };

type Env = {
  LIMITER: DurableObjectNamespace<RateLimiter>;
  KEYS: DurableObjectNamespace<KeyStore>;
  ADMIN_TOKEN: string;
};

const app = new Hono<{ Bindings: Env }>();

const keyStore = (env: Env) => env.KEYS.get(env.KEYS.idFromName("global"));

app.get("/", (c) => c.text("ok"));

app.get("/check/:key", async (c) => {
  const id = c.env.LIMITER.idFromName(c.req.param("key"));
  const res = await c.env.LIMITER.get(id).take({ capacity: 5, refillPerSec: 1 });
  return c.json(res, res.allowed ? 200 : 429);
});

// admin
app.use("/admin/*", (c, next) => bearerAuth({ token: c.env.ADMIN_TOKEN })(c, next));

app.post("/admin/keys", async (c) => {
  const body = await c.req.json<{ name?: string }>().catch(() => ({}) as { name?: string });
  const issued = await keyStore(c.env).issue(body.name ?? "unnamed");
  return c.json(issued, 201);
});

app.get("/admin/keys", async (c) => c.json(await keyStore(c.env).list()));

app.delete("/admin/keys/:id", async (c) => {
  const ok = await keyStore(c.env).revoke(c.req.param("id"));
  return ok ? c.body(null, 204) : c.json({ error: "not found" }, 404);
});

const api = new Hono<{ Bindings: Env; Variables: { apiKey: KeyRecord } }>();

api.use(apiKey({ store: (c) => keyStore(c.env) }));
api.use(
  rateLimit({
    namespace: (c) => c.env.LIMITER,
    key: (c) => c.get("apiKey").id,
    limit: { capacity: 5, refillPerSec: 0.5 },
  }),
);

api.get("/hello", (c) => c.json({ hello: c.get("apiKey").name }));

app.route("/api", api);

export default app;
