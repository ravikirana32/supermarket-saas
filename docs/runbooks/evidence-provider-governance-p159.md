# Runbook — GR-07 Evidence Provider Governance (P159)

## Governance sequence
1. Submit a complete P157 provider dossier using an authorized `platform_security` or `platform_operations` actor.
2. Record a P158 certification summary. It must include successful health, upload, exact size, retrieval bytes, SHA-256, retrieval size, deletion and repeated deletion checks.
3. Obtain two distinct approvals: one from `platform_security` and one from `platform_operations`. One person cannot approve twice; two people from the same role cannot satisfy both approval domains.
4. A rejection ends the review. A successful two-role approval produces `production_approved` governance state only; it does not activate a production adapter.
5. To rotate credentials, create a new secret in the approved secret manager, pass only its `secret://` reference, and explicitly confirm rotation. Previous approvals are invalidated and a new review is required.
6. Revoke production governance access immediately if a security or operational incident requires it. A reason of at least eight characters is mandatory.

## Commands
- `node backend/api/scripts/evidence-provider-p159-governance-contract-probe.mjs`
- `node backend/api/scripts/verify-p159-evidence-provider-governance.mjs`
- `node scripts/release-preflight.mjs`

## Production limitations
P159 governance state is in-memory only. Do not use it as the sole production approval record. Durable transactional storage, authenticated API routes, Superadmin UI and real secret-manager rotation must be completed before operational rollout. Production remains disabled.
