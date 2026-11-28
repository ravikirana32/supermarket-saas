# P87 — GR-07 Automated Provider Timeout Reconciliation

## Objective

Reduce operator effort for ambiguous refund-provider dispatches without ever blindly resending a refund or confusing provider acceptance with financial confirmation.

## Delivered

- Added `billing:refund-provider-reconciliation-worker` in the API package and root workspace scripts.
- The worker scans active tenants for retry jobs in `outcome_unknown` whose linked refund intent remains `pending`.
- Processing is bounded by configurable batch size, polling interval and minimum age (`REFUND_RECONCILIATION_BATCH_SIZE`, `REFUND_RECONCILIATION_POLL_MS`, `REFUND_RECONCILIATION_MIN_AGE_SECONDS`). Values are clamped to safe ranges.
- Each candidate delegates to the existing `reconcileRefundRetryJob` service, preserving provider-code capability routing, stable dispatch idempotency identity, read-only status lookup, intent/job state rechecks, provider-reference conflict detection and append-only event history.
- Provider `accepted` may move the retry job to `submitted`; it does not confirm the refund intent or post a financial refund. Only the existing authenticated provider callback/cash confirmation flow can do that.
- Provider `rejected` maps to a definitive dispatch failure; `processing`, `not_found`, lookup errors and reference conflicts remain ambiguous or require manual review. The worker never dispatches a refund.
- Added a dependency-free source-contract verification script.

## Operations

Run `pnpm billing:refund-provider-reconciliation-worker` from the repository root (or the matching API package script). Configure `REFUND_PROVIDER_ADAPTERS_JSON` with each provider's status-lookup capability and HTTPS status endpoint. The worker is intended to run as a single managed process per deployment; do not scale it horizontally until a durable distributed claim/lease is introduced. Existing operator reconciliation remains available.

## Security and correctness boundaries

- The provider status request is a read-only GET using the original retry dispatch idempotency key and refund intent ID.
- No refund instruction is repeated by this worker.
- No provider status snapshot is applied unless the linked refund intent and retry job are still eligible after the external lookup.
- Conflicting provider references remain `outcome_unknown` with manual-review evidence.
- Provider acceptance remains separate from financial confirmation.
- Tenant context is established for candidate selection and the existing service re-establishes tenant context for every state transition.

## Validation performed

- Dependency-free source-contract probe: 11/11 PASS.
- Package JSON syntax: PASS.
- TypeScript transpilation/syntax check for the new worker: PASS.
- Full dependency-backed API typecheck/build, Vitest, PostgreSQL/RLS/concurrency, provider sandbox and operational worker tests remain deferred to the final local/deployed validation cycle.

## Gap outcome

- GAP-102 advances in implementation coverage but remains PARTIAL pending provider-specific certification, durable multi-worker claiming, deployed credentials, PostgreSQL/RLS/concurrency and financial E2E acceptance.
- GAP-094 remains PARTIAL; automated timeout status lookup is now available for ambiguous refund retry jobs, while native provider APIs, chargebacks/disputes and partial-payment recovery remain.
- GAP-095 and GAP-108 remain PARTIAL; partial-paid expiry customer alerts and automated payment-provider timeout reconciliation are not completed by this refund-only worker.
- No gap status/count promotion is claimed.
