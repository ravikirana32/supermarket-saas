# P09 Implementation Checklist

- [x] Warehouse zones and bins.
- [x] Inbound receipt headers and lines.
- [x] Receipt posting idempotency table.
- [x] GRN receiving posts stock through P08 inventory service.
- [x] Put-away task and stock transfer.
- [x] Pick waves and pick tasks.
- [x] Pick confirmation posts inventory issue.
- [x] Dispatch workflow and readiness checks.
- [x] Inter-warehouse transfer lifecycle.
- [x] Source issue at transfer dispatch and destination receipt at transfer receive.
- [x] Tenant RLS, composite tenant FKs and permission seeds.
- [x] Authenticated warehouse operation routes.
- [x] P09 docs, tracker, roadmap and gap register.
- [ ] PostgreSQL migration execution and TypeScript build.
- [ ] Live idempotency, concurrency and cross-tenant integration tests.
- [ ] Supplier PO integration, quality inspection and partial receipt.
- [ ] FEFO picking, ecommerce order integration and carrier dispatch integration.
- [ ] Partial transfer receipt and in-transit loss handling.
