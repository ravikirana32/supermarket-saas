# P172 Verification Report

## Passed
- P172 source verifier: **13/13 PASS**.
- P172 readiness contract tests: **6/6 PASS**.
- P172 scripts pass Node syntax checks.
- Node.js 22 available.
- Repository migration source integrity: **122 ordered transactional migrations — PASS**.
- P172 audit produced a sanitized evidence record with `result=BLOCKED`.

## Blocked
- pnpm package manager unavailable.
- PostgreSQL `psql` client unavailable.
- No `DATABASE_URL` or disposable API origin supplied.
- Root/API/Superadmin dependencies absent.
- API liveness, PostgreSQL connectivity, exact migration ledger and governance table existence were not tested.

The BLOCKED audit is not a runtime test failure and is not evidence that the target database schema is missing. It means no target database/API was available to inspect.

## Safety
P172 audit uses SELECT-only database queries and never applies migrations. Production activation remains disabled. Evidence contains no database URL, password, token or response body.

## Gap accounting
No gap status changes. 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-108 remains PARTIAL.
