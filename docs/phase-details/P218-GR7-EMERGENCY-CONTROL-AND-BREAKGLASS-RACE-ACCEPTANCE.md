# P218 — GR-07 Emergency Control and Break-Glass Race Acceptance

## Delivered
- Added a disposable PostgreSQL integration harness invoking the actual P212 provider-operation repository with forced-RLS provider/control/grant fixtures.
- Exercises a concurrent emergency-disable request while provider I/O is in flight; the P210-style provider-row FOR UPDATE mutation must wait for P212's FOR SHARE lock.
- Exercises re-enable/release against an in-flight operation and verifies subsequent operations are allowed.
- Exercises break-glass revocation against an in-flight emergency override and verifies the revoked grant cannot authorize the next operation.
- Verifies cross-tenant RLS isolation and refuses non-test databases or RLS-bypassing roles.

## Verification
Five PostgreSQL tests and eight structural assertions are authored; not executed. The harness creates an empty dedicated test database fixture and uses the actual P212 repository; it does not execute the full P210 HTTP routes or all production migrations.

**Readiness: BLOCKED.**
