import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const admin = { Authorization: "Bearer test-admin" };

async function issue(body: object) {
	const res = await SELF.fetch("http://x/admin/keys", {
		method: "POST",
		headers: admin,
		body: JSON.stringify(body),
	});
	expect(res.status).toBe(201);
	return res.json<{ key: string; record: { id: string } }>();
}

describe("api", () => {
	it("401 without a key", async () => {
		const res = await SELF.fetch("http://x/api/hello");
		expect(res.status).toBe(401);
	});

	it("401 with a revoked key", async () => {
		const { key, record } = await issue({ name: "gone" });
		await SELF.fetch(`http://x/admin/keys/${record.id}`, { method: "DELETE", headers: admin });
		const res = await SELF.fetch("http://x/api/hello", { headers: { "x-api-key": key } });
		expect(res.status).toBe(401);
	});

	it("429 once the quota is gone", async () => {
		const { key } = await issue({ name: "t", quota: { capacity: 2, refillPerSec: 0.01 } });
		const hit = () => SELF.fetch("http://x/api/hello", { headers: { "x-api-key": key } });

		expect((await hit()).status).toBe(200);
		expect((await hit()).status).toBe(200);
		const res = await hit();
		expect(res.status).toBe(429);
		expect(res.headers.get("Retry-After")).toMatch(/^\d+$/);
	});
});
