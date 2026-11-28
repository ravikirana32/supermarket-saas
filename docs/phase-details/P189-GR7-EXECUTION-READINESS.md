# P189 — GR-07 Dependency Resolution Execution Readiness

## Objective
Provide a single auditable preflight across P182 owner dependency decisions, the actual lockfile, P180 lockfile approval, P181 frozen-install evidence and five workspace build prerequisites.

## Delivered
- `scripts/p189-execution-readiness.mjs`: unified, read-only approval-to-build readiness audit.
- `scripts/p189-verify-install-evidence.mjs`: verifies P181 install evidence against the exact current lockfile and P180 approval file hashes, package manager pin, successful exit and disabled lifecycle scripts.
- `scripts/p189-evidence-chain.test.mjs`: isolated offline evidence-chain regression tests.
- Package scripts, verifier, reports and runbook.

## Execution policy
P189 does not access a registry, generate or modify a lockfile, install dependencies or run builds. It only reports blockers and provides the next authorized gate. Actual operations remain behind P181 explicit opt-ins and existing P180/P182 validation.

## Current baseline
P188 contains no P182 owner approval, no actual pnpm lockfile, no P180 owner approval and no P181 install evidence. Therefore P189 readiness is expected to be BLOCKED. This is a correct safety outcome, not a test failure.

## Workspace targets
API and Superadmin typecheck/build; storefront and POS desktop build; customer mobile typecheck. Each target must have its declared scripts and installed dependencies before build readiness can pass.
