# GR-07 P190 — Owner Authorization & Lockfile Handoff

## Offline audit
1. Run `pnpm run p190:approval-audit`.
2. Run `pnpm run p190:test-contract`.
3. Run `pnpm run p190:validate-authorization`.
4. Run `pnpm run verify:p190-approval-package`.

## Owner approval order
1. Complete `artifacts/p185-p182-dependency-approval-template.json` with evidence-based decisions for all five dependency drifts and every affected workspace. Obtain owner approval and validate P182.
2. Copy `artifacts/p190-lockfile-generation-authorization-template.json` to `artifacts/p190-lockfile-generation-authorization.json`.
3. Complete reviewer, timezone-qualified timestamp, change reference, exact approved registry origin, scope, and SHA-256 of the P182 approval file. Reconfirm inventory semantic and file hashes and the six-manifest digest.
4. Explicitly confirm network access, lockfile overwrite policy and rollback plan. Authorization is a human decision; no field may be set true by automation.
5. Validate P190 authorization. Only then, in the approved environment, an owner may set `P190_LOCKFILE_GENERATION=1` and run `pnpm run p190:generate-lockfile`.
6. Review the generated lockfile and its exact SHA-256. Complete P180 lockfile approval including dependency differences, security, lifecycle, license and rollback reviews. Generation is not approval.
7. Run P189 readiness and P186 preflight. Only after all gates pass may the owner opt into P181 frozen install and build execution.

## Safety
- The generation gate refuses to overwrite an existing `pnpm-lock.yaml`.
- Uses `--lockfile-only` and `--ignore-scripts`; no package installation is intended.
- Registry credentials must not be embedded in authorization, lockfile, logs or source files.
- A generated lockfile is `GENERATED_PENDING_REVIEW`; never set P180 approval booleans automatically.
