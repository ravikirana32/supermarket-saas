# P27 Verification Report — Multi-store Ordering

**Result:** Static checks passed; runtime and database verification pending  
**Cumulative baseline:** P26  
**Phase:** P27 / 30

## Executed checks

| Check | Result |
|---|---:|
| TypeScript/TSX syntax transpilation | 104 files, 0 syntax diagnostics |
| JSON parsing | 17/17 valid |
| Markdown fenced-code balance | 116/116 balanced |
| Documentation checker | PASS — PASS documentation check: 56 non-empty Markdown files |
| Tenant brand configuration validator | PASS — Brand config valid: demo-supermarket / Demo Supermarket |
| P27 source assertions | 15/15 passed |
| P27 contract test source | Added; not executed because backend dependencies are not installed |
| ZIP CRC and SHA-256 | PASS — archive CRC checked and SHA-256 recorded in sidecar |

## Open-gap register snapshot
- Total tracked gaps: 186
- OPEN: 93
- PARTIAL: 93
- DONE: 0

## Not executed / not claimed
- Backend semantic TypeScript typecheck and Vitest suite. `backend/api/node_modules` is absent in this workspace.
- PostgreSQL migration apply/rollback, forced RLS behavior under `app.user_id`, FK/index validation and user isolation.
- Cross-tenant API integration, active-membership denial, idempotency concurrency, multi-store checkout and mixed-currency rejection against a live database.
- Stock reservation concurrency and independent store order transition tests.
- Saga failure injection, compensation cancellation, failed-compensation reconciliation and stale `preparing` recovery.
- Expo dependency installation, Android/iOS native builds, app restart persistence, accessibility and physical-device marketplace checkout.
- Payment provider sandbox, split payment, FX, delivery fee/zone/slot/capacity and dispatch tests.

## Source assertions
- [x] parent order migration
- [x] parent orders user rls
- [x] child order composite fk
- [x] authenticated cross tenant routes
- [x] active membership check
- [x] unique store cart validation
- [x] currency mismatch rejected
- [x] marketplace channel
- [x] saga compensation flag
- [x] mobile saved cart storage
- [x] mobile consolidated checkout
- [x] mobile parent history
- [x] mobile child detail
- [x] p27 contract tests
- [x] readme tracker updated

TypeScript transpilation is syntax-only. It is not a semantic typecheck, test-suite pass or production-readiness certification.
