# P221 — Runtime Validation Foundation

## Objective
Replace source-only confidence with repeatable, isolated CI execution. This phase introduces a non-production validation environment and makes the previously authored provider concurrency tests executable by GitHub Actions.

## CI quality job
- Node.js 22 and pnpm 10.0.0.
- Install declared workspace dependencies.
- Documentation contracts.
- Backend TypeScript typecheck, production build and Vitest suite.
- Storefront production build.
- Superadmin typecheck and production build.
- POS desktop production build.
- Customer mobile typecheck and tenant-brand configuration validation.
- P220 structural provider-governance gate and P221 CI contract tests.

## PostgreSQL integration job
- PostgreSQL 16 service container.
- Two disposable databases: p213_ci and p218_ci.
- Dedicated app_ci role with NOSUPERUSER, NOBYPASSRLS, NOCREATEDB and NOCREATEROLE.
- Executes P213 forced-RLS/concurrency tests and P218 actual P212 repository emergency-control/break-glass race tests.
- Database names and URLs are explicit test-only values. No production database or credentials are referenced.

## Known dependency blocker
The P220 repository has pnpm workspace metadata but no pnpm-lock.yaml. To avoid silently pretending frozen reproducibility, this phase uses pnpm install --no-frozen-lockfile so the first CI execution can surface source/build/test failures. P222 must generate and review a provenance-backed lockfile, verify dependency overrides and peer constraints, and move CI to frozen installs.

## Acceptance rules
- CI success is not assumed until a GitHub Actions run completes successfully.
- Database integration results are not inferred from test wiring.
- A test that skips because a test URL is absent is not accepted as a pass; the CI job supplies both URLs and the tests must execute.
- No migration is applied to a developer or production database.
- Production enablement remains disabled.
