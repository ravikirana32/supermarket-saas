# P205 — GR-07 durable audit persistence and evidence upload recovery

## Delivered database design
Migration `202611280127-gr7-durable-evidence-audit-and-upload-recovery.sql` adds:
- `identity.evidence_audit_heads`: one serialized sequence/hash head per tenant.
- `identity.evidence_audit_events`: append-only event rows with tenant-scoped event/request idempotency, sequence, previous hash, event hash, actor/action/resource/time/outcome and redacted details.
- `identity.evidence_audit_delivery_outbox`: transactional delivery intent with retry count, availability time, worker lease, terminal dead-letter state and source-event FK.
- `identity.evidence_upload_intents`: durable pre-provider-I/O reservation, expected digest/size, provider version receipt, status and idempotency.
- `identity.evidence_upload_reconciliation_runs`: append-only recovery decision history including provider metadata and retention/legal-hold observations.

All five tenant tables enable and force row-level security using `app.tenant_id`. Audit event and upload reconciliation rows reject UPDATE and DELETE. The database migration is source-delivered only; it has not been applied to PostgreSQL.

## Durable audit transaction contract
`assertDurableAuditStore` requires a transaction adapter. The adapter must:
1. Start a database transaction and lock the tenant's `evidence_audit_heads` row (`SELECT ... FOR UPDATE`, inserting the GENESIS head if absent).
2. Resolve an existing tenant-scoped request idempotency key before allocating a sequence.
3. Calculate the canonical event digest in application code and insert the immutable event row.
4. Update the head sequence/hash and enqueue its delivery row in the same transaction.
5. Commit once; on any failure roll back all four effects.

The hash chain detects row mutation, reordering, missing sequence and head divergence. It is tamper-evident, not a substitute for external immutable backups, signing keys, WORM retention or independent audit export.

## Outbox delivery contract
Workers should claim due rows in short transactions using `FOR UPDATE SKIP LOCKED`, increment attempts and set a bounded lease. Delivery occurs outside the claim transaction. Completion/failure must match the lease owner. Expired leases can be reclaimed. Retries use capped exponential backoff and stop at `max_attempts`, after which rows enter dead-letter review. Delivery is at-least-once; downstream consumers must deduplicate by tenant/event ID.

## Upload recovery contract
- Persist an upload intent before provider I/O.
- Use conditional immutable put and persist the exact provider version ID, SHA-256 and byte count.
- If provider response is ambiguous, query the exact object version before retrying.
- Missing object permits a conditional retry; matching object without a committed evidence reference becomes an orphan requiring review; digest/size mismatch is quarantined and never overwritten.
- Never tombstone an object referenced by committed evidence. Retention and legal hold must be checked immediately before any cleanup. Cleanup requires a reconciliation ID and durable decision record.
- Failed DB commit after provider success must be reconciled from the durable intent rather than silently re-uploading or deleting.

## Source modules and verification
- `scripts/p205-durable-audit-recovery-lib.mjs`: canonical audit envelope, durable store adapter contract, hash-chain verifier, upload recovery classifier, intent transitions, outbox lease/retry transitions and operational report.
- `scripts/p205-contract.test.mjs`: source contracts and SQL migration static checks.
- `scripts/verify-p205-durable-audit-recovery.mjs`: fail-closed operational evidence verifier.

P205 contract tests: 32/32 PASS. P205 verifier: 8/8 PASS. Database, concurrency, provider failure injection and worker runtime acceptance remain unexecuted.
