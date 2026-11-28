# P64 — GR-07 refund retry-worker provider-reference integrity

## Scope
Prevent asynchronous refund retry dispatch results from overwriting or contradicting provider-reference evidence already bound to the child refund intent or retry job.

## Changes
- Retry dispatch completion now locks the child refund intent first, then the retry job, matching callback and reconciliation lock ordering.
- Before applying a worker result, the worker compares a non-empty incoming provider reference with both the retry job reference and the child refund intent reference.
- A conflict does not become `submitted` or `dispatch_failed`: the retry job becomes `outcome_unknown`, its lease is cleared, and an append-only `provider_reference_conflict` dispatch event records that manual reconciliation is required.
- Existing provider references are preserved when the worker response omits a reference (`COALESCE`).
- A result arriving after another actor changed the job state remains a `dispatch_result_superseded` event and cannot overwrite the newer state.
- Added contract tests covering conflicting references against both authoritative records. No database migration was required.

## Safety properties
- A late or contradictory worker result cannot replace provider identity evidence.
- A potentially accepted refund is not automatically resent after an ambiguous/conflicting response.
- Lock order is consistent with callback and reconciliation paths to reduce deadlock risk.
- Tenant-scoped transaction boundaries and append-only dispatch history are retained.

## Validation
- Node v22 TypeScript syntax checks: PASS for worker, shared contract and contract test.
- Static integration assertions: PASS (intent-first lock, retry-job lock, conflict against both references, outcome_unknown/manual-review path, reference-preserving COALESCE, superseded-result event, transactional event insert).
- Vitest not run because dependencies are absent.
- PostgreSQL/RLS/rollback/concurrency, provider sandbox, live API and end-to-end tests not run.

## Gap disposition
GAP-102 remains PARTIAL. Provider-specific SDK/contract certification, deployed provider/storage integration and live database/provider/API acceptance remain outstanding. No gap status/count promotion.
