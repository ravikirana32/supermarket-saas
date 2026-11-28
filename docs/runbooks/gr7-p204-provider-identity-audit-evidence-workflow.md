# P204 runbook — provider, identity, audit and evidence workflow

## Configure a provider adapter
Implement the P204 adapter methods: `health`, `put`, `getMetadata`, `openReadStream`, and `deleteOrTombstone`. The provider must supply immutable version identifiers and preserve the submitted SHA-256 and byte count. Configure encryption at rest, TLS, least privilege, retention, legal hold, private access and audited reads/writes. Do not treat a successful source contract test as provider certification.

## Connect identity
Pass only claims from trusted upstream middleware that has already verified the JWT signature. Configure issuer and audience, expiry, active account, tenant binding and server-side permission resolution. Reject missing claims and unknown permissions. Do not forward raw bearer tokens into audit details.

## Durable audit implementation
Persist audit events in a transactionally append-only store. Serialize sequence allocation, hash calculation and insert in one database transaction. Add a privileged tamper-evidence check, immutable retention/backup controls, access logging and alerting. The P204 in-memory ledger is a reference contract only.

## Evidence workflow
1. Validate tenant and actor before upload.
2. Store bytes using immutable create semantics and retain provider version ID, digest, size and media type.
3. Create evidence record and append upload audit event atomically in the production implementation.
4. Use expected record version for each lifecycle transition; supply a reason and unique request ID.
5. Enforce submitter/reviewer/approver separation and tenant scope server-side.
6. Reconcile provider metadata, review age, audit linkage and lifecycle state.
7. Keep missing/mismatched objects in a blocked/manual-review state; never auto-approve or silently replace immutable versions.

## Required acceptance evidence
- Provider conformance run and security capability evidence.
- Identity signature-validation and permission/tenant isolation tests.
- Durable audit append-only, tamper, concurrency and recovery tests.
- Database transaction/idempotency and concurrent version-conflict tests.
- Real evidence upload/download/retention/legal-hold/tombstone test evidence.
- Owner approval and production operational sign-off.

## Safe operation
No credentials are included in this runbook. Do not enable production writes until the provider, identity and durable audit implementations are configured and reviewed.
