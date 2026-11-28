# P161 — GR-07 Evidence Provider Governance Operations

## Scope
Authenticated platform governance API, dual-control approval operations, credential rotation lifecycle and Superadmin operational UI.

## Endpoints
- `GET /api/platform/evidence-providers/governance`
- `GET /api/platform/evidence-providers/governance/:providerCode/audit`
- `POST /api/platform/evidence-providers/governance`
- `POST /api/platform/evidence-providers/governance/:providerCode/sandbox-certification`
- `POST /api/platform/evidence-providers/governance/:providerCode/approval`
- `POST /api/platform/evidence-providers/governance/:providerCode/credential-rotation`
- `POST /api/platform/evidence-providers/governance/:providerCode/revoke`

All routes inherit `requireAuth`. Reads require the persisted governance read permission. Mutations require recent MFA and their persisted platform permission. Mutation actors must hold the dedicated `platform_security` or `platform_operations` platform role. A generic superadmin role is not an approval actor.

## Governance controls
- Two distinct actors and role domains are required for approval.
- Row locks serialize approval, rotation and revocation transitions.
- Credential rotation accepts only opaque `secret://` references, stores reference fingerprints in history, increments credential version and clears prior approvals.
- Audit events are append-only and linked by previous-event hash.
- Production remains disabled.

## Limitations
The sandbox certificate endpoint records a supplied digest and a boolean attestation; it does not itself contact or independently validate a real provider. Migration application, runtime MFA/RBAC, browser E2E and actual provider integration remain deployment validation work.
