# P122 — GR-07 deadlock, serialization and connection-loss recovery harness

## Objective
Extend P121's opt-in PostgreSQL fault-injection harness to exercise real deadlock detection, serializable transaction conflicts and worker backend termination. Validate that the shared P120 transaction wrapper can continue on a fresh connection after transient failures.

## Delivered
- Added `notification-oncall-p122-postgres-recovery-probe.mjs`, gated by `P122_ALLOW_DATABASE_FAULT_TESTS=true` and the dedicated `P122_TEST_DATABASE_URL` (never falls back to application `DATABASE_URL`).
- Added a two-session advisory-lock cycle that must produce PostgreSQL SQLSTATE `40P01`.
- Added an isolated, uniquely named schema with a serializable write-skew fixture; exactly one of two conflicting transactions must commit and the other must receive `40001`. The schema is removed in `finally`.
- Added a backend termination scenario using `pg_terminate_backend`; the worker wrapper must discard the broken connection and retry on a different backend PID.
- Added source contract and P114–P121 regression verifier scripts, with root/API package commands.
- The live probe touches only advisory locks and its own uniquely named disposable schema; it does not query or mutate application tables.

## Verification
- P122 source contract: 10/10 PASS.
- P122 source integration: 5/5 PASS.
- Changed Node scripts syntax: PASS.
- Root/API package JSON parsing: PASS.
- P114–P121 source regression references retained.

## Not run
- Live PostgreSQL execution was not run because no dedicated `P122_TEST_DATABASE_URL` was supplied.
- The test database role must be allowed to create/drop a schema and terminate its own worker backend for all three live scenarios.
- Multi-worker business-row assignment stress, forced-RLS/cross-tenant negative tests, process-supervisor restart and full browser/operator E2E remain final local acceptance tasks.

No live database, production or end-to-end success is claimed by source checks.

## Gap status
- GAP-108 remains PARTIAL.
- No master gap status promotion.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## Cumulative package integrity
- ZIP size: **1.644 MB** (1.567 MiB).
- Archive entries: **976** (907 files and 69 directory entries).
- P121 baseline paths retained: **969/969**; all 900 previous file paths remain present. Eight existing files were intentionally updated for P122 package scripts, phase history, README and checksum manifests; all other prior file contents remain unchanged.
- Root manifest: **906/906** files verified.
- GR-07 manifest: **770/770** files verified.
- ZIP CRC: **PASS**.

