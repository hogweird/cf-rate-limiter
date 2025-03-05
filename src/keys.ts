import { DurableObject } from "cloudflare:workers";

export interface KeyRecord {
  id: string;
  name: string;
  // first few chars of the key so you can tell them apart in a list
  prefix: string;
  createdAt: number;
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
  async issue(name: string): Promise<{ key: string; record: KeyRecord }> {
    const key = generateKey();
    const hash = await hashKey(key);
    const record: KeyRecord = {
      id: crypto.randomUUID(),
      name,
      prefix: key.slice(0, KEY_PREFIX.length + 6),
      createdAt: Date.now(),
    };
    await this.ctx.storage.put({ [`hash:${hash}`]: record, [`id:${record.id}`]: hash });
    return { key, record };
  }

  async lookup(hash: string): Promise<KeyRecord | null> {
    return (await this.ctx.storage.get<KeyRecord>(`hash:${hash}`)) ?? null;
  }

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
