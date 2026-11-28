# P72 — GR-07 / GAP-102 refund retry operator outcome handling

## Objective
Make the Superadmin refund retry controls explain expected stale-state, attempt-limit, provider-unavailable and ambiguous-outcome failures safely; preserve operator context after an action; and refresh the event history after successful recovery actions. Do not add financial mutation paths or weaken the existing backend gates.

## Implementation
- Added `apps/superadmin/src/refund-retry-ui-contract.ts` with explicit operator-safe messages for attempt exhaustion, stale requeue eligibility, non-pending refund intents, stale reconciliation snapshots, missing jobs, unavailable/unconfigured provider reconciliation and unknown API errors.
- Added result messaging that distinguishes provider acceptance (`submitted`) from financial refund confirmation, keeps processing/not-found outcomes (`outcome_unknown`) out of the requeue path, and highlights provider-reference conflicts as manual-review cases.
- Updated the Superadmin action flow to retain the selected job, refresh the filtered retry list after success or failure, and fetch the latest append-only event history after a successful action. If the list filter hides the changed job, the selected detail remains available with the returned status.
- Added a manual `Refresh history` control for transient event-history read failures.
- Added contract tests for exhausted attempts, ambiguous outcomes, provider acceptance separation, reference conflicts and unknown API errors.
- Reused the P69/P70/P71 endpoints and authorization. No backend mutation, API route, database schema or migration was added.

## Validation
- P71 supplied SHA-256 verified before extraction/editing; ZIP integrity PASS; 590 files retained as baseline.
- Superadmin `main.tsx` TypeScript/JSX transpilation syntax: PASS.
- Node built-in UI contract tests: PASS (8/8).
- Static UI/API/error-handling/privacy assertions: recorded in P72 verification report.
- Dependency-backed Superadmin typecheck/build and the backend Vitest suite are not claimed; app dependencies are not installed in this supplied workspace. The new UI contract tests run with Node built-in `node:test`.
- Browser/API integration, PostgreSQL/RLS/rollback/concurrency and provider sandbox/E2E are not run.

## Gap status
GAP-102 remains PARTIAL. P72 improves operator feedback and post-action visibility only; provider-specific SDK/contract certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance remain outstanding. No gap status or count is promoted.

## Register snapshot
194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. Outstanding including deferred: 163 (161 active OPEN + PARTIAL).
