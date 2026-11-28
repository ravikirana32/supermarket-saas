# RH-02 — Dependency reproducibility and CI coverage

## Objective
Make dependency installation fail closed and reproducible, align CI with the exact root package-manager declaration, and ensure the existing CI pipeline exercises every delivered application package rather than only the API.

## Changes
- Added `scripts/dependency-preflight.mjs` to validate the exact pnpm version declaration, workspace package manifests and presence of a committed `pnpm-lock.yaml`.
- Changed CI to pnpm 10.0.0 and `pnpm install --frozen-lockfile`; CI no longer silently resolves dependencies without a lockfile.
- Added least-privilege workflow permissions and cancellation of superseded runs.
- Expanded CI checks to API typecheck/tests/build, storefront build, superadmin typecheck/build, POS build, customer mobile typecheck/brand validation, documentation check and static release preflight.
- Kept all P01–P30 application source and migrations intact.

## Explicit blocker
The current execution environment cannot reach `registry.npmjs.org`; Corepack's attempt to retrieve pnpm 10.0.0 failed with DNS `EAI_AGAIN`. No `pnpm-lock.yaml` was fabricated. The new dependency preflight correctly reports this missing input, so CI is intentionally fail-closed until a maintainer runs `corepack pnpm@10.0.0 install` in a network-enabled environment and commits the generated lockfile. After that, frozen installation and the expanded CI commands can run.

## Scope boundary
This hardening does not claim PostgreSQL/Redis integration, migration execution, API test execution, native device tests, security review or production acceptance. Those remain blocked/unverified and stay in the master gap register.
