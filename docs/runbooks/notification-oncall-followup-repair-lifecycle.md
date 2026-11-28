# GR-07 Follow-up Repair Lifecycle Runbook (P146)

## Operator workflow
1. Open Superadmin → Notification on-call recovery progress cycle integrity.
2. Review a partial/failed P145 repair outcome and its immutable approved/repaired counts and residual metrics.
3. Select `request_followup_dry_run` only when another read-only reconciliation is appropriate. The API requires recent MFA and `platform.notifications.delivery.manage`.
4. The API creates an append-only repair review and a durable queue item linked to the apply run and review ID. A second active request for the same apply run is rejected.
5. The scheduler consumes the oldest queued item under its existing PostgreSQL advisory lock. The queue item records the scheduler run ID and moves through processing to completed/failed.
6. Review the follow-up scheduler run and resulting metrics in Superadmin. This request cannot authorize apply; a later apply still requires the independent P144 two-person approval workflow and unchanged findings fingerprint.
7. Review discrepancy cases opened from residual missing, drifted, orphaned and identity-collision counts. Close a case only after the discrepancy has been independently resolved and evidence is recorded in the required closure note.

## Queue states
- `queued`: accepted and awaiting scheduler.
- `processing`: scheduler run has claimed the item.
- `completed`: dry-run scheduler execution completed successfully.
- `failed`: scheduler execution failed; inspect linked run and error code before deciding on another operator-requested follow-up.
- `cancelled`: reserved for a future controlled cancellation workflow.

## Safety
- Never change a follow-up run to apply.
- Never manually mutate or delete immutable P145 repair outcome/review ledgers.
- Do not close discrepancy cases solely because a follow-up dry-run completed; closure requires evidence of remediation.
- If a scheduler process is interrupted while an item is processing, the next scheduler invocation first applies the existing stale-run timeout and then reconciles queue items against terminal scheduler-run states. Succeeded runs become completed; failed/stale runs become failed with an error code and audit event. Inspect the linked run before requesting another follow-up.
- Preserve all audit and closure history.

## Validation commands
`pnpm --dir backend/api test:notification-oncall-p146-followup-lifecycle`
`pnpm --dir backend/api verify:p146-oncall-followup-lifecycle`
`pnpm --dir backend/api verify:p145-oncall-repair-outcomes`
