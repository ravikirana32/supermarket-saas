# P162 — GR-07 Evidence Provider Runtime Assurance

## Changes
- Corrected dual-control repository transition: two approvals must come from distinct actors and the distinct security/operations roles before state becomes `production_approved`.
- Snapshot prior approval query results before writing the new approval to avoid adapter array aliasing affecting transition evaluation.
- Canonical recursive JSON serialization for deterministic audit event hash chaining, including nested object properties and arrays.
- Added opt-in PostgreSQL integration tests for concurrent approvals, duplicate role rejection, durable state, hash-chain continuity and append-only audit enforcement.
- Added migration `202611270126-gr7-evidence-provider-platform-role-provisioning.sql` to create dedicated platform role rows and grant governance permissions.
- Aligned API provider-code validation with the persisted schema and P160 repository.

## PostgreSQL integration
Run with a disposable migrated database:
`P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1 pnpm --dir backend/api test:p162-evidence-provider-postgres`

The test creates uniquely named provider records and append-only audit events. Use a disposable test database; it intentionally does not delete immutable audit evidence.

## Validation boundaries
The PostgreSQL integration test is opt-in and was not run in this packaging environment. Build/typecheck, authenticated HTTP/MFA/RBAC and browser E2E also remain outstanding. Provider sandbox certification and production activation remain disabled until a real provider and secret-manager are approved.
