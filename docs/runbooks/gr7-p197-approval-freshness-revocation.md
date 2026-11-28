# GR-07 P197 Approval Freshness, Revocation and Readiness Runbook

1. Collect authoritative owner approval records for P182, P180 and P196. Keep the original reviewer identity, change reference, timestamp and expiry metadata.
2. Ensure approval evidence binds to the exact P182 inventory file SHA-256 and current six-workspace package-manifest digest. Any manifest or inventory change requires a fresh review; do not edit hashes to bypass the stale-evidence check.
3. Run `node scripts/p197-authorization-readiness.mjs`. Set `P197_MAX_APPROVAL_AGE_DAYS` only to an organization-approved freshness window and `P197_AUDIT_NOW` only for deterministic audit/testing.
4. Record each revoked or superseded evidence item in `artifacts/p197-revocation-log.json` with unique revocation ID, known evidence ID (`P182`, `P180`, `P190`, `P196`), reason, revoking actor, timestamp and change reference.
5. Review `artifacts/p197-authorization-readiness.json`. Resolve every blocker with genuine owner evidence; never fabricate an approval, signature or lockfile.
6. P197 readiness is not permission to use the network. Registry resolution and lockfile generation still require the separate complete P190 authorization, P182 decision approval, P180 approval, backup/rollback confirmation and explicit operator action.
7. Only after the approved lockfile exists may the P181 frozen install/build workflow be considered. Keep lifecycle scripts disabled unless separately approved.
