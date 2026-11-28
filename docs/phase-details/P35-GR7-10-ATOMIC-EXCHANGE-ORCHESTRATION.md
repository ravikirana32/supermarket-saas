# P35 — GR7-10 Atomic Exchange Orchestration

P35 introduces `createAtomicExchange(tenantId, actorId, input)` in the advanced billing service. It opens one tenant-scoped transaction, takes an exchange idempotency advisory lock, and passes the same transaction to `createAdjustment`, `createCheckout`, and optionally `createRefundIntent`.

The return adjustment must have type `exchange`. Its child idempotency key, replacement checkout idempotency key, and optional refund-intent key are derived from the parent exchange key. Existing child-level request fingerprints continue to protect each child operation against changed-payload replay.

The operation is atomic for the database posting mutations: if return, checkout, or refund-intent creation throws, the outer tenant transaction rolls back all writes. A pending refund intent is not a completed money movement.

This phase does not add an HTTP endpoint or UI, does not persist a dedicated exchange aggregate/fingerprint record, and does not compare the posted checkout payload against a fresh `quoteExchange` result. The caller must supply validated payloads. Checkout preflight reads continue through their existing tenant-scoped read transactions. Live PostgreSQL/RLS, rollback, and concurrency validation remain outstanding. GAP-101 therefore remains PARTIAL.
