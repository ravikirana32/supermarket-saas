# P502 Implementation Checklist

- [x] Correlate outbox, chargeback ledger and journal by tenant/source.
- [x] Flag missing ledger and invalid journal references.
- [x] Validate event-specific account mapping and exact amounts.
- [x] Validate balanced two-line journal shape.
- [x] Flag ledger evidence on non-posted outbox records.
- [x] Add bounded finance-read API and Superadmin diagnostics.
- [x] Add focused regression contract and update roadmap/gap register.
- [ ] Execute PostgreSQL/RLS/query plan/API/build/browser/finance acceptance locally.
