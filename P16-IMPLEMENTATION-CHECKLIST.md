# P16 Implementation Checklist

- [x] Preserve P15 cumulative source and immutable bill model
- [x] Add tenant-scoped adjustment, approval, refund and event tables
- [x] Add RLS policies to new tables
- [x] Add idempotent adjustment creation and locking
- [x] Enforce return quantity <= original sold quantity minus prior adjustments
- [x] Require supervisor permission and audit reason
- [x] Require full original lines for void
- [x] Add sellable/damaged/quarantine/no-restock dispositions
- [x] Add return stock balance and movement ledger entries
- [x] Add refund intent with adjustment-level cap
- [x] Add cash and HMAC provider refund confirmation
- [x] Wire routes into API server
- [x] Add contract-level tests
- [ ] Execute migration on PostgreSQL and verify RLS under tenant roles
- [ ] Run full TypeScript typecheck/build and Jest suite
- [ ] Run API integration and concurrency tests
- [ ] Validate batch-tracked return restoration and tender allocation
- [ ] Validate Electron checkout/return workflow end-to-end
