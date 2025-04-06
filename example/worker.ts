import { Hono } from "hono";
import { bearerAuth } from "hono/bearer-auth";
import { KeyStore, Limiter, apiKey, isQuota, rateLimit, type KeyRecord } from "../src";

export { KeyStore, Limiter };

type Env = {
	LIMITER: DurableObjectNamespace<Limiter>;
	KEYS: DurableObjectNamespace<KeyStore>;
	ADMIN_TOKEN: string;
};

const app = new Hono<{ Bindings: Env }>();

const keyStore = (env: Env) => env.KEYS.get(env.KEYS.idFromName("global"));

const DEFAULT_QUOTA = { capacity: 5, refillPerSec: 0.5 };

app.get("/", (c) => c.text("ok"));

// admin
app.use("/admin/*", (c, next) => bearerAuth({ token: c.env.ADMIN_TOKEN })(c, next));

type KeyBody = { name?: string; quota?: unknown };

app.post("/admin/keys", async (c) => {
	const body = await c.req.json<KeyBody>().catch((): KeyBody => ({}));
	if (body.quota !== undefined && !isQuota(body.quota)) {
		return c.json({ error: "quota wants {capacity, refillPerSec}, both > 0" }, 400);
	}
	const issued = await keyStore(c.env).issue(body.name ?? "unnamed", body.quota);
	return c.json(issued, 201);
});

app.patch("/admin/keys/:id", async (c) => {
	const body = await c.req.json<KeyBody>().catch((): KeyBody => ({}));
	if (body.quota !== null && !isQuota(body.quota)) {
		return c.json({ error: "quota wants {capacity, refillPerSec} or null" }, 400);
	}
	const rec = await keyStore(c.env).setQuota(c.req.param("id"), body.quota ?? undefined);
	return rec ? c.json(rec) : c.json({ error: "not found" }, 404);
});

app.get("/admin/keys", async (c) => c.json(await keyStore(c.env).list()));

app.post("/admin/keys/:id/rotate", (c) => c.json({ error: "not implemented" }, 501));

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
		limit: (c) => c.get("apiKey").quota ?? DEFAULT_QUOTA,
	}),
);

api.get("/hello", (c) => c.json({ hello: c.get("apiKey").name }));

app.route("/api", api);

export default app;
