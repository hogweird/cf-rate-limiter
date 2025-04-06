import { DurableObject } from "cloudflare:workers";
import type { BucketConfig } from "./bucket";

export interface KeyRecord {
	id: string;
	name: string;
	// first few chars of the key so you can tell them apart in a list
	prefix: string;
	createdAt: number;
	// unset = whatever default the middleware was given
	quota?: BucketConfig;
}

export function isQuota(q: unknown): q is BucketConfig {
	if (typeof q !== "object" || q === null) return false;
	const { capacity, refillPerSec } = q as Record<string, unknown>;
	return (
		typeof capacity === "number" &&
		typeof refillPerSec === "number" &&
		capacity > 0 &&
		refillPerSec > 0 &&
		Number.isFinite(capacity) &&
		Number.isFinite(refillPerSec)
	);
}

const KEY_PREFIX = "rlk_";

function b64url(bytes: Uint8Array): string {
	let s = "";
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateKey(): string {
	return KEY_PREFIX + b64url(crypto.getRandomValues(new Uint8Array(32)));
}

// keys are 256 random bits, plain sha-256 is fine. a slow kdf only helps with low-entropy secrets
export async function hashKey(key: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// one global instance for now. the plaintext key is only ever returned from issue()
export class KeyStore extends DurableObject {
	async issue(name: string, quota?: BucketConfig): Promise<{ key: string; record: KeyRecord }> {
		const key = generateKey();
		const hash = await hashKey(key);
		const record: KeyRecord = {
			id: crypto.randomUUID(),
			name,
			prefix: key.slice(0, KEY_PREFIX.length + 6),
			createdAt: Date.now(),
			quota,
		};
		await this.ctx.storage.put({ [`hash:${hash}`]: record, [`id:${record.id}`]: hash });
		return { key, record };
	}

	async lookup(hash: string): Promise<KeyRecord | null> {
		return (await this.ctx.storage.get<KeyRecord>(`hash:${hash}`)) ?? null;
	}

	async setQuota(id: string, quota: BucketConfig | undefined): Promise<KeyRecord | null> {
		const hash = await this.ctx.storage.get<string>(`id:${id}`);
		if (!hash) return null;
		const record = await this.ctx.storage.get<KeyRecord>(`hash:${hash}`);
		if (!record) return null;
		const next = { ...record, quota };
		await this.ctx.storage.put(`hash:${hash}`, next);
		return next;
	}

	// TODO rotate(id): new key + hash for the same id/quota, old hash stays valid for a grace
	// period. needs an expiry on the old hash: alarm, or check it lazily in lookup()

	async revoke(id: string): Promise<boolean> {
		const hash = await this.ctx.storage.get<string>(`id:${id}`);
		if (!hash) return false;
		await this.ctx.storage.delete([`hash:${hash}`, `id:${id}`]);
		return true;
	}

	async list(): Promise<KeyRecord[]> {
		const rows = await this.ctx.storage.list<KeyRecord>({ prefix: "hash:" });
		return [...rows.values()];
	}
}
