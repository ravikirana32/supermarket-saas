# P160 Evidence Provider Governance Runbook

1. Back up PostgreSQL and review the migration SQL.
2. Apply migrations using the standard migration runner and a dedicated migration role.
3. Confirm the three `evidence_provider_*` tables and immutable audit trigger exist.
4. Wire the repository only behind the established authenticated platform API middleware; permit `platform_security` and `platform_operations` roles only.
5. Verify two-person approval using two distinct users and distinct required roles.
6. Confirm rejection, revocation and credential-version changes invalidate approval state.
7. Inspect the event chain for monotonically increasing sequence numbers and previous-hash continuity.
8. Keep production disabled until a real provider is selected, sandbox certification is independently verified, and all operational/security gates are approved.

Rollback: review and execute `database/migrations/rollback/202611270124-gr7-evidence-provider-durable-governance.rollback.sql` only after exporting required audit evidence and obtaining change approval. Rollback destroys governance records and is intentionally not automatic.
