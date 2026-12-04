# P529 Implementation Checklist

- [x] Add warehouse/location/batch provenance to exchange inspection records.
- [x] Require destination for new restock inspections.
- [x] Forbid stock destination for disposal inspections.
- [x] Bind location evidence into idempotency fingerprint.
- [x] Add tenant-correlated foreign keys with legacy-row compatibility.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, build and store acceptance.
- [ ] Implement actual stock movements and disposal COGS accounting in follow-up phases.
