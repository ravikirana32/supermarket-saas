# P191 Verification Report

- P190 baseline SHA-256: `e2236f8d042abe2f7d1fca37b2168db8b5b703da6c18326b594f3c2a0b790a22` — PASS.
- P190 baseline ZIP CRC — PASS.
- P191 contract tests — 11/11 PASS.
- P191 source verifier — 12/12 PASS.
- P191 dependency impact report covers all five P182 shared dependency drift groups across six package manifests — PASS.
- P191 evidence readiness — BLOCKED on five actual prerequisites: real lockfile, P190 generation receipt, P190 owner authorization, P182 owner approval and P180 lockfile approval.
- P190 owner-authorization template manifest binding refreshed for the P191 package-script addition; template remains pending and all network/overwrite/rollback approvals remain false.
- Registry, lockfile generation, installation, builds, DB and browser checks — NOT RUN by design.
- Gap status promotions — none. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-108 remains PARTIAL.
