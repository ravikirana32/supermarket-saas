# P180 — GR-07 Lockfile Approval Evidence & Build Verification

## Objective
Make the transition from dependency review to installation/build auditable, reproducible and fail-closed.

## Delivered
- A machine-readable approval evidence template bound to the SHA-256 of the exact `pnpm-lock.yaml`.
- An offline evidence validator that rejects missing lockfiles/evidence, unapproved status, missing reviewer/change reference, wrong pnpm pin, non-HTTPS or credential-bearing registry origins, incomplete security/license/lifecycle/rollback attestations, lockfile hash drift and credential indicators.
- A source verifier and operational checklist.
- No dependency ranges were modified, no lockfile was invented, and no network/install/build command was run.

## Current status
The template is intentionally pending. The validator is expected to return BLOCKED until an owner-reviewed lockfile and completed approval evidence exist. P179's five-workspace readiness audit and guarded build runner remain the next execution path after approval and frozen installation.
