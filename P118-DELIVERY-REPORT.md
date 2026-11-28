# P118 Delivery Report — GR-07 On-call Capacity Selection Hardening

## Baseline
- Cumulative source baseline: P117 (`supermarket-saas-P117-GR7-cumulative.zip`).
- All P117 files and features are retained.

## Delivered
- Hardened the shared deterministic capacity-selection contract so ranking uses the same normalized workload and capacity values as the capacity eligibility gate.
- Prevented zero, negative and non-finite capacity inputs from producing inconsistent ratio ordering after the effective capacity has been clamped/defaulted.
- Added explicit exclusion for blank operator identifiers.
- Retained deterministic ordering by normalized utilization ratio, normalized open-alert count, primary/backup precedence and user ID.
- Added 16 edge-case contract assertions and a nine-assertion source integration verifier.
- Added package scripts for the P118 contract and integration checks.

## Scope and safety
- This is a selection-contract hardening increment. It does not change database schema, routing worker transaction behavior, notification delivery, customer dispatch or financial state.
- It does not claim to solve PostgreSQL worker concurrency. Real concurrent assignment and capacity-boundary testing remain part of final local validation.
- No gap is promoted to RESOLVED from this source-level change.

## Verification
- P118 capacity selection contract: 16/16 PASS.
- P118 source integration: 9/9 PASS.
- P117 capacity contract/source integration regression: 7/7 and 13/13 PASS.
- P114–P116 regression contracts and source integration: PASS; Node syntax and package JSON parsing: PASS.
- PostgreSQL/RLS/concurrency, dependency-backed builds and browser/operator E2E remain deferred.

## Gap status
- No global gap status promotion.
- GAP-108 remains PARTIAL.
- Global register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## Cumulative package
- Cumulative P118 ZIP and checksum are recorded in `P118-VERIFICATION-REPORT.md`.
