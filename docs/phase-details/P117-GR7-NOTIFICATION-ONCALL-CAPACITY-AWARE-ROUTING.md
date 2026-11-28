# P117 — GR-07 Notification Capacity-Aware On-call Routing

## Objective
Balance automatic notification-alert handovers across eligible on-call operators while enforcing tenant/team workload limits. Preserve manual ownership and never dispatch customer notifications as part of operator routing.

## Delivered source changes
- Added migration `202611260097-gr07-notification-oncall-capacity-routing.sql` with tenant-scoped `identity.notification_alert_oncall_capacity_policies`, per-team maximum open alert limits (1–100), enabled flag, update actor/timestamp, forced RLS and a no-delete guard.
- Added deterministic capacity helpers for utilization, available slots, overload state and least-loaded candidate selection.
- Added read API `GET /platform/notifications/alerts/on-call-capacity-policy` and MFA/permission-gated update API `PUT /platform/notifications/alerts/on-call-capacity-policy`.
- Added tenant audit event `platform.notification.oncall_capacity_policy.updated`.
- Automatic shift-expiry handover and acknowledgement-timeout re-escalation now consider current unresolved alert load, team capacity and active role permission. Eligible operators are ranked by utilization ratio, then open count, then deterministic primary/backup and identity tie-breakers.
- Default capacity remains five open alerts per operator/team when no enabled override exists. Capacity policies are tenant/team scoped.
- Worker candidate user rows are locked with `SKIP LOCKED` while selecting to reduce concurrent over-assignment; capacity is still re-evaluated on every run.
- Routing events include the selected operator's pre-assignment open count, configured capacity, utilization and selection strategy. When no eligible operator has capacity, an idempotent uncovered event is recorded instead of silently overloading an operator.
- Superadmin displays operator utilization/capacity and allows authorized administrators to save per-team capacity.

## Routing semantics
- Only active operators with team-role membership and `platform.notifications.delivery.manage` are eligible.
- Existing manual ownership remains protected by the P114/P115 safeguards.
- Resolved alerts are not routed.
- At capacity means `openAlerts >= maxOpenAlerts`; such an operator is excluded from automatic selection.
- If all eligible operators are at capacity or unavailable, the handover remains uncovered for operator recovery. There is no silent capacity override.
- This phase changes internal alert ownership only. It does not create notification-outbox rows, retry customer messages or send operator messages.

## Validation
- Capacity contract probe: 7/7 PASS.
- Source integration assertions: 12/12 PASS.
- P116 analytics contract/source regression: 16/16 and 20/20 PASS.
- P115 acknowledgement contract/source regression: 14/14 and 18/18 PASS.
- P114 handover contract/source regression: 11/11 and 15/15 PASS.
- Worker/probe/verifier Node syntax and root/API package JSON parsing: PASS.
- Changed TypeScript/TSX transpilation is checked in the P117 verification report.

## Deferred acceptance
PostgreSQL migration execution/rollback, forced-RLS/cross-tenant tests, real concurrent workers and capacity-boundary race tests, query-plan review, live operator schedule acceptance, full dependency-backed builds and end-to-end Superadmin/operator browser testing remain deferred to the final local validation window. No database/runtime success is claimed by source probes.
