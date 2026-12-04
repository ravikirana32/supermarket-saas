# P531 Implementation Checklist

- [x] Create durable per-inspection-line restock/disposal effect records at completion.
- [x] Add tenant-RLS protected inventory effect queue.
- [x] Process restock receipts through inventory service with stable idempotency.
- [x] Persist stock movement identity and exchange event evidence.
- [x] Retain failed effects for retry and route legacy missing-location rows to manual review.
- [x] Keep disposal accounting separate from saleable inventory receipt.
- [x] Add bounded MFA-protected store endpoint and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, concurrency, build and store acceptance.
