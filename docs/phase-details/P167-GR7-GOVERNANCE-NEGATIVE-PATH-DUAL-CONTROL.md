# P167 — GR-07 Governance Negative-Path & Dual-Control

## Objective
Close the durable repository's missing-provider revocation path and add deterministic regression coverage for governance negative paths before target-environment execution.

## Implementation
The repository now retains the `SELECT ... FOR UPDATE` result and checks that a provider row exists. A missing row raises `EVIDENCE_PROVIDER_NOT_FOUND` before state update, approval deletion or audit insertion. Existing-provider revocation remains one transaction and persists `revoked`, `production_revoked`, approval invalidation and the hash-chained audit event.

The contract probe covers missing provider, no-mutation behavior, existing provider revocation, approval clearing, audit append, sandbox prerequisite, two-role approvals, duplicate actor/role rejection and audit sequence progression.

## Acceptance boundaries
- The probe uses a deterministic adapter; it does not emulate PostgreSQL lock scheduling or isolation.
- Live P162 PostgreSQL integration tests remain required.
- HTTP middleware, MFA token freshness, persisted RBAC, and Superadmin browser behavior remain unexecuted.
- Production provider activation remains disabled.
