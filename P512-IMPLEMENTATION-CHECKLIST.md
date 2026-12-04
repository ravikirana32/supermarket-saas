# P512 Implementation Checklist

- [x] Reserve approved paid-return refund amount without creating/dispatching refund.
- [x] Include other approved return reservations in the order refund cap.
- [x] Add immutable tenant-scoped inspection completion evidence and RLS.
- [x] Require all recorded inspection lines to be restocked/disposed before completion.
- [x] Create/dispatch refund only after completion, preserving manual/provider controls.
- [x] Add recent-MFA store endpoint and Superadmin action/status.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, provider/API/build/browser acceptance.
- [ ] Implement customer-declared per-line return quantity/value and full POD correlation.
