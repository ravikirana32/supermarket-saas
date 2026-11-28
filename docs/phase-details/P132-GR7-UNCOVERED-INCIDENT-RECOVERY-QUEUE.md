# P132 — GR-07 Uncovered Incident Recovery Queue

## Objective
Make incidents with no eligible on-call responder visible and recoverable by platform operators, without replacing responder ownership or coupling internal incident handling to customer notification dispatch.

## Delivered
- Added a separate recovery owner, claim timestamp, completion timestamp and recovery note to platform worker-health incidents.
- Added append-only recovery claimed, released and completed timeline events.
- Added a partial index for active uncovered incidents that have not completed recovery.
- Exposed a severity-first, oldest-uncovered-first recovery queue with uncovered age and incident age.
- Added MFA- and permission-protected claim, release and completion actions. Claims are row-locked and exclusive; only the recovery owner can release or complete a claim.
- Added uncovered count, completed recovery count and average recovery duration to incident analytics.
- Added a Superadmin recovery queue panel. Completing recovery does not itself resolve the incident; operators separately resolve after service health is restored.

## Lifecycle distinction
`incident_owner_user_id` remains the assigned on-call responder. `recovery_owner_user_id` is the platform operator coordinating remediation after the responder ladder is exhausted. `recovery_completed_at` records completion of operator recovery work, while the existing incident `status` and `resolved_at` continue to represent incident resolution.

## Security and audit
All mutation endpoints require recent MFA and `platform.notifications.delivery.manage`. Claim, release and completion are transactionally row-locked and create append-only incident events plus platform audit events. Customer notification dispatch is not invoked.

## Verification boundary
Source contract and integration probes validate the schema/API/UI contracts. PostgreSQL migration execution, concurrent claim races, live MFA/permission checks, dependency-backed builds and browser E2E remain final local validation items.

## Gap status
No global gap IDs are promoted in P132. GAP-108 remains PARTIAL; the master register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
