# P146 — GR-07 Follow-up Repair Lifecycle

## Objective
Turn P145's operator-requested follow-up dry-run into a durable, deduplicated, observable lifecycle. Preserve P144's two-person approval and P145's immutable outcome ledger. A follow-up request is strictly read-only and cannot authorize or execute apply.

## Delivered
- Durable follow-up queue linked to the originating apply run, operator review and eventual scheduler run.
- One active queued/processing follow-up per apply outcome, enforced by a partial unique index and transactional API guard.
- Queue lifecycle: queued → processing → completed/failed; cancellation is represented in the schema for controlled future administration.
- Scheduler consumes queued work under the existing advisory lock and executes the existing dry-run path.
- Scheduler records start/completion/failure audit events and correlates the queue item to the scheduler run.\n- On restart, terminal scheduler runs are reconciled back into processing queue items; stale/failed runs fail the queue item, succeeded runs complete it.
- Residual missing, drifted, orphaned and identity-collision counts open discrepancy cases linked to the immutable repair outcome and verification run.
- MFA- and platform-permission-protected evidence-based discrepancy closure with append-only closure events and platform audit.
- Superadmin monitoring for queue history, discrepancy cases and closure history.
- Contract probe and source integration verifier.

## Safety invariants
1. Follow-up queue trigger never changes the run mode to apply.
2. P144 approval is still mandatory for apply; follow-up does not create or reuse apply approval.
3. Verified outcomes cannot request recovery follow-up.
4. Duplicate active follow-ups for the same apply run are rejected.
5. Discrepancy closure requires a note of 8–500 characters and an authorized operator.
6. Outcome ledger remains immutable; closure is a separate case lifecycle with append-only evidence.
7. No global gap status is promoted by this phase.

## Migration
`202611270117-gr07-notification-oncall-followup-lifecycle.sql`

## Verification
Run:
- `pnpm --dir backend/api test:notification-oncall-p146-followup-lifecycle`
- `pnpm --dir backend/api verify:p146-oncall-followup-lifecycle`
- `pnpm --dir backend/api verify:p145-oncall-repair-outcomes`
- `pnpm release:preflight`
- `pnpm docs:check`

## Pending runtime acceptance
- PostgreSQL migration 117 apply/rollback and constraints/triggers.
- API integration for queue duplicate conflicts, MFA, platform permissions and audit.
- Scheduler consumes queued requests, survives process restart and records terminal queue state.
- Full API/Superadmin dependency-backed build and browser E2E.
