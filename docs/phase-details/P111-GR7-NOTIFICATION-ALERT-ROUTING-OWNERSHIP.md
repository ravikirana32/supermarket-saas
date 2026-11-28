# P111 — GR-07 Notification Alert Routing & Escalation Ownership

## Objective
Provide auditable operator ownership for notification SLA alerts, with severity-based team routing and controlled handover.

## Delivered
- Migration 092 adds tenant-RLS-protected severity routing rules (`warning` / `critical`) mapped to platform roles, plus assignment role/actor/time metadata on alert workflows.
- Routing roles are accepted only when they hold `platform.notifications.delivery.manage`; routing configuration requires recent MFA and the same permission.
- Manual assignment validates that the target operator is active and holds alert-management permission. Assignment of resolved alerts is rejected; an authorized operator may take ownership of an alert.
- Assignment, reassignment and explicit handover are recorded in append-only workflow history and platform audit events.
- Escalation worker routes an unowned alert to an active, authorized member of the configured severity role. Existing owners are preserved. Routing is bounded by the existing escalation policy and uses the existing row-lock/`SKIP LOCKED` claim.
- Superadmin includes a severity routing editor, manual assign/handover action, and all/unassigned/overdue queue filters. Alert list exposes assignment metadata.

## Safety boundaries
- Routing changes operator queue ownership only. It does not send email/SMS, retry notification outbox records, or alter provider delivery outcomes.
- If no eligible active role member exists, escalation remains visible and unassigned; no arbitrary user is selected.
- Tenant policy rows are protected by forced RLS; all API mutations require recent MFA and explicit permission.
- No global gap status is promoted by source-level checks.

## Commands
- `pnpm test:notification-alert-routing-contract`
- `pnpm verify:p111-notification-alert-routing`
- Existing worker: `pnpm notifications:alert-escalation-worker` (after migrations 091 and 092 are applied).

## Deferred acceptance
Migration 092 apply/rollback, forced-RLS/cross-tenant checks, role membership mutation races, concurrent escalation routing, scheduler execution, full dependency-backed builds, Superadmin browser acceptance and end-to-end alert operations remain deferred to final local validation.
