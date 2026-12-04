# P486 Implementation Checklist

- [x] Inspect P484/P485 reserve accounting source and migration.
- [x] Identify legacy 1010 versus dedicated 1020 historical release clearing mismatch.
- [x] Add append-only balanced reclassification migration.
- [x] Tenant-correlate source journal and reserve joins.
- [x] Add idempotent source identity and duplicate guards.
- [x] Preserve ambiguous historical cases as explicit exceptions.
- [x] Add guarded rollback.
- [x] Add focused regression contract.
- [ ] Execute contract locally.
- [ ] Apply migration and rollback rehearsal on disposable PostgreSQL.
- [ ] Verify reclassification journals are balanced and tenant-scoped.
- [ ] Run forced-RLS and concurrency acceptance.
- [ ] Complete finance sign-off and Razorpay sandbox acceptance.