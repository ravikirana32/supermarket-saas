# P513 Implementation Checklist

- [x] Add immutable tenant-scoped requested return line table and RLS.
- [x] Include normalized line scope in request fingerprint.
- [x] Default existing storefront requests to full-order line scope.
- [x] Accept explicit partial line scope through API.
- [x] Restrict inspection to requested lines and quantities.
- [x] Require exact inspected quantity for every requested line at completion.
- [x] Expose requested scope in store/Superadmin request list.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/API/build/browser acceptance.
- [ ] Add customer-facing partial-return line picker and line-value-based refund calculation.
