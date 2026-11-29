# P251 — Dependency, CI and Migration Foundation

## Objective
Make dependency and database readiness auditable and fail closed without fabricating a dependency lock or treating source checks as runtime proof.

## Implementation
- Added a workspace foundation preflight that checks the pinned Node/pnpm toolchain, workspace globs, every discovered workspace package manifest, lockfile schema/importer coverage and the ordered migration inventory.
- Added contract tests for complete and incomplete workspace states, missing lockfile, incorrect package-manager pin, missing importer and invalid migration SQL.
- Wired P251 contract tests into the application quality job.
- Wired strict P251 foundation evidence generation into the dependency-provenance job after pnpm generates the lockfile candidate and before the frozen install.
- Added a retained P251 JSON evidence artifact.

## Current limitations
- The repository still does not contain a committed pnpm-lock.yaml. CI generates a candidate and verifies a frozen install, but the artifact must be reviewed and committed from a trusted dependency-resolution run.
- No lockfile was hand-authored or fabricated.
- PostgreSQL migration execution and rollback evidence must come from the disposable database CI job; this source change does not claim that workflow has run.
- P251 does not mark GAP-228, GAP-229 or GAP-230 resolved.

## Acceptance
- P251 fixture tests are authored and CI-wired; execution is pending the next GitHub Actions run.
- Strict audit must pass after a real generated lockfile exists.
- Frozen install must pass against the exact committed lockfile.
- Migration apply, checksum verification and rollback must pass in disposable PostgreSQL before runtime status promotion.
