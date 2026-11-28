# P144 — GR-07 Cycle Reconciliation Policy Governance and Repair Approval

## Objective
Introduce controlled, auditable approval for cycle projection repairs. A repair approval is tied to one successful dry-run, its exact findings fingerprint, expected repair count and policy version. A different operator must approve by default.

## Delivered
- Versioned reconciliation policy with configurable two-person approval and bounded approval expiry (5–1,440 minutes; default 30).
- Durable approval request ledger linked to a successful dry-run run ID.
- Stable findings fingerprint excluding volatile run ID/mode and mutation-only counters.
- MFA- and `platform.notifications.delivery.manage`-protected policy update, approval request and approval decision APIs.
- Requester cancellation, independent approver approval/rejection, expiry and policy-change invalidation.
- Append-only approval audit events and immutable approval evidence with guarded state transitions.
- Scheduler refuses apply without a current approved request, database policy gates and environment gate.
- Scheduler executes a fresh dry-run and checks fingerprint, expected repair count and policy version before apply.
- P142 repair worker checks the approved fingerprint again inside its transaction before commit; a mismatch rolls back all repair writes.
- Successful apply consumes the approval; stale findings invalidate it.
- Superadmin policy editor and approval request/approve/reject/cancel table.

## Safety invariants
- Dry-run remains the default; `.env.example` keeps `ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY=false`.
- Apply requires `mode=apply`, `apply_enabled=true`, environment gate `true`, an unexpired approval, matching policy version, matching dry-run fingerprint and matching repair count.
- Two-person approval defaults to required; policy may explicitly disable the distinct-operator requirement, but a durable approval is still mandatory.
- Orphan projections and cycle identity collisions are not included in automatic repair count and are not automatically deleted.
- Approval evidence and operations audit are retained; customer notifications are not sent.

## Verification
- P144 approval contract: 12/12 PASS.
- P143 operations and P114–P142 historical regression retained through the P143 verifier.
- Source integration verifier checks migration, API, scheduler, apply worker transaction guard, Superadmin and release registration.
- TypeScript/TSX checks are syntax transpilation only; no full dependency-backed build is claimed.

## Pending final local validation
- PostgreSQL migration 115 apply/rollback.
- Real MFA/permission API tests for policy, request, approve, reject and cancel.
- Scheduler approval consumption, expiry and policy-version invalidation against PostgreSQL.
- Dry-run fingerprint mismatch and race-between-preflight-and-apply rollback fixtures.
- Audit immutability and approval transition trigger tests.
- Full API/Superadmin builds and browser E2E.
- Production scheduler/apply-gate acceptance.

## Gap status
No global gap status promotion. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. GAP-108 remains PARTIAL.
