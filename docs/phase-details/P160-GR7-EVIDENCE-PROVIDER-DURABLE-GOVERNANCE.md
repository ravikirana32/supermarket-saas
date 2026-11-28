# P160 — GR-07 Evidence Provider Durable Governance

## Objective
Replace P159's in-memory governance reference with a PostgreSQL persistence contract while retaining the provider-neutral boundary and production-disabled posture.

## Delivered
- Provider governance, approval and append-only audit tables.
- Database trigger rejects audit event UPDATE/DELETE.
- Transaction-scoped row locking for approval and revocation operations.
- Approval uniqueness by actor and role within a credential version, enforcing distinct security and operations approvers.
- Hash-linked audit event sequence.
- External `secret://` references only; no credential values or secret resolution.
- Credential-versioned approval records; revocation clears approvals and persists revoked state.
- Repository probe and static source verifier.

## Safety and limitations
- `productionEnabled` remains false in every repository response.
- The repository is an adapter contract and has not been wired to authenticated HTTP routes or Superadmin UI in this phase.
- Migration has not been applied to a live PostgreSQL instance in this environment.
- Credential rotation persistence workflow and audit history UI remain for P161.
- No real evidence provider or secret manager is selected or integrated.
