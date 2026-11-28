# P118 Verification Report — GR-07 On-call Capacity Selection Hardening

## Source checks
- P118 capacity selection contract: **16/16 PASS**.
- P118 source integration: **9/9 PASS**.
- P117 capacity routing contract: **7/7 PASS**.
- P117 source integration: **13/13 PASS**.
- P116 analytics contract/source integration: **16/16 and 20/20 PASS**.
- P115 acknowledgement contract/source integration: **14/14 and 18/18 PASS**.
- P114 handover contract/source integration: **11/11 and 15/15 PASS**.
- P114–P118 worker/probe/verifier Node syntax: **PASS**.
- Root/API package JSON parsing: **PASS**.
- Documentation files: checked for non-empty content; see package measurements below.

## What these checks establish
- Candidate eligibility and ordering use the same normalized workload/capacity values.
- Zero, negative and non-finite capacities cannot distort ranking after normalization.
- Blank user identifiers are excluded and deterministic tie-breaks remain stable.
- Prior P114–P117 source-level contracts continue to pass.

## Not run (final local validation)
- PostgreSQL migration apply/rollback and forced-RLS/cross-tenant tests.
- Concurrent worker and capacity-boundary race tests under PostgreSQL.
- Query plan/performance checks.
- Full dependency-backed API/Superadmin builds and browser/operator E2E.
- Live process-supervisor scheduling and production operator acceptance.

No database, runtime or end-to-end success is claimed by source probes or syntax checks.

## Cumulative archive integrity
- Compressed ZIP size: **approximately 1.66 MB** (about 1.58 MiB).
- Archive entries: **950** (881 files and 69 directory entries).
- P117 baseline retained: **945/945** entries.
- Root manifest: **880/880** files verified; GR-07 manifest: **743/743** files verified.
- ZIP CRC: **PASS**.
- P117 baseline files are retained entry-for-entry.
- Root and GR-07 SHA-256 manifests are regenerated and verified against the extracted source tree.
- ZIP CRC and external SHA-256 sidecar are verified after packaging.
- Exact archive size, entry counts, retained-entry count and digest are recorded in the delivery output.

## Gap status
- No global gap status promotion.
- GAP-108 remains PARTIAL.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
