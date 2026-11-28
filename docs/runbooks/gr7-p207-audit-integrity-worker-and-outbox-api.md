# P207 Operations Runbook — Audit Integrity Worker and Outbox API

## Before enabling
1. Apply P205 migration `202611280127-gr7-durable-evidence-audit-and-upload-recovery.sql`.
2. Apply P207 migration `202611280129-gr7-p207-database-backed-audit-worker-and-operations.sql`. P207 creates/extends its schedule table and is bootstrappable directly from P205.
3. Validate forced RLS on schedules, runs, discrepancies and outbox operation rows using two tenants and a non-owner application DB role.
4. Assign platform permissions through the existing RBAC workflow:
   - `platform.evidence_audit.integrity.read`
   - `platform.evidence_audit.outbox.read`
   - `platform.evidence_audit.outbox.requeue`
5. Keep DB credentials in deployment secret configuration, never source control.

## Start the worker
From the repository root:

```bash
cd backend/api
AUDIT_INTEGRITY_WORKER_ENABLED=true node scripts/audit-integrity-p207-worker.mjs
```

The worker is disabled unless the explicit start variable is true. It scans a bounded page of active tenant IDs per tick, rotates a cursor so tenants beyond the first batch are not starved, and uses per-tenant database-time leases.

## Verify status
Use the platform APIs for integrity history, aggregate outbox state, expired worker leases and redacted dead-letter summaries. All requests require bearer authentication and the relevant persisted platform permission. Dead-letter replay also requires recent MFA.

## Dead-letter requeue
1. Confirm the failed delivery is not already delivered or permanently failed.
2. Generate a UUID command ID; reuse only when retrying the same HTTP command after an uncertain response.
3. Supply a reason of at least eight characters.
4. Confirm the operation is tenant scoped and MFA step-up is current.
5. Verify the response contains the audit event ID and requeued state.
6. Check for a later delivered state; requeue itself is not delivery evidence.

The server caps manual requeues at three per outbox row. Duplicate command IDs return the recorded result.

## Provider handoff
Require HTTPS, conditional PUT, HEAD by immutable version, exact SHA-256/length metadata, immutable version identity, idempotency, retention/legal-hold reads and version-specific deletion. Complete declarations are not certification. Production remains disabled until sandbox tests and security approval.

## Recovery
- HEALTHY: full chain and persisted head match.
- DEGRADED: observation incomplete or head missing.
- FAILED: sequence/hash/head mismatch or worker verification failure.
- Do not edit run or discrepancy history; use an approved repair workflow that emits new audit evidence.

PostgreSQL/RLS, worker concurrency, API auth integration and provider sandbox acceptance remain unvalidated.
