# GR-07 P206 Runbook — Audit Integrity and Outbox Operations

## Operating boundary
P206 ships source contracts, schema and deterministic local fault simulation. It does not deploy a scheduler, connect a provider, execute a migration or authorize unattended deletion.

## Scheduled integrity verification
1. Configure a tenant schedule only after migration and RLS review.
2. Claim due tenants with a database-time lease and distributed advisory lock.
3. Read the full tenant audit chain and head from one consistent snapshot. Verify sequence continuity, previous hashes, canonical event hashes and final head.
4. Append an immutable run and discrepancy rows. A missing database observation is NOT_OBSERVED, never HEALTHY.
5. On worker crash, allow the lease to expire and reclaim with a new owner; do not overwrite prior run history.

## Outbox operations
- Scope every query/action to the authenticated tenant and enforce tenant RLS.
- Dashboard payloads are aggregates only; do not expose raw event payloads or provider response bodies.
- Investigate expired worker leases before retrying.
- Dead-letter replay requires identity.audit_outbox.requeue permission, MFA, step-up within ten minutes, an operator reason and a unique command ID.
- Update the outbox row and append AUDIT_OUTBOX_DEAD_LETTER_REQUEUED atomically. Duplicate command IDs must not requeue twice.
- Confirm later delivery using a durable provider receipt; replay itself is not delivery.

## Provider timeout recovery
For timeout-before-write, a HEAD miss permits a conditional retry with the same immutable key/idempotency identity. For timeout-after-write, HEAD must find the exact digest, byte count and version; record success without another PUT. A mismatch is quarantined for manual review.

Run the simulation with:

    node --test scripts/p206-contract.test.mjs

This exercises source contracts only, not a real provider.

## Evidence cleanup governance
1. Request cleanup only for an uncommitted ORPHANED upload intent.
2. A distinct approver with permission, MFA and recent step-up verifies exact provider digest/size, retention and legal hold.
3. A third actor authorizes execution. Re-read evidence-commit state, object version, legal hold and retention at execution time.
4. Block cleanup on any mismatch, expiry or evidence commit.
5. Execute only through an approved provider adapter and append the result event. P206 does not supply the adapter.

## Rollout prerequisites
Review/apply migration 202611280128-gr7-audit-integrity-and-outbox-operations.sql in disposable PostgreSQL. Validate RLS, triggers, worker lease races, transaction rollback and multi-worker behavior. Connect and certify a provider sandbox. Obtain explicit security/operations approval before enabling replay or cleanup.
