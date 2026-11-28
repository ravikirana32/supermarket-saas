# P162 Evidence Provider Runtime Assurance Runbook

## Migration and role provisioning
1. Apply migration `202611270126-gr7-evidence-provider-platform-role-provisioning.sql` after P161.
2. Verify `identity.roles` contains `platform_security` and `platform_operations`.
3. Verify both roles have the four `platform.evidence_provider.governance.*` permissions.
4. Assign named, approved platform operators through the established platform role assignment workflow; do not auto-assign users.
5. Require recent MFA before dossier submission, certification recording, approval, rotation or revocation.

## PostgreSQL integration test
1. Use a disposable, non-production PostgreSQL database.
2. Apply migrations through P126.
3. Set `P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1`.
4. Run `pnpm --dir backend/api test:p162-evidence-provider-postgres`.
5. Review concurrent dual-role approval, same-role rejection, audit chain and append-only trigger results.
6. Discard the disposable database after testing; integration fixtures intentionally retain immutable audit events.

## Operational safeguards
- Credential references must remain opaque `secret://` identifiers; never store or display secret material.
- Rotation invalidates previous approvals and requires a fresh dual-control review.
- Revoke on security incident and verify approvals are cleared.
- Production stays disabled. A supplied sandbox digest is evidence metadata, not an independently verified provider test.
