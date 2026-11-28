# P205 runbook — durable audit and evidence upload recovery

## Apply migration (local validation only)
Review the SQL in `database/migrations/202611280127-gr7-durable-evidence-audit-and-upload-recovery.sql` against the target schema and tenant RLS conventions. Back up the database, apply through the project's approved migration runner, and verify all five tables, indexes, triggers, policies and forced RLS. Do not apply directly to production without an approved change window.

## Audit append transaction
Use one database transaction per event:
```sql
BEGIN;
INSERT INTO identity.evidence_audit_heads(tenant_id)
VALUES ($1) ON CONFLICT (tenant_id) DO NOTHING;

SELECT next_sequence, last_hash
FROM identity.evidence_audit_heads
WHERE tenant_id = $1
FOR UPDATE;
-- Application canonicalizes and hashes event with returned head.
INSERT INTO identity.evidence_audit_events
  (tenant_id,event_id,sequence,previous_hash,event_hash,actor_id,action,
   resource_type,resource_id,occurred_at,outcome,request_id,correlation_id,details)
VALUES (...);
UPDATE identity.evidence_audit_heads
SET next_sequence = $next_sequence, last_hash = $event_hash, updated_at = now()
WHERE tenant_id = $1;
INSERT INTO identity.evidence_audit_delivery_outbox(tenant_id,event_id)
VALUES ($1,$event_id);
COMMIT;
```
The example is a contract illustration, not a ready-to-run parameterized migration script. Set `app.tenant_id` within the same transaction before tenant-scoped operations. Idempotency must be resolved before allocating a sequence; unique constraints are the final race guard.

## Outbox worker
Claim a small batch inside a short transaction with `FOR UPDATE SKIP LOCKED`, set `status='processing'`, `lease_owner`, `lease_expires_at` and increment attempts. Commit before network delivery. On success mark delivered only if the lease owner still matches. On transient failure clear the lease and set `available_at` using capped exponential backoff. Move exhausted items to `dead_letter`. Recover expired leases and alert on repeated dead letters.

## Upload recovery
1. Insert a tenant/request-idempotent upload intent before provider I/O.
2. Mark `UPLOAD_STARTED`, then call provider conditional immutable put.
3. Persist provider version ID, returned digest and size; do not trust object key alone.
4. If outcome is unknown, read metadata for that exact version before retrying.
5. For missing objects retry with `ifAbsent`; for matching uncommitted objects create an orphan review case; for mismatches quarantine and stop.
6. Confirm the evidence reference is committed before marking intent `COMMITTED`.
7. Before tombstone, recheck evidence references, retention and legal hold; record a reconciliation run. A committed evidence object is never automatically deleted.

## Acceptance checklist
- [ ] Migration applied and rollback strategy reviewed in disposable PostgreSQL.
- [ ] Concurrent append test proves no duplicate tenant sequence under parallel writers.
- [ ] Crash injection at every transaction boundary proves event/head/outbox atomicity.
- [ ] Tampered row, removed row, reordered row and divergent head are detected.
- [ ] RLS tests prove cross-tenant isolation for all five tables.
- [ ] Worker lease expiry, competing workers, retry schedule and dead-letter behavior tested.
- [ ] Provider timeout-after-write, timeout-before-write, metadata mismatch and duplicate retry tested.
- [ ] Legal hold and retention prevent cleanup; committed evidence is never tombstoned.
- [ ] Owner/security review and operational alerting approved.

No credentials are stored in this runbook. Source contract tests do not constitute database or provider acceptance.
