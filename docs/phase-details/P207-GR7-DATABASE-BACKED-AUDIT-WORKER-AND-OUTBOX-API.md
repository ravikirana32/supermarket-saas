# P207 — GR-07 Database-backed Audit Integrity Worker and Outbox Operations API

## Objective
Wire the P205 durable audit foundation into database-backed scheduled verification and authenticated operational APIs.

## Delivered
- PostgreSQL worker enumerates active tenants, claims due schedule rows per tenant using `FOR UPDATE SKIP LOCKED` and database-time leases, and renews leases during long chain scans.
- Full audit chains are scanned using sequence keyset pagination inside a repeatable-read, read-only snapshot. The verifier recomputes canonical event hashes, sequence order, previous-hash links and persisted head parity.
- Immutable integrity run and discrepancy evidence is written in a separate tenant transaction. Worker failures are recorded with a generic code; detailed database exceptions are not returned in logs.
- Existing schedules are seeded and future active tenants receive a schedule through a tenant lifecycle trigger.
- Authenticated platform API endpoints expose recent integrity runs, outbox aggregate metrics and redacted dead-letter rows.
- Dead-letter requeue requires persisted platform permission and recent MFA; the operation is tenant scoped, command-idempotent and atomically appends an audit event while requeueing the original outbox row.
- Provider handoff evaluator records required capabilities but does not connect or certify a provider.

## Runtime commands
After migration review and application:

```bash
cd backend/api
AUDIT_INTEGRITY_WORKER_ENABLED=true node scripts/audit-integrity-p207-worker.mjs
```

The worker is disabled unless the explicit start variable is true. Other controls: `AUDIT_INTEGRITY_POLL_MS`, `AUDIT_INTEGRITY_TENANT_BATCH`, `AUDIT_INTEGRITY_PAGE_SIZE` and `AUDIT_INTEGRITY_LEASE_SECONDS`.

## API endpoints
- `GET /api/platform/evidence/audit-integrity?tenantId=<uuid>&limit=25`
- `GET /api/platform/evidence/audit-outbox?tenantId=<uuid>`
- `GET /api/platform/evidence/audit-outbox/dead-letters?tenantId=<uuid>&limit=25`
- `POST /api/platform/evidence/audit-outbox/:outboxId/requeue` with `{ tenantId, commandId, reason }` and recent MFA.

All routes require authentication and persisted platform permissions. Migration seeds catalogue permissions; it does not assign permissions to any role.

## Acceptance boundaries
PostgreSQL migration/RLS, concurrent workers, live API requests and object-provider sandbox validation were not executed. Readiness remains BLOCKED.
