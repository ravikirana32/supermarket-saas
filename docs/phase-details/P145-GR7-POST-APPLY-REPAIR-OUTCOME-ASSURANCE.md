# P145 — GR-07 Post-Apply Verification and Repair Outcome Assurance

## Objective
Ensure a successful approved apply is not treated as complete until a separate read-only reconciliation verifies the resulting projections.

## Lifecycle
1. P144 approval authorizes one exact dry-run fingerprint and repair count.
2. Scheduler executes the approved apply through the existing P142 repair worker.
3. On successful apply, scheduler starts a new read-only reconciliation run.
4. Scheduler compares approved count, actual repaired count and all residual discrepancy classes.
5. Immutable ledger records `verified`, `partial` or `failed`.
6. Partial/failed outcomes set critical operational health and require operator review.
7. Operator may acknowledge, queue a follow-up dry-run, or mark manual repair required. No review action performs an apply.

## Verification rules
`verified` requires exact approved/repaired count equality, zero residual missing/drifted/orphaned/colliding projections and successful post-verification execution. Any residual finding or count mismatch is `partial`; a failed post-verification process is `failed`.

## Security and audit
- Apply remains governed by P144's two-person approval, policy version, expiry, findings fingerprint and database/environment gates.
- Repair outcomes are immutable and cannot be updated, deleted or truncated.
- Operator reviews are append-only, require recent MFA and `platform.notifications.delivery.manage`, and are also recorded in platform audit.
- Follow-up dry-run queueing does not authorize apply.

## Acceptance evidence
- P145 outcome contract 12/12 PASS.
- P145 source integration 16/16 PASS.
- P114–P144 historical regression chain PASS.
- PostgreSQL migration, live scheduler, full build and browser acceptance remain pending final local validation.
- No global gap promotion; 194 IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. GAP-108 remains PARTIAL.
