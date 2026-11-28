# P166 — GR-07 Governance Revocation Safety

## Objective
Ensure a revocation request can only mutate a provider governance record that exists, while preserving the transactional security and audit guarantees already established in P160–P165.

## Implementation
The revoke handler now selects the provider governance row under `FOR UPDATE`, checks that the row exists, and raises `EVIDENCE_PROVIDER_NOT_FOUND` with HTTP 404 before changing state. For existing providers, the same transaction persists `state='revoked'` and `production_revoked=true`, deletes all approval rows, and appends the `production_access_revoked` audit event.

A dedicated verifier covers MFA and persisted permission gates, actor-role resolution, row locking, explicit not-found behavior, transactional mutation ordering, approval invalidation, audit append and production-disabled response behavior.

## Validation boundaries
P166 source verifier is 15/15. P165 and P164 regression checks pass. No live database or HTTP execution was possible; database row-lock behavior, middleware status mapping and browser behavior remain to be tested in a disposable target environment.

## Security posture
Production provider activation remains disabled. No provider credentials or raw secret values are introduced. No gap status is promoted.
