# P57 — GR7-11: Refund callback and retry-job integration

## Objective
Close the application-side gap between authenticated refund provider callbacks and the retry-dispatch lifecycle introduced in P44-P56.

## Delivered
- Added `refundRetryStatusAfterProviderCallback` to define explicit callback-to-retry-job state mapping.
- Successful provider refund confirmation synchronizes the linked retry job to `submitted`, records the provider reference, clears its lease/error, and preserves the existing refund journal confirmation flow.
- Definitive provider refund failure synchronizes the linked retry job to `dispatch_failed`, records the provider reference and failure reason, and clears its lease.
- Both updates execute in the same tenant transaction as the refund-intent callback mutation.
- Added append-only `callback_confirmed` / `callback_failed` dispatch history events.
- Exact callback replay re-runs the synchronization to repair retry jobs created before P57, while a persisted callback marker prevents duplicate dispatch-history events.
- Cancelled retry jobs are not reopened by late callbacks; the callback remains recorded as evidence.
- Added contract tests for callback state transitions and cancelled-job handling. No schema migration was required.

## Validation
- Node TypeScript syntax checks: passed for `advanced-service.ts`, `refund-recovery-contract.ts`, `refund-recovery-contract.test.ts`, and `refund-retry-dispatch-worker.ts`.
- Runtime contract probe: passed 10 assertions for confirmation/failure mappings and cancelled-job protection.
- Static integration assertions: passed 8 checks for callback wiring, replay repair, append-only event deduplication, and worker/callback race protection.
- Vitest suite not run because project dependencies are absent from the extracted archive.
- PostgreSQL transaction/RLS/concurrency, signed provider sandbox callbacks, and full API E2E not run.

## Gap status
GAP-102 remains PARTIAL. Application-side callback/retry synchronization is implemented, but provider-specific SDK/contract certification, deployed provider/storage acceptance, and full PostgreSQL/RLS/concurrency/API/E2E runtime acceptance remain outstanding.
