# cf-rate-limiter

api keys + rate limiting for workers, on durable objects. personal sketch, don't depend on it.

- `Limiter` DO: token bucket (works), sliding window (half there, see `src/window.ts`)
- `KeyStore` DO: issue / list / revoke keys, only the sha-256 of a key is stored
- hono middleware: `apiKey()` and `rateLimit()`, per-key quotas
- `example/worker.ts` wires it all together, admin routes behind `ADMIN_TOKEN`

```
cp .dev.vars.example .dev.vars
npm ci
npx wrangler dev
npm test
```

## todo

- [ ] key rotation (old key valid for a grace period)
- [ ] finish the sliding window: retry-after, tests, an `algorithm` option
- [ ] KeyStore is one global object. shard it, or cache lookups and live with revoke lag
- [ ] wrangler 4 (its workerd needs libatomic, my container doesn't have it)
- [ ] cost per route
- [ ] build/publish step, right now you import from src/
- [ ] more tests
