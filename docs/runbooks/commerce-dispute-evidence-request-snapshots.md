# Commerce dispute evidence request snapshots (P701)

Provider evidence submissions now persist the exact normalized outbound payload and its SHA-256 digest in the same transaction that claims the idempotency key. The provider call consumes that committed snapshot; later edits to evidence rows cannot silently change the dispatched request.

## Deployment
1. Back up the database and deploy the API code with the migration.
2. Apply `202612050104-commerce-dispute-evidence-request-snapshots.sql` using the normal migration runner.
3. Confirm the shape constraint and immutability trigger exist before enabling submissions.
4. Run `npm run test:p701-dispute-evidence-snapshot` from `backend/api`.

Existing historical submissions intentionally retain NULL snapshots; their request payloads are not reconstructed or fabricated. New snapshots are limited to 256 KiB. Snapshot digest is SHA-256 over the canonical JSON serialization used by the service.

Automatic resend remains disabled. A persisted snapshot alone does not prove provider-side idempotency or lookup-by-idempotency-key support. Unknown outcomes remain manual-review/reconciliation cases until the adapter contract establishes those guarantees.

## Acceptance still required
Run migration/rollback review, PostgreSQL constraint and trigger tests, RLS/tenant isolation checks, API typecheck/build, concurrency/failure-injection tests, and provider sandbox acceptance in the deployment environment. Source contract is authored but not executed in this delivery.
