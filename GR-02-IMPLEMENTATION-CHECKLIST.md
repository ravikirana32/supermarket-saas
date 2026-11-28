# GR-02 Implementation Checklist — Final Closeout

## Organization and store lifecycle
- [x] Organization create/list/update/archive APIs and member assignment/status/removal
- [x] Tenant-scoped organization invitations: create/list/revoke/accept with hashed one-time token and email match
- [x] Transactional invitation notification outbox integration
- [x] Generic email provider worker with lease recovery, idempotency, exponential retry and max-attempt handling
- [x] Signed provider delivered/bounced/complaint webhook with timestamp and replay protection
- [x] Store create/onboard/list/update/status, address and seven-day operating hours
- [x] Store lifecycle guards for open shifts and active orders
- [x] Tenant administration UI for organization, store and invitation workflows

## Catalogue lifecycle
- [x] Product/category/brand lifecycle APIs and administration UI
- [x] Product variant and typed barcode lifecycle
- [x] Product activation requires active tax code, effective tax rate, active category/brand/UOM and active price-list coverage for each active variant
- [x] Bounded product/category/variant bulk import with per-row outcomes
- [x] Product CSV upload with fixed-header mapping, dry-run validation preview and commit
- [x] Product/category/variant CSV exports (maximum 10,000 rows per export)

## Deferred validation — user will run later
- [ ] Generate and commit genuine pnpm lockfile; install dependencies
- [ ] Semantic TypeScript typecheck/build and Vitest
- [ ] PostgreSQL migration apply/rollback and RLS policies
- [ ] Notification provider credentials, send, retry, bounce and webhook end-to-end validation
- [ ] API integration, import concurrency and cross-tenant isolation tests
- [ ] Browser, POS desktop and mobile E2E

## Explicitly tracked outside GR-02
- [ ] GAP-236: optional organization invitation approval policy workflow (target GR-12)
