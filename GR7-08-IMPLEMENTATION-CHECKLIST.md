# GR7-08 Implementation Checklist

- [x] Tenant-scoped exchange quote endpoint
- [x] Original bill/store/status validation
- [x] Return quantity validation net of prior posted adjustments
- [x] Duplicate return and replacement-line validation
- [x] Replacement POS quote reuses existing pricing/tax engine
- [x] Integer minor-unit return allocation and settlement classification
- [x] Explicit non-mutating response contract
- [x] Contract assertions for rounding and settlement cases
- [x] Master gap register and remediation history updated
- [ ] Atomic return + replacement bill + stock issue transaction
- [ ] Original tender allocation and net exchange collection/refund
- [ ] Customer-facing exchange receipt
- [ ] Semantic TypeScript build and Vitest
- [ ] PostgreSQL migration/RLS/concurrency and API runtime acceptance

The unchecked exchange execution items are intentionally retained; GAP-101 is PARTIAL.
