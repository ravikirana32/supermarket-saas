# P149 — GR-07 Superadmin Manual Repair Governance Dashboard

## Delivered
- Superadmin manual repair queue loaded from the P148 queue API.
- Status and priority filters, SLA due date and overdue indicator.
- Create repair task, assign/reassign owner, add evidence and advance workflow controls.
- Evidence and append-only task event history views.
- Queue API now returns bounded evidence and event records for visible task IDs.
- Existing discrepancy closure route now checks the most recently linked manual repair task; when one exists, it must be independently verified before closure.
- Dashboard filter and closure policy contract probe.

## Safety and compatibility
- All repair mutations continue to require recent MFA and `platform.notifications.delivery.manage`.
- Read access continues to require `platform.notifications.delivery.read`.
- The closure gate preserves the legacy path for discrepancy cases with no manual repair task; cases with a linked task require status `verified`.
- P145–P148 records and routes remain cumulative.

## Validation boundary
Source-level dashboard and API checks are included. Browser interaction, live MFA/RBAC, PostgreSQL transaction behavior and concurrent closure/repair changes remain pending.
