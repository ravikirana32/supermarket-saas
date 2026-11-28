# GR7-06 Implementation Checklist

- [x] Add failed provider refund reason and timestamp persistence.
- [x] Add failed-intent recovery index.
- [x] Verify raw-body HMAC for provider refund failure callback.
- [x] Verify tenant/refund intent/provider association.
- [x] Persist immutable provider failure event.
- [x] Make exact callback replay idempotent and reject event identity reuse.
- [x] Preserve failed attempt; require a fresh refund intent/idempotency key for retry.
- [x] Add contract tests for retry and event replay rules.
- [x] Update migration README, GR-07 plan, master register and remediation history.
- [x] Run documentation, release preflight and TypeScript syntax checks.
- [ ] Run semantic typecheck and Vitest with installed dependencies.
- [ ] Apply migration on PostgreSQL and verify forced tenant RLS/event immutability.
- [ ] Run signed provider callback and operator recovery E2E.
- [ ] Implement provider-specific refund adapters, automated retry/backoff, chargebacks and disputes.
