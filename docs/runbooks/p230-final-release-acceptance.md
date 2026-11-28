# P230 Final Release Acceptance Runbook

1. Restore GitHub Actions runner availability and rerun the complete quality workflow.
2. Review/commit pnpm-lock.yaml and require frozen installs.
3. Execute migrations on fresh PostgreSQL; verify exact ledger and schema integrity.
4. Execute backend build/test, storefront/superadmin/POS build and Expo export.
5. Execute HTTP liveness/readiness and all API route/workflow tests.
6. Execute P225 tenant RLS audit as a non-superuser and verify cross-tenant denial.
7. Seed two synthetic tenants and execute all eight P226 business E2E scenarios; verify no duplicate financial or stock effects.
8. Execute P227 bounded health and representative transaction load/soak tests; attach resource and percentile reports.
9. Execute P228 encrypted backup/restore round-trip and a managed PostgreSQL restore/PITR drill.
10. Complete independent security review and remediate critical/high findings.
11. Review all open/partial/deferred gap IDs with severity, owner, disposition and target.
12. Build, scan and publish API/storefront/superadmin images with SBOM/provenance and immutable digests.
13. Deploy staging, run smoke tests and execute application rollback.
14. Obtain independent production approval.
15. Update release-evidence/P230-release-evidence.json only from immutable evidence; run `node scripts/p230-final-release-gate.mjs --strict`.
16. Production may be enabled only when the gate returns RELEASE_APPROVED and the protected environment approval is satisfied.
