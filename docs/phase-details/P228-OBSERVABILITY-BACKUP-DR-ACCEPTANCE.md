# P228 — Observability, Backup and Disaster Recovery Acceptance

## Metrics
- Metrics are disabled by default.
- When enabled, a minimum 32-character bearer token is mandatory.
- Only method, static Express route template and status are labels; never tenant IDs, user IDs, order IDs or raw URLs.
- Expose request counters, duration histograms, process uptime and RSS.
- Keep endpoint behind internal network policy and secret rotation.

## Database backup
- pg_dump custom format, no owner/ACL.
- AES-256-GCM with 256-bit key, random 96-bit nonce and authentication tag.
- SHA-256 sidecar detects corruption before decryption.
- Explicit operator approval required.
- Keep backup key separate from backup storage and rotate by key version.

## Restore
- Authenticated decryption must succeed before pg_restore starts.
- Restore only into loopback disposable databases ending _restore, _restore_test, _ci or _test.
- Verify migration ledger and application invariants after restore.
- Never run restore against production through this utility.

## Disaster recovery
- Define RPO/RTO by business criticality and service provider capability.
- Keep off-host encrypted backups and managed PostgreSQL PITR where available.
- Redis state is rebuilt/replayed from durable outbox and database state; never treat transient queue locks as durable records.
- Require periodic restore drills and signed operator evidence.
