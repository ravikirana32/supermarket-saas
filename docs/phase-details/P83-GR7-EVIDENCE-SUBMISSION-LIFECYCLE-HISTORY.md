# P83 — GR-07 / GAP-102 evidence submission lifecycle history

## Delivered

- Added a tenant/dispute/submission-scoped, read-only evidence submission event-history API:
  `GET /billing/refund-disputes/:disputeId/evidence/submissions/:submissionId/events?limit=50&offset=0`.
- The route requires `billing.refund.dispute.evidence.submission.read`; the service re-resolves the submission under the active tenant and dispute scope and relies on the existing forced tenant RLS policy.
- The response is an explicit safe projection: event ID/type, fixed summary, bounded operator note, provider submission reference and occurrence timestamp. It does not select or expose raw provider payloads, tokens, object keys or internal exception data.
- Added bounded newest-first pagination with chronological display within each page (`limit` 1–100, `offset` 0–10,000).
- Extended append-only lifecycle recording for controlled retry start, pre-dispatch preparation failure, reconciliation start and reconciliation failure. Existing provider accepted/rejected/pending/not-found/ambiguous events remain recorded.
- Corrected pre-dispatch evidence preparation failures: because no provider request has been sent, the submission is now marked `failed` with a retry-safe audit event instead of being incorrectly marked `outcome_unknown` and blocked awaiting a provider reference.
- Provider lookup failures retain the current submission state and append a reconciliation-failed event. Unknown provider statuses remain `outcome_unknown` and are no longer mislabeled as `not_found`.
- Added a Superadmin per-submission history viewer. The latest submission history loads with dispute details, operators can inspect other submissions and load older pages, and the timeline refreshes after actions.
- Added migration `202611260072-gr07-evidence-submission-event-history.sql` to extend the append-only event-type constraint and add the history access index.

## Validation performed

- Evidence history contract probe: PASS (20 assertions).
- Existing evidence submission contract probe: PASS (33 assertions).
- Existing evidence storage contract probe: PASS (15 assertions).
- Refund provider conformance probe: PASS (84 assertions).
- Local provider HTTP integration harness: PASS (61 assertions).
- Superadmin UI contract tests: PASS (4/4).
- Strict standalone TypeScript compile for the pure history contract: PASS.
- TypeScript transpilation/syntax checks for changed backend and Superadmin files: PASS.
- Full dependency-backed API/Superadmin builds, Vitest, migration execution, PostgreSQL forced-RLS, storage gateway, provider sandbox, browser acceptance and E2E financial validation were not run. Per user instruction, these local/deployed validation activities remain low priority until implementation phases are complete.

## Gap status

GAP-102 remains PARTIAL. The implementation adds complete source-level evidence submission history and retry/reconciliation audit coverage. Remaining work is limited to final local/deployed acceptance: applying migration 072, PostgreSQL/RLS/rollback/concurrency tests, live storage and named provider sandbox/native SDK certification, actual callback delivery and end-to-end dispute/refund financial verification. No status/count promotion is claimed.
