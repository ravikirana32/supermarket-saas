# P209 — GR-07 Provider Governance and Operational Incident Response

## Purpose
Close the operational control gap after P208 sandbox conformance by defining the provider approval, credential-reference lifecycle, revocation and incident-response paths.

## Provider lifecycle
1. Registration requires a current tenant/provider-matched `CERTIFIED` sandbox receipt, HTTPS origin, provider code and secret-manager reference.
2. The provider enters `PENDING_REVIEW`; it is not active and no production endpoint is enabled.
3. A different MFA-authenticated operator approves registration. The pending credential reference becomes active only after that approval.
4. Rotation is staged as a new immutable secret-reference version. A second operator activates the pending version; the prior version is marked `RETIRED`.
5. Revocation clears the active credential pointer, marks pending/active credential records `REVOKED`, and appends a lifecycle event. Secret material is not read, copied, logged or deleted by this API.

Supported reference schemes: `vault://`, `aws-sm://`, `gcp-sm://`, `azure-kv://`. References must not contain whitespace, query strings or embedded secret values. Only the reference is stored; provider tokens are resolved by a separately configured runtime secret manager.

## Operational incidents
The incident detector creates normalized candidates for stale/degraded worker heartbeats, dead-letter volume above the configured threshold, and failed audit-chain runs. Incident summaries deliberately omit outbox payloads and provider response bodies. Repeated observations use idempotency keys and increment occurrence counters while an incident remains active.

Allowed workflow: `OPEN → ACKNOWLEDGED → MITIGATING → RESOLVED → CLOSED`. A direct `ACKNOWLEDGED → RESOLVED` transition is permitted for incidents that need no mitigation step. Every transition requires tenant scope, recent MFA, persisted platform permission, command ID and expected revision.

## APIs
- `GET /api/platform/evidence/providers?tenantId=<uuid>`
- `POST /api/platform/evidence/providers`
- `POST /api/platform/evidence/providers/:providerCode/approve`
- `POST /api/platform/evidence/providers/:providerCode/rotations`
- `POST /api/platform/evidence/providers/:providerCode/rotations/activate`
- `POST /api/platform/evidence/providers/:providerCode/revoke`
- `GET /api/platform/evidence/provider-incidents?tenantId=<uuid>`
- `POST /api/platform/evidence/provider-incidents`
- `POST /api/platform/evidence/provider-incidents/evaluate` — evaluates tenant worker heartbeats, dead-letter queue and recent integrity runs, then records idempotent incidents
- `POST /api/platform/evidence/provider-incidents/:incidentId/transition`

Mutations require recent MFA and the corresponding persisted permission. The migration adds permission catalogue entries but does not assign them to roles.

## Data protection
- Tenant RLS is enabled and forced on provider registry, credential references, lifecycle events, incident records and incident events.
- Lifecycle and incident event tables are append-only.
- Credential reference, provider identity and credential version cannot be replaced after insertion. Only lifecycle status may advance.
- API inventory does not expose secret-manager references. No secret material is stored in the database.

## Acceptance boundary
P209 is source/schema/contract delivered. PostgreSQL, RLS, secret-manager and provider sandbox runtime tests, API permission integration and actual on-call escalation are not run. P209 does not certify a real provider and does not enable production.
