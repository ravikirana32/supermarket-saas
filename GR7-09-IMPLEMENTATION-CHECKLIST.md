# GR7-09 implementation checklist — safe custody dual control

- [x] Link safe-drop movement to a custody intake record in the same tenant transaction.
- [x] Preserve safe custody identity on idempotent replay.
- [x] Require a distinct receiver for acknowledgement.
- [x] Require exact amount match for acceptance.
- [x] Require a reason note for acceptance/rejection.
- [x] Append immutable receiver decision evidence.
- [x] Apply forced tenant RLS to new tables.
- [x] Include safe custody state in shift Z report.
- [ ] Execute migration against supported PostgreSQL version.
- [ ] Verify tenant RLS using two tenant identities.
- [ ] Run semantic TypeScript typecheck and Vitest.
- [ ] Run API integration and cashier/receiver E2E.
