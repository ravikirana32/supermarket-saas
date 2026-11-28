# P147 — GR-07 Repair Outcome Verification Hardening

## Objective
Make post-apply verification attempts durable, inspectable, retry-safe and evidence-backed while preserving P144 two-person approval, P145 immutable repair outcomes and P146 follow-up dry-run governance.

## Delivered at source level
- Durable verification attempt history tied to the originating apply run, approval request and scheduler run.
- Per-apply attempt numbering and a partial unique index preventing concurrent running attempts.
- Append-only attempt event history for start, completion, failure, interruption and operator retry.
- Verification metric validation: discrepancy and repaired counters must be non-negative safe integers.
- Deterministic SHA-256 digest of normalized verification evidence and stored findings fingerprint.
- Stale scheduler-run detection marks in-flight verification attempts interrupted.
- MFA- and platform-permission-protected retry request for failed/interrupted attempts.
- Scheduler consumes authorized retry requests and launches a new read-only dry-run verification attempt; prior attempt rows remain intact.
- If a prior interrupted attempt did not persist an outcome, successful retry can create the missing immutable repair outcome; existing outcomes are not overwritten.
- Superadmin exposes attempt history, fingerprints, evidence digest, errors and retry control.

## Safety invariants
1. Verification retries always execute `dry_run`; they never invoke apply.
2. Retry requires a failed/interrupted attempt, enabled scheduler, no active attempt, recent MFA and `platform.notifications.delivery.manage`.
3. Each retry creates a new attempt row; historical attempts are not reset or overwritten.
4. Only one running attempt per apply run is allowed by database uniqueness.
5. Verification counters reject negative, fractional and unsafe integer values.
6. Attempt event history is append-only.
7. Existing P144 approval and P145 repair outcome immutability remain unchanged.
8. No global gap status promotion is made.

## Migration
`202611270118-gr07-notification-oncall-verification-hardening.sql`

## Verification commands
- `pnpm --dir backend/api test:notification-oncall-p147-verification-hardening`
- `pnpm --dir backend/api verify:p147-oncall-verification-hardening`
- `pnpm --dir backend/api verify:p146-oncall-followup-lifecycle`
- `pnpm --dir backend/api verify:p145-oncall-repair-outcomes`
- `pnpm release:preflight`
- `pnpm docs:check`

## Pending runtime acceptance
- PostgreSQL migration 118 apply/rollback, FK/index/trigger/privilege validation.
- Simulated process interruption during post-apply verification and scheduler stale recovery.
- Concurrent retry request and one-running-attempt database race tests.
- Live scheduler read-only retry and missing-outcome recovery.
- API MFA/permission/audit integration and browser E2E.
- Full dependency-backed API/Superadmin build and production acceptance.
