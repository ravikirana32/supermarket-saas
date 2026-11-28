# P59 — GR7-11 Refund Recovery Reconciliation Hardening

## Objective
Prevent stale or conflicting provider evidence from silently changing refund retry state.

## Changes
- Reconciliation finalization now locks the child refund intent before the retry job, matching callback lock ordering.
- After the provider status request completes, both records are re-read under lock. The refund intent must still be pending and the retry job must still be `outcome_unknown`.
- If the provider returns a non-empty reference different from an already-recorded refund/retry reference, the retry job remains `outcome_unknown`; an append-only `provider_reference_conflict` event is recorded and manual review is flagged.
- Authenticated refund callbacks reject conflicting provider references instead of overwriting previously recorded evidence.
- Added a shared reference-conflict contract and unit tests. No migration was required.

## Validation
- TypeScript syntax checks and direct runtime contract probes are recorded in the P59 delivery report.
- Vitest was not run because project dependencies are not installed in this extracted archive.
- PostgreSQL/RLS/rollback/concurrency, provider sandbox and full API E2E were not run.

## Gap status
GAP-102 remains PARTIAL. Provider-specific contract certification and live runtime acceptance remain outstanding. The gap register counts are unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).
