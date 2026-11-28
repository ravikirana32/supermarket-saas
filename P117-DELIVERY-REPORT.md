# P117 Delivery Report — GR-07 Capacity-Aware On-call Routing

## Baseline
- Cumulative source baseline: P116 (`supermarket-saas-P116-GR7-cumulative.zip`).
- P116 archive contents and prior implementation are retained in the cumulative package.

## Delivered
- Added migration `202611260097-gr07-notification-oncall-capacity-routing.sql` with tenant-scoped per-team capacity policies, bounded open-alert limits (1–100), forced RLS and a disable-not-delete guard.
- Added deterministic capacity/utilization helpers and a seven-case contract probe.
- Added tenant-scoped Superadmin GET/PUT capacity-policy APIs. Updates require recent MFA and `platform.notifications.delivery.manage`, and create an audit event.
- Automatic shift-expiry handover and acknowledgement-timeout re-escalation now calculate each eligible operator's current unresolved-alert workload, apply the team capacity policy (default five), and select the least-loaded operator below capacity.
- Added user-row locking with `SKIP LOCKED` during candidate selection to reduce concurrent over-assignment.
- Added routing decision evidence containing pre-assignment workload, capacity, utilization and selection strategy. If no eligible capacity exists, deterministic uncovered/capacity-blocked events are recorded.
- Superadmin now displays workload utilization and supports per-team capacity policy configuration.
- Existing manual assignment protection and no-customer-dispatch behavior remain intact.

## Routing rules
- Candidate must be active, belong to the on-call team role and hold `platform.notifications.delivery.manage`.
- Operators at or above capacity are excluded from automatic handover/re-escalation.
- Candidate ordering: lowest workload ratio, then lowest open-alert count, then deterministic primary/backup and user-ID tie-breaks.
- A missing/disabled team policy uses capacity five. An enabled policy is bounded to 1–100 open alerts.
- If all eligible candidates are unavailable or at capacity, ownership is not silently overloaded; uncovered evidence remains for operator recovery.
- The workers only update internal alert ownership and workflow evidence. They do not create notification outbox records, retry customer messages or send operator notifications.

## Verification
- P117 capacity contract: 7/7 PASS.
- P117 source integration: 13/13 PASS.
- P116 analytics regression: contract 16/16, source integration 20/20 PASS.
- P115 handover acknowledgement regression: contract 14/14, source integration 18/18 PASS.
- P114 automatic handover regression: contract 11/11, source integration 15/15 PASS.
- Changed TS/TSX transpilation: 3/3 PASS (platform routes, capacity contract, Superadmin main).
- Node syntax checks, root/API package JSON parse and documentation checks: PASS.
- PostgreSQL migration execution/rollback, forced-RLS/cross-tenant, concurrency/capacity-boundary, full dependency-backed build and browser/E2E remain deferred to the final local validation window.

## Gap status
- No global gap status promotion.
- GAP-108 remains PARTIAL.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## Cumulative package
- Archive, manifest retention, CRC and SHA-256 details are in `P117-VERIFICATION-REPORT.md`.
