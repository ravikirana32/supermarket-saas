# P259 Implementation Checklist

- [x] Add tenant/customer-scoped address list API.
- [x] Add create/update API with strict bounded validation.
- [x] Add default-address selection API.
- [x] Add delete API and replacement-default promotion.
- [x] Serialize address writes with customer-row locking.
- [x] Enforce maximum 20 saved addresses.
- [x] Preserve current default when editing the default address.
- [x] Integrate saved-address selection and CRUD actions into web checkout.
- [x] Add contract tests and CI workflow step.
- [x] Update roadmap, tracker, gap register and verification report.
- [ ] Execute PostgreSQL migration/RLS, concurrency and browser/mobile E2E.
- [ ] Add address geocoding, postal validation and delivery serviceability UX.
- [ ] Add customer notification preferences and order notifications (P260).
