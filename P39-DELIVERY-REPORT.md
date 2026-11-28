# P39 Delivery Report — GR7-10 Provider Callback Replay Integrity

## Delivered

1. **Payment callback replay validation.** `confirmPaymentFromAdapter` now looks up the persisted provider event by tenant/provider/event ID before returning a replay result. It accepts replay only when tender ID, provider reference, payload hash and event type match exactly.
2. **Refund callback replay validation.** `confirmRefundFromAdapter` now applies the same identity rule to refund intent ID, provider reference, payload hash and event type.
3. **Fail-closed duplicate handling.** Reusing an event ID with a changed owner, reference, hash or event type returns a conflict. A distinct event ID received after an already-confirmed payment/refund is surfaced as `reconciliationRequired` instead of being silently treated as a replay. Provider-code mismatches are rejected.
4. **Shared contract and tests.** Added `billing/provider-event-contract.ts` and contract coverage for exact replays and mismatched event identities.
5. **Documentation.** Updated GR7-10 plan, master gap description and remediation history.

## Changed source

- `backend/api/src/billing/service.ts`
- `backend/api/src/billing/advanced-service.ts`
- `backend/api/src/billing/provider-event-contract.ts` (new)
- `backend/api/src/billing/advanced-contract.test.ts`
- `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`
- `docs/open-gaps/GAP-REMEDIATION-HISTORY.md`
- `GR-07-PLAN.md`

## Validation boundaries

- Source transpilation and structural assertions are run for the changed TypeScript files.
- Full semantic TypeScript typecheck and Vitest are not run because dependencies are not installed in this environment.
- No PostgreSQL runtime, RLS, rollback, concurrency, live provider webhook or UI/E2E tests are claimed.
- No database migration was required: existing payment/refund event tables already enforce unique `(tenant_id, provider_code, provider_event_id)` identities.

## Gap status

GAP-101 remains **PARTIAL**. Provider callback replay hardening does not prove actual provider capture/refund settlement. Migrations 057/058 still require execution and database/RLS/rollback/concurrency/provider/E2E acceptance. No gap status or count is promoted in P39.
