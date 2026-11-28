# P70 — GR-07 / GAP-102 Refund retry admin workspace

## Objective
Expose the existing tenant-scoped refund retry monitoring and event-history APIs in the Superadmin application, so authorized tenant operators can inspect dispatch state, attempt ceilings, recovery guidance and safe chronological history without creating a second mutation path.

## Implementation
- Added a `Refund retries` workspace tab to `apps/superadmin`.
- Added an optional status filter for the existing `GET /billing/refund-retries` endpoint.
- Displays retry job ID, retry attempt number, retry status, linked refund-intent status, provider dispatch attempts, configured maximum, remaining attempts, exhaustion state, informational recovery action and latest event/time.
- Added per-job history retrieval using `GET /billing/refund-retries/:jobId/events?limit=200`.
- History displays occurrence time, safe event category/summary/type, provider HTTP status and provider reference.
- The screen uses the existing authenticated bearer token and API base URL. It does not accept or submit a tenant ID; tenant isolation and `billing.refund.retry` authorization remain server-enforced.
- The workspace is read-only. It does not dispatch, requeue, reconcile, confirm, fail or otherwise mutate refunds. Existing protected APIs remain the only route for those actions.
- Raw provider payloads, exception details and operator notes are not exposed in the UI.
- No backend changes or database migrations were required.

## Validation
- TypeScript/JSX transpilation syntax check: PASS.
- Static UI/API integration assertions: PASS (tab registration, authenticated request helper, list and event endpoints, status filter, attempt/exhaustion/recovery fields, event-history fields, and absence of mutation requests in the new workspace).
- Existing P69 API and tenant security contracts reused; no API behavior changed.
- Superadmin Vite production build and full typecheck: NOT RUN because package dependencies are not present in the supplied cumulative archive.
- Browser/API integration, PostgreSQL/RLS execution, role/permission acceptance and end-to-end tests: NOT RUN.

## Gap status
GAP-102 remains PARTIAL. The tenant-operator read-only workspace is now connected to the existing monitoring/history APIs, but provider-specific certification, deployed PostgreSQL/RLS/concurrency/API acceptance and full runtime/E2E acceptance remain outstanding. No gap status or register count is promoted.

## Register snapshot
194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. Outstanding including deferred: 163 (161 active OPEN + PARTIAL).
