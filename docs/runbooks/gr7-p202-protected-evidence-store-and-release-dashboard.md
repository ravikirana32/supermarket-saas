# GR-07 P202 Protected Evidence Store & Release Dashboard Runbook

## Evidence-store provider integration
1. Select an approved object-storage provider and implement the five adapter methods in `evidenceStoreContract()`.
2. Enforce server-side encryption, TLS, versioning/immutability, private access, least-privilege credentials and retention/legal-hold rules.
3. Make `put` conditional (`ifAbsent`) and verify returned byte count and SHA-256 before accepting the immutable reference.
4. Audit reads, writes, revocations and tombstones. Never log credentials or evidence secrets.
5. Run provider-specific health, access-control, retention and restore tests before production use.

## Authorization integration
1. Map authenticated identity-provider claims to the documented role IDs.
2. Enforce authorization server-side on every operation; never trust client-supplied roles.
3. Require MFA for approval/signoff actions where configured.
4. Enforce tenant scope and separation of duties using persisted submitter/creator identities.
5. Add tests for inactive users, privilege escalation, cross-tenant access and self-approval.

## Dashboard
- Run `node scripts/p202-evidence-dashboard-audit.mjs <release-root>`.
- Run `node scripts/verify-p202-evidence-dashboard.mjs <release-root>`.
- The dashboard is a report projection. It does not grant access or change approval state.
- Keep release blocked until all inherited blockers are resolved with actual evidence and independent owner sign-off.
