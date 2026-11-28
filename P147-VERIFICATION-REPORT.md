# P147 Verification Report — GR-07 Repair Outcome Verification Hardening

## Source and regression checks
- P147 verification hardening contract: 15/15 PASS.
- P147 source integration: 15/15 PASS.
- P146 follow-up lifecycle verifier: 15/15 PASS.
- P145 post-apply repair outcome verifier: 16/16 PASS.
- Scheduler Node syntax: PASS.
- API routes TypeScript transpilation: PASS (syntax only; dependency-backed typecheck not run).
- Superadmin TSX transpilation: PASS (syntax only; dependency-backed build not run).
- Static release preflight: 114 ordered transactional migrations PASS.
- Documentation check: PASS (190 non-empty Markdown files).

## What the checks establish
- Attempts are durably correlated to apply, approval and scheduler runs.
- A unique partial index prevents multiple running attempts for one apply run.
- Attempt history is retained; retries create new attempt records.
- Verification counters reject negative, fractional and unsafe integer values.
- Findings fingerprints and SHA-256 evidence digests are persisted.
- Stale scheduler runs transition active attempts to interrupted.
- Operator retry requires recent MFA, platform manage permission, enabled scheduler and no active attempt.
- Scheduler retry executes the existing read-only dry-run worker only.
- Existing immutable repair outcomes are not overwritten.
- Superadmin exposes attempt history, evidence and retry controls.

## Not run — final local validation
- PostgreSQL migration 118 apply/rollback, FK/index/trigger and privilege checks.
- Live process interruption, stale-run transition, retry scheduling and read-only retry.
- Concurrent retry request race and database uniqueness acceptance.
- API authorization/audit runtime, full dependency-backed builds and browser E2E.

No live database, scheduler, full-build or browser success is claimed by source probes or transpilation.

## Gap status
- No global gap status promotion.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
- GAP-108 remains PARTIAL.

## Cumulative archive integrity
- Exact P146 archive path retention, CRC and both SHA-256 manifests are verified at packaging.
- Exact P147 archive size and SHA-256 are supplied in the release handoff and sidecar.

### Verified cumulative package measurements
- P147 cumulative ZIP is approximately **2.0 MB**; exact final byte size and SHA-256 are supplied in the release handoff.
- Archive entries: **1,185** (1,115 files and 70 directory entries).
- P146 baseline paths retained: **1,176/1,176**; no baseline paths removed.
- New P147 files: **9**.
- Root SHA-256 manifest: **1,114/1,114**; GR-07 SHA-256 manifest: **975/975**.
- ZIP CRC: **PASS**.
- External SHA-256 sidecar: supplied with the cumulative ZIP.
