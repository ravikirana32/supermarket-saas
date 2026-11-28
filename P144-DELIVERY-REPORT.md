# P144 Delivery Report — GR-07 Cycle Reconciliation Policy Governance and Repair Approval

## Baseline
- Cumulative baseline: P143 (`supermarket-saas-P143-GR7-cumulative.zip`).
- All P143 source, migrations, reports, verifiers, runbooks and cumulative archive entries are retained.

## Delivered
- Migration 115 adds policy versioning, configurable two-person approval (enabled by default), bounded approval expiry and a pointer to the active approved apply request.
- Added durable apply approval requests tied to a successful dry-run run ID, stable findings fingerprint, expected repair count, requester and policy version.
- Approval evidence is immutable; guarded state transitions support pending, approved, rejected, cancelled, expired, stale and consumed states.
- Approval lifecycle changes are written to the existing append-only reconciliation operations audit.
- Added MFA- and `platform.notifications.delivery.manage`-protected Superadmin policy update, approval request and approval decision APIs.
- Policy changes increment the version and invalidate outstanding approval requests.
- Superadmin now exposes the policy editor and request/approve/reject/cancel workflow.
- Scheduler refuses apply without the policy and environment gates and a current approved request.
- Before apply, scheduler performs a fresh dry-run and compares findings fingerprint, expected repair count and policy version.
- P142 repair worker independently validates the approval ID, expiry, policy version, active policy pointer and environment gate inside its transaction, then repeats the findings fingerprint and repair-count check immediately before commit. A mismatch rolls back the transaction.
- Successful apply consumes the approval. Findings drift invalidates the approval and is audited.
- Dry-run remains the default; `.env.example` keeps `ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY=false`.

## Apply safety invariants
- A successful dry-run is required; no-op dry-runs cannot create an apply request.
- An approval is mandatory. Two-person approval is the default; self-approval is allowed only if the policy is explicitly changed to disable the distinct-operator requirement.
- Approval is bound to one run, a stable findings fingerprint, expected repair count, expiry and policy version.
- Apply requires `mode='apply'`, `apply_enabled=true`, environment gate `true`, current unexpired approval and matching fresh findings.
- The repair worker repeats the fingerprint check before transaction commit to close the preflight/apply race.
- Orphan projections and identity collisions remain manual-review items and are not automatically deleted.

## Verification
- P144 approval contract: 16/16 PASS.
- P144 source integration: 17/17 PASS.
- P143 operations contract/source integration: 15/15 and 15/15 PASS.
- P142 and P141 contracts: 12/12 and 13/13 PASS.
- P114–P142 historical regression chain passes through the retained P143 verifier.
- Changed API routes and Superadmin TSX transpilation: 2/2 PASS (syntax/transpilation only).
- Scheduler, reconciler, contract helper, P144 probe and verifier Node syntax: 5/5 PASS.
- Root/API package JSON: 2/2 PASS.
- Static release preflight: 111 ordered transactional migrations PASS.
- Documentation check: 185 non-empty Markdown files PASS.

## Not run — final local validation
- PostgreSQL migration 115 apply/rollback.
- Real MFA/permission API tests for policy update, approval request, approve, reject and cancel.
- Scheduler approval consumption, expiry, policy-version invalidation and environment-gate tests against PostgreSQL.
- Dry-run findings drift and race-between-preflight-and-apply rollback fixtures.
- Approval and operations-audit immutability/state-transition tests.
- Full dependency-backed API/Superadmin builds, browser E2E and production scheduler/apply acceptance.

No live database, deployed scheduler, full build, browser or production apply success is claimed by source probes or TypeScript transpilation.

## Gap status
- No global gap status promotion.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
- GAP-108 remains PARTIAL.

## Cumulative package
- Exact archive size, entry counts, retained-entry count, manifest counts, CRC and external SHA-256 are recorded in `P144-VERIFICATION-REPORT.md` after packaging.
