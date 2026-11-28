# P172 — GR-07 Disposable Runtime Readiness Audit

## Purpose
P172 adds a non-mutating readiness audit before attempting P168/P169 runtime integration. It verifies local/test target safety, required tools and dependencies, API liveness, repository migration source integrity, the exact database migration ledger and required evidence-provider governance tables.

## Delivered
- Read-only PostgreSQL audit using `SELECT` statements only.
- Exact migration name/checksum comparison against all ordered repository migrations.
- Detection of missing, unknown and checksum-drifted migration records.
- Required table checks for governance, approvals and append-only audit events.
- Node/pnpm/psql and app dependency readiness checks.
- Local/test API liveness check.
- Sanitized evidence JSON with owner-only permissions.
- Explicit disposable opt-in; no migrations are applied.

## Current environment result
P172 audit was run with explicit disposable opt-in but no database/API secrets supplied. Result: **BLOCKED**.
- Node.js 22: PASS.
- Repository migration source integrity: PASS (122 ordered migration files).
- pnpm: unavailable.
- psql: unavailable.
- `DATABASE_URL`: not supplied.
- Disposable API origin: not supplied.
- Root/API/Superadmin dependencies: absent.
- API liveness and database ledger/table checks: blocked and not attempted.

Evidence: `artifacts/p172-readiness-evidence.json`. This is a sanitized record of the execution environment, not a database test result.

## Verification boundary
Contract tests exercise migration ledger comparisons and prerequisite classification. They do not connect to PostgreSQL. The current P172 result does not establish that any migration is applied, that governance tables exist in a target database, or that the API is healthy.
