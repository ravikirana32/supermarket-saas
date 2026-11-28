# P121 — GR-07 PostgreSQL fault-injection and worker recovery acceptance harness

## Objective
Provide an opt-in integration probe that exercises the P120 retry wrapper against a real PostgreSQL lock-timeout SQLSTATE, without modifying application business tables.

## Delivered
- Added `notification-oncall-postgres-fault-injection-probe.mjs` using a dedicated `P121_TEST_DATABASE_URL` only.
- The probe requires `P121_ALLOW_DATABASE_FAULT_TESTS=true`, obtains a session advisory lock, and makes a worker transaction hit a real PostgreSQL `55P03` lock timeout.
- The conflicting lock is released after the failed attempt; the shared retry wrapper must acquire a fresh transaction and succeed on the next attempt.
- The probe uses advisory locks only; it creates/updates/deletes no application rows.
- Added dependency-free source contract and P121 regression verifier, plus root/API package scripts.
- P114–P120 source regression chain and existing worker behavior are retained.

## Verification
- P121 source contract: 10/10 PASS.
- P121 source integration: 5/5 PASS.
- Node syntax and package JSON parsing: PASS.
- Existing P114–P120 regression probes are retained; they must be run in the normal local suite.

## Not run
- The live PostgreSQL probe is not run in this environment because no dedicated `P121_TEST_DATABASE_URL` was supplied.
- Real deadlock (`40P01`) multi-session injection, connection termination, process-supervisor restart, forced-RLS/cross-tenant tests, multi-worker seeded stress and browser/operator E2E remain final local acceptance tasks.

No live PostgreSQL result is claimed by the source contract.

## Gap status
- GAP-108 remains PARTIAL.
- No master gap status promotion.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## Cumulative package
- ZIP size: **1.685 MB** (approximately 1.607 MiB).
- Archive entries: **969** (900 files and 69 directory entries).
- P120 baseline retained: **962/962** entries.
- Root manifest: **899/899** files verified.
- GR-07 manifest: **763/763** files verified.
- ZIP CRC: **PASS**.
