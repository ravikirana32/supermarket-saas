# GR6-01 Implementation Checklist

- [x] Supplier price overlap trigger, tenant approval policy/queue and quote comparison
- [x] Multi-level purchase order approval and distinct approvers
- [x] Immutable purchase order amendment version snapshots
- [x] Server-derived tax snapshots on purchase order lines
- [x] Supplier return acknowledgement, credit/debit notes and append-only idempotent settlement ledger
- [x] Supplier contact/address update and supplier archive
- [x] Supplier document metadata
- [x] Supplier on-time, rejection and price-variance analytics
- [x] POS/ecommerce sales demand refresh and forecast inputs
- [x] Scheduled replenishment worker with lease heartbeat, stable run idempotency, retry and stale-job recovery
- [x] Inter-warehouse replenishment proposals and batch-aware transfer-order conversion
- [x] Replenishment exception review
- [x] Tenant-admin procurement/replenishment workspace
- [ ] Apply migration against PostgreSQL
- [ ] Execute RLS/cross-tenant tests
- [ ] Execute supplier price concurrency and PO multi-level approval tests
- [ ] Execute scheduled-worker crash/retry and replenishment concurrency tests
- [ ] Run full semantic typecheck, API integration and browser E2E
