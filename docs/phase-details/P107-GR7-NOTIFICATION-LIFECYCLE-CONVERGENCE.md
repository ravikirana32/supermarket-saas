# P107 — GR-07 fallback delivery lifecycle and status convergence

## Objective
Make a primary notification and its verified alternate-channel fallback inspectable as one logical lifecycle, without confusing outbox/provider acceptance with confirmed delivery.

## Delivered
- Added a pure notification lifecycle contract for customer-safe status mapping, parent identity derivation and age-gated unknown-outcome eligibility.
- Added authenticated `GET /commerce/customer/notification-activity`. It derives tenant and user from the authenticated request and returns channel, safe lifecycle status and timestamps only; it never returns destinations, payloads, provider message IDs or internal error details.
- Customer mobile Orders now displays notification activity alongside refund history.
- Extended the tenant-scoped Superadmin delivery API with parent/fallback lifecycle traces, including parent and child outbox identity, channel, provider status and cancellation/dead-letter/unknown outcome state. It does not expose destinations or payloads.
- Added migration 089 with durable provider-outcome-unknown marker, bounded partial index, immutable attempt vocabulary extension and fallback-parent index.
- Added a bounded reconciliation worker. It marks stale provider-accepted messages with no signed callback as `outcome_unknown` evidence. It never retries or alters the accepted outbox status. Signed provider callbacks remain authoritative.
- Preserved P105/P106 deterministic fallback idempotency and pre-dispatch consent/policy revalidation. Callback event replay protection and parent-row locking continue to prevent duplicate fallback children.

## Operational commands
- `pnpm test:notification-lifecycle-contract`
- `pnpm verify:p107-notification-lifecycle`
- `pnpm notifications:reconcile-delivery-outcomes` (backend/api; scheduled worker)

## Safety semantics
- `sent` means the channel provider accepted the request; it is not proof of inbox/handset delivery.
- `outcome_unknown` means no signed provider status callback arrived within the configured age. It is an uncertainty marker, not a failure classification.
- The reconciliation worker does not retry unknown outcomes. A signed callback can still move the provider status to a definitive state.
- Fallback child delivery remains subject to the current tenant policy and the customer's active verified opt-in immediately before dispatch.
- Customer-facing activity is intentionally sanitized and does not reveal contact destinations or provider identifiers.

## Validation boundary
Source contract and integration assertions are run in this phase. PostgreSQL migration apply/rollback, forced-RLS/cross-tenant checks, concurrent callback/worker race tests, provider sandbox callbacks, mobile device acceptance and full E2E remain in the final local validation window. No runtime database/provider delivery is claimed here.
