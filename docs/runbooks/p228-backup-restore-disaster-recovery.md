# P228 Backup, Restore and Disaster Recovery Runbook

## Backup requirements
- Use PostgreSQL custom-format dumps, excluding owner/ACL to support controlled restore.
- Encrypt every backup with AES-256-GCM using a 32-byte key from the approved secret manager.
- Store a SHA-256 sidecar, restrictive file permissions and a separate encrypted off-host copy.
- Do not print connection strings, passwords, encryption keys or customer data.
- Set BACKUP_APPROVED=true explicitly. The script never runs automatically against a live database.

## Restore requirements
- Set RESTORE_APPROVED=true explicitly.
- Restore script accepts only loopback databases whose names end in _restore, _restore_test, _ci or _test.
- It verifies SHA-256 before decrypting and GCM authentication before invoking pg_restore.
- Restore is destructive to the target database objects. Use a fresh disposable target only.
- Verify schema migration ledger, tenant RLS, row counts, critical foreign keys and application readiness after restore.

## Recovery objectives
Service owners must define RPO/RTO per tenant and workload. Suggested starting targets for planning (not commitments): RPO <= 15 minutes for payment/order ledgers with WAL/PITR, RTO <= 4 hours for a full tenant restore. Validate against managed PostgreSQL capabilities and cost.

## Redis
Redis is a cache/queue dependency, not the system of record. Enable AOF, define persistence and retention, and document queue recovery/replay from durable PostgreSQL outbox records. Do not restore stale transient locks or ephemeral worker leases.

## Evidence
Record backup ID, source environment identifier, commit, PostgreSQL version, checksum, encryption key version (never key), restore target, duration, verification report and operator. Store artifacts encrypted and restrict access.
