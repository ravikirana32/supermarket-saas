# P505 — Evidence submission identity-bound manual retry

## Delivered
- Added an explicit retry route for one failed provider evidence submission.
- Retry reuses the existing submission service but requires the current evidence set to resolve to the exact stored submission ID; changed evidence cannot be mistaken for a retry of the old record.
- The UI enables row-level retry only when status is failed, attempts are below ten and next-attempt time has elapsed.
- The service still enforces the due-time and attempt-limit guard under the existing tenant transaction.
- Recent MFA and provider evidence submit permission are required. Ambiguous/in-progress submissions remain reconciliation-only.

## Validation
- UI/API regression contracts authored, not executed.
- PostgreSQL/RLS/concurrency, provider sandbox, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-102 remains PARTIAL.
