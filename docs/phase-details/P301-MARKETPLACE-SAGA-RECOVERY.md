# P301 — Marketplace Saga Crash Recovery

## Durable orchestration
- Parent checkout context is persisted atomically with the new preparing parent: user, payment/fulfilment mode, settlement currency, address/profile snapshot and provider selection.
- A durable step is created for each child cart before any cross-tenant checkout call. Each step snapshots tenant/store/cart identity, delivery slot/note, local/settlement currency and the configured FX rate/source.
- Child creation uses the deterministic idempotency key mkt-{parentOrderId}-{sequence}. Step claims use a 15-minute lease and retry timestamp. The parent heartbeat is updated when a step is claimed.
- Parent-child linking and step completion are committed together. A process crash after checkout but before linking is recovered by replaying the same checkout idempotency key and verifying the exact child order identity.
- Parent totals and status are finalized only when every planned step is linked.

## Compensation and operator recovery
- Failed parents retry cancellation for every known child. Unknown child outcomes are replayed to resolve the idempotent child identity before compensation.
- Unresolved ambiguous outcomes move to manual_review; the worker does not assume an order was never created.
- The bounded marketplace:saga-recovery-worker processes stale preparing parents and compensation-required parents. Superadmin can trigger a bounded recovery pass with recent MFA and the existing marketplace route-manage permission.
- Legacy preparing parents created before P301 without persisted saga context are marked SAGA_CONTEXT_MISSING for manual attention.

## Acceptance boundaries
- Source implementation only. Local migration/rollback, worker scheduling, idempotency replay, stock reservation compensation, PostgreSQL user RLS/concurrency, TypeScript/build, automated tests and browser acceptance remain deferred to the user's local validation window.
