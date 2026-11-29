# P235 Delivery Report — GitHub Actions Runner Recovery Diagnostics

**Baseline:** P234 — `4017a3c8f345817384c459db36afac842dc21498`  
**Scope:** Distinguish hosted-runner allocation failures from queued jobs, runner initialization failures and application/test failures.

## Delivered

- Added `scripts/p235-actions-runner-recovery.mjs`, a dependency-free Node 22 GitHub Actions diagnostics collector.
- Reads recent workflow runs and job metadata through GitHub REST GET endpoints only.
- Classifies runner allocation failure, queue stall, waiting-for-runner, runner-assigned/no-steps, executed-on-runner, not-executed and unknown states.
- Adds bounded lookback (1–100 runs), queue threshold (1–240 minutes) and job API concurrency (maximum four requests).
- Emits a sanitized JSON report; never serializes the token, environment values, runner names or labels.
- Added deterministic Node test-runner coverage with mocked GitHub API responses.
- Added a Mac runbook and quality-workflow artifact integration. Diagnostics are non-blocking and do not mask product build/test failures.

## Verification

- Tests are authored but have not been executed in this environment.
- GitHub Actions allocation has previously failed before runner assignment (reported as `runner_id=0` and zero executed steps). This phase adds a read-only collector to obtain current job-level evidence once it can be run locally or on an available runner.
- The collector cannot repair account billing, GitHub service availability, organization policy or hosted-runner capacity. No runtime success, runner recovery or production readiness is claimed.

## Gap accounting

No product gap is promoted from CI diagnostics. The latest reconciled P230 baseline remains 194 unique gap IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED (163 outstanding). Reconcile only after evidence-backed implementation/validation.

## Exit status

**P235 source implementation:** delivered.  
**P235 test execution:** NOT RUN in this environment.  
**Runner recovery:** DIAGNOSIS ENABLED; current live state requires running the collector.  
**Production readiness:** BLOCKED.  
**Next:** P236 — use actual runner diagnostics and dependency provenance evidence to restore deterministic, repeatable runtime validation.
