# P204 — GR-07 integration adapter boundaries, audit ledger and evidence workflow

## Delivered source
- `scripts/p204-integration-boundaries-lib.mjs` defines a strict provider adapter boundary. Upload validation rejects unsafe object keys, invalid size/digest/media type and sensitive metadata keys. Writes require immutable create semantics and provider receipt parity.
- Provider health is normalized across availability, encryption, TLS, immutable versioning, least privilege, retention, legal hold, private access and audited I/O. Tombstone requests require actor/reason/version and respect legal hold.
- `AppendOnlyAuditLedger` validates required actor/action/resource/tenant/time/outcome fields, redacts sensitive keys, sequences events and creates a canonical SHA-256 hash chain with a verifier. This is tamper-evident reference logic, not durable storage or WORM.
- Identity boundary denies unverified, expired, inactive, wrong-issuer/audience and cross-tenant claims; permission checks are deny-by-default. Cryptographic JWT signature verification is explicitly an upstream responsibility.
- `EvidenceWorkflow` coordinates immutable upload receipt, tenant-bound lifecycle transitions, request idempotency and optimistic version checks. Upload, submit, review, approve, reject, revoke and supersede are supported through P203 transition policy.
- Reconciliation detects missing provider objects, metadata digest/size mismatch, stale review, unknown lifecycle state and missing audit evidence.

## Security and persistence boundaries
This phase provides reusable source contracts and an in-memory reference workflow. It does not connect a real object store, identity provider, durable audit database, transaction/outbox, or production authorization middleware. The in-memory audit chain can detect accidental/tamper changes to its current sequence only; it does not prevent a privileged operator from rewriting all local memory.

## Verification
- P204 contract tests: 19/19 PASS.
- P204 readiness verifier: 8/8 PASS.
- P198–P203 contract tests and phase verifiers: PASS.
- Node runtime contract tests only. No package install, application build, database, provider, identity, browser or production acceptance was performed.

## Readiness
BLOCKED. No provider, identity integration, durable audit store, real evidence records or owner acceptance evidence is configured. Existing 19 inherited P201 blockers remain; no product gap ID is promoted.
