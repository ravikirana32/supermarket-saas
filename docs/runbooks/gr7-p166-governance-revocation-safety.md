# GR-07 P166 Governance Revocation Safety Runbook

## Source checks
From repository root:

```bash
node backend/api/scripts/verify-p166-governance-revocation-safety.mjs
node backend/api/scripts/verify-p165-api-superadmin-acceptance.mjs
node backend/api/scripts/verify-p164-db-migration-ledger-contract.mjs
```

## Disposable runtime acceptance
1. Provision a disposable PostgreSQL database whose database name includes `test`, `testing`, `integration`, `disposable`, `sandbox` or `ci` as a delimited token.
2. Apply the repository migrations through the normal migration runner and verify the P124–P126 migration ledger/checksums.
3. Start the API against this disposable database with test-only identities for the `platform_security` and `platform_operations` roles.
4. With a valid recent-MFA actor, revoke a deliberately nonexistent provider code. Expect HTTP 404 and `EVIDENCE_PROVIDER_NOT_FOUND`; confirm no governance or audit rows were created for that code.
5. Create a disposable provider dossier, record sandbox certification, and complete the authorized two-role approval sequence.
6. Revoke the existing provider. Expect `state=revoked`, `productionEnabled=false`, no remaining approval rows and one append-only `production_access_revoked` event.
7. Repeat the revoke request and confirm the documented not-found/terminal-state behavior without corrupting the audit chain.
8. Inspect the audit sequence/hash chain and verify prior events remain immutable.
9. Run the Superadmin revoke workflow and confirm its explicit destructive-action confirmation.

Never run this workflow against production. Use test identities, test MFA and external test-only secret references; never paste credential values into requests or logs. Retain sanitized request/response evidence and database assertions with the release record.
