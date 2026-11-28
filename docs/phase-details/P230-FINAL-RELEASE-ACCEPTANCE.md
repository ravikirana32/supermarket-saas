# P230 — Final Release Acceptance

## Mandatory runtime evidence
- Exact migration ledger and schema verification on a disposable PostgreSQL target.
- Backend typecheck/build and full API test suite.
- Storefront, superadmin and POS builds; Expo Android export.
- Actual API liveness/readiness HTTP smoke.
- Full tenant RLS audit and forced-RLS cross-tenant isolation.
- Authenticated business E2E for commerce, POS, inventory, procurement, replenishment, delivery and finance.
- Bounded performance and representative business load/soak.
- Encrypted backup, authenticated restore and post-restore schema/data checks.
- Independent security review.
- Staging deployment smoke and rollback drill.

Every PASS must reference immutable CI artifact, report, signed review or deployment evidence. Authored tests and workflow configuration do not count as runtime evidence.

## Governance
- Critical/high open gaps must be zero.
- All remaining open, partial and deferred gap IDs must have owner, severity, disposition and target phase.
- pnpm lockfile must be reviewed, committed and pass frozen install.
- API/storefront/superadmin images must have immutable SHA-256 digests and provenance/SBOM.
- Production approval must be explicit and come from a person other than the implementer.
- Production deployment stays disabled until all gates pass.

## Current decision
RELEASE_BLOCKED. The runner allocation issue, open gap review, lockfile approval, staging infrastructure and independent security review remain outstanding.
