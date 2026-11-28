# P71 — GR-07 / GAP-102 controlled refund retry operator actions

## Objective
Complete the operator action layer in the Superadmin refund retry workspace by exposing the existing protected requeue and provider-reconciliation APIs with explicit operator notes, clear action semantics and confirmation. Do not add a new backend mutation path or change financial refund state rules.

## Implementation
- Added a controlled `Requeue` action only for jobs whose API-projected recovery action is `review_dispatch_failure`.
- Added a controlled `Reconcile` action only for jobs whose recovery action is `reconcile_provider_outcome`.
- Both actions require an operator note in the UI (minimum 5 characters for requeue and 8 for reconciliation) and a browser confirmation before submission.
- Requeue calls the existing `POST /billing/refund-retries/:jobId/requeue` endpoint. The endpoint requires recent MFA and `billing.refund.retry`; the service locks the child refund intent before the retry job, requires a pending child intent and definitive `dispatch_failed` job, and enforces the 10-dispatch-attempt ceiling. Requeue returns the job to `ready`; it does not directly call the provider.
- Reconciliation calls the existing `POST /billing/refund-retries/:jobId/reconcile` endpoint. The endpoint requires recent MFA and `billing.refund.retry`; the service performs a read-only provider status lookup, rechecks the intent/job states after the lookup, preserves provider-reference conflict evidence and never posts a financial refund journal.
- The UI refreshes the retry list after a successful action and communicates that provider acceptance is not financial refund confirmation. Event history remains available through the P69 endpoint.
- No tenant ID is accepted from the UI. No new endpoint, schema change or database migration was added.

## Validation
- P70 baseline SHA-256 verified before editing: `e38f39525c8265850214be681f3bfa613a7b8c1b3317b073af0fd2454b6040c7`.
- TypeScript/JSX transpilation syntax: PASS (Superadmin `main.tsx` transpiled with TypeScript 5.8.3; backend refund service and advanced route files passed Node TypeScript syntax checks).
- Static Superadmin/API integration assertions: PASS (12/12).
- Backend recovery-safety assertions: PASS (10/10), covering note requirements, lock order, pending/definitive-state gates, attempt ceiling, post-lookup state recheck, reference-conflict handling and financial-confirmation separation.
- Static assertions cover action eligibility, existing endpoints, operator note minimums, confirmation, MFA/permission enforcement and financial-confirmation messaging.
- Full Superadmin typecheck/build, Vitest, browser/API integration, PostgreSQL/RLS/concurrency and provider sandbox/E2E are not claimed unless run in the supplied environment.

## Gap status
GAP-102 remains PARTIAL. The operator actions reuse source-level protected APIs, but provider-specific certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance remain outstanding. No status-count promotion.

## Register snapshot
194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. Outstanding including deferred: 163 (161 active OPEN + PARTIAL).
