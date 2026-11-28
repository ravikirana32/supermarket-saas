# GR-07 P189 — Execution Readiness Runbook

## Offline checks
- `pnpm run p189:execution-readiness` — read-only readiness report. Exit 2 means prerequisites are blocked; do not bypass.
- `pnpm run p189:test-evidence-chain` — isolated evidence binding regression tests.
- `pnpm run p189:verify-install-evidence` — validates existing P181 frozen-install evidence against the exact current lockfile and P180 approval hashes.
- `pnpm run verify:p189-execution-readiness` — verifies P189 artifacts and guardrails.

## Required owner sequence
1. Review all five P182 dependency drift groups. Select align or retain-with-rationale and complete all affected workspace rationales. Obtain owner/reviewer identity, timezone-qualified timestamp and change reference. Run P182 validator.
2. Obtain explicit registry authorization and use the approved registry in a controlled environment to generate a real lockfile. P189 does not perform this step.
3. Review exact lockfile hash, dependency changes, security, lifecycle scripts, licenses and rollback. Complete P180 evidence and run P180 validator.
4. Run P189 readiness again. Only when approval and lockfile checks pass should the owner explicitly opt into P181 frozen installation (`P181_FROZEN_INSTALL=1`). Existing P181 command uses pinned pnpm 10.0.0 and disables lifecycle scripts.
5. Run P189 post-install evidence verification. Then run P186 preflight and only then explicitly opt into P181 workspace builds (`P181_BUILD_EXECUTION=1`).
6. Preserve logs and hash-bound evidence. If the lockfile or approval evidence changes, repeat the relevant review and frozen install.

## Do not
- Do not commit registry credentials or tokens.
- Do not mark review booleans true without completed human reviews.
- Do not bypass P180/P182/P181 gates.
- Do not infer runtime, database or browser acceptance from source-level checks.
