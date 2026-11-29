# P235 — GitHub Actions Runner Recovery Runbook

## Purpose

P232 serialized the quality workflow and added safe host diagnostics. P235 adds a read-only GitHub Actions API collector that distinguishes runner allocation failures from jobs that actually started and failed in application steps. It does not change account billing, GitHub service availability, organization policy or runner capacity, and it never claims to repair those external conditions.

## Run from a developer Mac

Requirements: Node.js 22+ and GitHub CLI authenticated to the repository with permission to read Actions workflow runs and jobs.

```bash
gh auth status
GH_TOKEN="$(gh auth token)" GITHUB_REPOSITORY=ravikirana32/supermarket-saas \
  node scripts/p235-actions-runner-recovery.mjs \
  --branch main --lookback 20 --queue-threshold-minutes 15 \
  --output .artifacts/p235-runner-recovery.json
```

The token is passed only in the process environment and is never written to the report. Do not paste or commit the token. The collector performs GET requests only. It reads the latest 1–100 workflow runs for the selected branch and their first 100 jobs. Requests are made in batches of at most four.

## Classifications

| Classification | Meaning | Action |
|---|---|---|
| RUNNER_ALLOCATION_FAILURE | A completed failed job has no assigned runner and zero completed steps | Check Actions usage/billing limits, repository/organization Actions policy, hosted runner availability and GitHub service status |
| RUNNER_QUEUE_STALL | A queued/waiting job has exceeded the configured threshold without a runner | Check runner capacity, self-hosted runner online state/labels/groups and concurrency |
| WAITING_FOR_RUNNER | Job is queued or waiting but has not exceeded the threshold | Recheck after the threshold; do not label as failure yet |
| RUNNER_ASSIGNED_NO_STEPS | A runner was assigned but no step completed | Inspect runner initialization and workflow preparation logs |
| EXECUTED_ON_RUNNER | At least one step completed on an assigned runner | Diagnose the actual failing step; this is not an allocation failure |
| NOT_EXECUTED | Job completed without running steps for a non-failure conclusion | Inspect cancellation/skip conditions |
| UNKNOWN | Job metadata is incomplete or does not match a known state | Inspect the GitHub Actions job page |

## GitHub Actions integration

The quality workflow runs the collector after checkout and stores the sanitized JSON report as an artifact. This step is diagnostic and non-blocking: it must not mask application test/build failures or turn missing diagnostic permissions into a false green result. The Actions token is granted only `actions: read` in addition to `contents: read`.

## Recovery decision

1. If the collector reports `RUNNER_ALLOCATION_FAILURE`, compare the run/job page with repository Actions settings, organization policy, usage/billing limits and GitHub Status. Workflow YAML cannot allocate a hosted runner when GitHub rejects allocation before the first step.
2. If it reports `RUNNER_QUEUE_STALL`, inspect hosted runner capacity and self-hosted runner group access/labels. Do not add a self-hosted target unless a maintained, secured runner is actually registered.
3. If it reports `EXECUTED_ON_RUNNER`, inspect the failing step logs and remediate the code/configuration failure.
4. Re-run failed jobs only after the external allocation cause is cleared.
5. Update release evidence only from actual completed job artifacts and reviewed results. Never promote a check from NOT_RUN to PASS from source inspection or a queued run.

## Safety

- Read-only GitHub API calls only.
- Token values, environment variables, runner names, runner labels and machine filesystem details are not included in the report.
- No repository secrets, production database, production provider or deployment credentials are accessed.
- Report files are written with owner-only permissions where supported.
