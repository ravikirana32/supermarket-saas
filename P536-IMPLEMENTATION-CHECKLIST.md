# P536 Implementation Checklist

- [x] Create fulfilment only after inspection and settlement are complete.
- [x] Require a complete active replacement reservation batch.
- [x] Snapshot original order shipping address and exact replacement lines.
- [x] Issue stock through inventory fulfilment service with stable idempotency.
- [x] Persist per-line movement identities and recover interrupted dispatch.
- [x] Add store read/create/dispatch endpoints with MFA for writes.
- [x] Add tenant-RLS tables and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, concurrency, build and store acceptance.
- [ ] Integrate carrier booking, tracking and proof of delivery.
