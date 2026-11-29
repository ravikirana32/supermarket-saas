# P253 Implementation Checklist

- [x] Add zero-stock discovery option for active variants and locations.
- [x] Add blind-count visibility controls.
- [x] Add database-enforced stock movement freeze for active frozen stocktakes.
- [x] Add explicit stocktake cancellation to release movement freeze.
- [x] Add batch-level count lines and variant-total reconciliation.
- [x] Post batch variances through existing idempotent inventory movement service.
- [x] Validate snapshot consistency before posting.
- [x] Add migration and rollback.
- [x] Add API routes, contract tests and CI wiring.
- [x] Update GAP-083 status with source-level evidence.
- [ ] Execute PostgreSQL migration/rollback, trigger, RLS and concurrent movement tests.
- [ ] Execute stocktake browser/API E2E and warehouse operational acceptance.
