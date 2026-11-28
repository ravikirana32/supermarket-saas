# P219 Provider Operational Readiness Runbook

Readiness endpoint:
`GET /api/platform/evidence/providers/:providerCode/readiness?tenantId=<tenant-uuid>`

Requires platform permission `platform.evidence_audit.provider.readiness.read`.

Interpretation:
- BLOCKED: provider is inactive/uncertified, circuit is OPEN, or production policy is violated.
- DEGRADED: worker heartbeat stale/missing, high/critical incidents open, or recent provider operation failures exist.
- SANDBOX_READY: current certification, active registry, closed circuit, healthy worker heartbeat and no blocking incidents/failures.

This endpoint never declares production readiness. P208 explicitly keeps production_enabled=false. Production launch requires separate security, compliance, provider contract, data protection and operational approvals.
