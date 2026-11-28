# P208 Runbook — Provider Sandbox Certification and Worker Health

## Migration
Apply P208 after the existing P205/P207 migrations. Validate `evidence_audit_provider_certifications`, `evidence_audit_provider_certification_checks` and `evidence_audit_worker_heartbeats` with the API/worker DB roles. All three tables force tenant RLS; certification and check history are append-only.

## Provider sandbox setup
1. Provision an isolated sandbox bucket/account and a short-lived sandbox-only credential.
2. Configure an HTTPS base URL with no embedded user/password/query/fragment.
3. Ensure the provider implements conditional PUT, version-specific HEAD and DELETE, idempotency, SHA-256/byte metadata, legal-hold metadata and retention metadata.
4. Assign `platform.evidence_audit.provider.read` and `platform.evidence_audit.worker.read` only to approved platform roles.
5. Run `scripts/p208-provider-certification-persistence.mjs` with `EVIDENCE_PROVIDER_SANDBOX_ENABLED=true` and tenant/provider/environment values. The script refuses production-enable configuration.
6. Review every check record. `CERTIFIED` means the HTTP sandbox contract passed; it is not a security approval or permission to use production data.

## Worker health
The P207 worker writes per-tenant heartbeat rows while it scans schedules. Inspect the health endpoint and compare `heartbeatAt` with the configured staleness interval. RUNNING/IDLE does not replace review of the latest immutable integrity run and discrepancy details.

## Incident handling
- Missing/stale heartbeat: verify worker process, DB connectivity, tenant schedule and worker identity.
- DEGRADED heartbeat: inspect last error code and latest integrity run; do not suppress or edit immutable run records.
- Provider metadata mismatch: quarantine the object and do not overwrite.
- Legal hold or retention active: reject deletion; do not bypass via operator retry.
- Sandbox check failure: keep provider status FAILED and production disabled.

## Production gate
Production provider activation requires a separately recorded security approval, approved secret reference, tenant/data residency review, retention/legal-hold validation, and a deployment change outside this sandbox runner. No P208 command enables production.
