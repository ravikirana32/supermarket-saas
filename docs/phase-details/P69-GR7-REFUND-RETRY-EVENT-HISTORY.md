# P69 — GR-07 / GAP-102 Refund retry event history

## Objective
Provide operators with a tenant-scoped chronological history for each refund retry job without exposing raw provider payloads or weakening financial-state safeguards.

## Implementation
- Added `listRefundRetryJobEvents(tenantId, jobId, limit)` to the refund recovery service.
- The service joins the retry job to its child refund intent under the tenant ID, returns `REFUND_RETRY_JOB_NOT_FOUND` for missing/cross-tenant IDs, and reads the latest bounded event window (1–200, default 100) from the existing append-only dispatch event table. Results are returned oldest-to-newest within the selected window.
- Added `GET /billing/refund-retries/:jobId/events?limit=100`, guarded by the existing `billing.refund.retry` permission. No recent-MFA requirement is added because this is a read-only view; mutation endpoints retain their existing MFA checks.
- Event projections include ID, event type, category, safe summary, occurrence time, HTTP status and provider reference. Raw `detail` is deliberately omitted: existing detail values can contain provider exception/response text or operator-entered notes. Unknown event types receive a generic system summary.
- Explicitly distinguishes provider acceptance from financial refund confirmation. The endpoint cannot mutate retry jobs, refund intents, journals or event rows.
- Reuses the existing append-only trigger and forced tenant RLS migration from P44/P45. No schema migration was added.

## Validation
- Node v22 TypeScript syntax checks: PASS for the modified contract, contract tests, service and routes.
- Runtime event projection assertions: PASS (event categorization, unknown-event fallback, no raw detail projection, acceptance/financial-confirmation distinction).
- Static integration assertions: PASS (route permission, UUID/limit validation, tenant ownership join, bounded latest-event query, chronological output, no detail/payload field, no write SQL, existing append-only/RLS policy).
- ZIP integrity and SHA-256: PASS; all P68 files retained.
- Vitest: NOT RUN; dependencies are absent from the supplied cumulative archive.
- PostgreSQL/RLS/query execution, API integration, concurrency and provider sandbox/E2E: NOT RUN.

## Gap status
GAP-102 remains PARTIAL. Native provider certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance remain outstanding. No status/count promotion.

## Register snapshot
194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
