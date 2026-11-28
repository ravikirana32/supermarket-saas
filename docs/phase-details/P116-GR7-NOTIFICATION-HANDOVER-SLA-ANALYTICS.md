# P116 — GR-07 Notification Handover SLA Analytics & Operator Continuity

## Objective
Provide tenant-scoped operational reporting for the P115 on-call handover acknowledgement workflow without changing handover ownership, acknowledgement state, escalation, or notification delivery behavior.

## Delivered
- Read-only `GET /platform/notifications/alerts/on-call-handover-analytics` endpoint guarded by `platform.notifications.delivery.read`.
- Date-range filtering by handover creation date, with valid ISO calendar dates and a maximum 366-calendar-day inclusive explicit range; both date boundaries must be supplied together.
- Tenant context is set inside the database transaction before reading receipt and receipt-event tables.
- Summary metrics: total, accepted, rejected, pending, overdue pending, superseded, accepted within SLA, accepted after SLA, response rate, accepted SLA rate, average acceptance seconds and P95 acceptance seconds.
- Daily handover trend, operator-level acknowledgement performance, team-role reliability, pending-ageing buckets and receipt event distribution.
- Bounded receipt export dataset (maximum 1,000 rows) returned by the API for operational traceability.
- Superadmin date filters, KPI cards, ageing summary, daily trend, operator/team tables and CSV export for summary/daily/operator/team aggregates.
- Pure contract helpers guard date ranges and calculate bounded percentage metrics.

## Metric definitions
- Reporting window is based on `receipt.created_at`; it is not the response date window.
- Response rate = accepted plus rejected receipts divided by all receipts in the reporting window. Superseded and pending receipts remain in the denominator.
- Accepted SLA rate = accepted receipts with `responded_at <= ack_due_at` divided by all accepted receipts.
- Average/P95 acknowledgement duration = `responded_at - created_at` for accepted receipts only.
- Pending ageing is a live snapshot at query time, scoped to receipts created within the selected reporting window, not a historical daily snapshot.
- Daily trend groups by the database date of receipt creation. The API does not infer missing zero-count dates. Its overdue count is the current overdue state among receipts created on that date, not a historical end-of-day snapshot.
- Operator/team grouping uses the incoming operator and team role stored on the receipt.

## Safety and limitations
- Analytics is read-only; no handover, assignment, acknowledgement, escalation, customer message or retry is triggered.
- Queries are tenant-filtered and set `app.tenant_id` before accessing tenant-RLS tables.
- CSV contains aggregate summary, daily, operator and team metrics; it does not include response notes or customer notification destinations/payloads.
- PostgreSQL execution, query-plan/performance review, RLS/cross-tenant tests, timezone/database-date acceptance, and Superadmin browser E2E remain deferred to final local validation.
