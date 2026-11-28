# GR-07 Verification Attempt Recovery Runbook — P147

## Monitoring
1. Open Superadmin → Notification on-call recovery progress cycle integrity.
2. Review Post-apply verification attempts and evidence.
3. Check status, apply run, approval request, scheduler run, verification run, attempt number, evidence digest and error code.
4. Compare the attempt record with its append-only event history and the immutable P145 repair outcome.

## Retry eligibility
Only `failed` and `interrupted` attempts can be retried. The reconciliation scheduler must be enabled and no other attempt for the same apply run may be running. Retry requires recent MFA and `platform.notifications.delivery.manage`.

## Requesting a retry
1. Select the failed/interrupted attempt UUID in Superadmin.
2. Provide an evidence-based reason of at least 8 characters.
3. Submit `Request read-only verification retry`.
4. The API records retry request time/operator and append-only audit event. It does not execute work in the web process.
5. The scheduler consumes the request and creates a new attempt number. The prior attempt remains unchanged.
6. The scheduler executes `dry_run` only, stores the verification run, normalized metrics, findings fingerprint and SHA-256 evidence digest, then records completion/failure.
7. Refresh Superadmin and inspect the new attempt.

## Evidence integrity
- Counters missing, drifted, orphaned, identity collisions and repaired must be non-negative safe integers.
- Evidence digest is SHA-256 over normalized event/run identity and counters.
- A failed evidence validation is recorded as `POST_VERIFY_METRICS_INVALID`; do not manually edit the attempt.
- An existing repair outcome is never overwritten by a retry. A retry can fill a missing outcome only when no immutable outcome row exists.

## Interruption handling
The next scheduler invocation marks attempts whose parent scheduler run became stale as `interrupted`. An authorized operator may then request a retry. Inspect the original scheduler run and apply outcome before retrying. The retry is a read-only dry-run and cannot reapply repairs.

## Commands
`pnpm --dir backend/api test:notification-oncall-p147-verification-hardening`
`pnpm --dir backend/api verify:p147-oncall-verification-hardening`
