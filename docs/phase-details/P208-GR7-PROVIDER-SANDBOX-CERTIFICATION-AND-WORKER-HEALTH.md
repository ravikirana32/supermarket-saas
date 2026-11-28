# P208 — GR-07 Evidence Provider Sandbox Certification and Worker Health

## Scope
P208 turns the provider capability declaration into an executable HTTP conformance contract, persists hash-bound sandbox certification evidence, and adds worker liveness visibility.

## Provider contract
- Base endpoint must be HTTPS. HTTP is accepted only for an explicit localhost test harness.
- `PUT /v1/objects/{objectKey}` uses `If-None-Match: *`, a caller-generated idempotency key, SHA-256 and content-length headers. A 409/412 is a conflict, never an overwrite.
- `HEAD /v1/objects/{objectKey}?versionId=...` must return digest, byte count, immutable version ID, legal-hold state and retention timestamp.
- `DELETE` must target the exact version and is permitted only after fresh metadata confirms digest, byte count and version parity and confirms no legal hold or active retention.
- Test object key is tenant-prefixed and unique to each certification run.

## Certification evidence
The sandbox runner checks conditional PUT, HEAD metadata, immutable overwrite rejection, retention/legal-hold deletion guards and version-specific deletion. It stores a digest-bound run and append-only individual check records. Certification does not enable production; the migration constrains `production_enabled=false`.

## Worker health
The P207 integrity worker now writes tenant-scoped heartbeat state for RUNNING, IDLE, DEGRADED and failure states. P208 provides a permission-protected read API. Heartbeat freshness is an operational signal only; it does not prove a completed integrity scan.

## Runtime commands
Sandbox certification requires explicit configuration and opt-in:

```bash
EVIDENCE_PROVIDER_SANDBOX_ENABLED=true \
EVIDENCE_PROVIDER_TENANT_ID=<tenant-uuid> \
EVIDENCE_PROVIDER_CODE=<provider-code> \
EVIDENCE_PROVIDER_SANDBOX_URL=https://sandbox-provider.example \
EVIDENCE_PROVIDER_SANDBOX_TOKEN=<sandbox-token> \
DATABASE_URL=<postgres-url> \
node scripts/p208-provider-certification-persistence.mjs
```

Never use a production endpoint or production credential for this command. The runner refuses the production-enable flag.

## APIs
- `GET /api/platform/evidence/provider-certifications?tenantId=<uuid>&limit=25`
- `GET /api/platform/evidence/audit-worker-health?tenantId=<uuid>&staleAfterSeconds=90`

Both require bearer authentication and persisted platform permissions. Migration inserts permission catalogue values but does not grant roles.

## Acceptance boundaries
Local mock-provider contract tests validate HTTP shape and safety behavior. They do not certify S3, Azure Blob, GCS or any other vendor. Live sandbox certification, PostgreSQL RLS, worker health freshness, API permission tests and security review remain outstanding.
