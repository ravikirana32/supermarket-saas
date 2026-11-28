# P97 Verification Report — GR-07 Signed Late-Capture Refund Confirmation & Finance Accounting

## Passing checks
- P97 callback contract probe: 12/12.
- P97 static source verification: 12/12.
- P96 static source verification: 11/11.
- P96 late-capture dispatch contract: 10/10.
- P95 static source verification: 8/8.
- P95 late-capture recovery contract: 9/9.
- TypeScript/TSX syntax transpilation: 6/6 changed files.
- Node script syntax checks and root/API package JSON parsing: PASS.
- Migration/source review corrected P95 obligation composite uniqueness, P96 dispatch composite uniqueness, and P96 tenant policy dynamic SQL.

## Not run / not claimed
- Dependency-backed TypeScript typecheck/build: unavailable because `@types/node` and project dependencies are not installed in this workspace.
- PostgreSQL migration execution, RLS cross-tenant tests, SQL constraint/trigger runtime checks, callback concurrency tests, provider sandbox signatures, outbox delivery, and end-to-end refund accounting: deferred to final local validation.

## Finance semantics
- `late_capture_refund_liability`: Dr 1020 Payment processor clearing / Cr 2300 Customer refunds payable.
- `late_capture_refund_settlement`: Dr 2300 Customer refunds payable / Cr 1020 Payment processor clearing.
- The two journals are separate, balanced and source-idempotent. Failed callbacks post liability recognition only, leaving the payable outstanding.
- Pre-P97 obligations need a controlled finance journal backfill; the migration does not fabricate historical journal dates or entries.

## Gap snapshot
194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. GAP-108 remains PARTIAL pending historical backfill and runtime acceptance.
