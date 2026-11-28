# P181 — GR-07 Approved Frozen Installation & Workspace Build Remediation

## Objective
Connect the P180 human-approved lockfile evidence to an auditable frozen install and the P179 five-workspace build runner, without allowing builds to run against stale or unapproved dependencies.

## Delivered
- `scripts/p181-frozen-install.mjs`: explicit opt-in frozen install; validates P180 evidence, exact lockfile digest and pinned pnpm 10.0.0; disables lifecycle scripts; records sanitized execution evidence.
- `scripts/p181-workspace-builds.mjs`: explicit opt-in build runner; requires successful install evidence and rechecks lockfile and approval-evidence hashes before delegating to P179.
- `scripts/verify-p181-install-build-gates.mjs`: offline source-level gate verifier.
- Package scripts and operator runbook.

## Execution result
The source gates are implemented. Actual installation/build execution remains blocked because the P180 approved evidence and `pnpm-lock.yaml` are absent, pnpm is not installed as a direct CLI and workspace dependencies are unavailable. No registry resolution or installation was attempted.

## Safety
Frozen installation runs with `--ignore-scripts`. Any required lifecycle scripts must be separately assessed and run only after explicit review. The build runner refuses if the lockfile or approval evidence changes after installation.
