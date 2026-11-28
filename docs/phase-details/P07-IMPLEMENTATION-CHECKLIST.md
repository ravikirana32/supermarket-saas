# P07 Implementation Checklist

- [x] Tenant tax code and HSN/SAC schema.
- [x] Effective-dated state tax rates with CGST/SGST/IGST/cess basis points.
- [x] Tenant/store/channel price lists.
- [x] MRP, selling price and purchase cost in minor currency units.
- [x] Tax-inclusive and tax-exclusive quote calculation foundation.
- [x] Append-only price history trigger.
- [x] Promotion and product-eligibility schema foundation.
- [x] Tenant RLS and composite tenant foreign keys.
- [x] Tax, price-list, quote and history APIs.
- [x] P07/P08 documentation, tracker and master gap register.
- [x] Repair malformed escaped newline sequences in inherited server.ts.
- [ ] Run migrations on PostgreSQL.
- [ ] Run TypeScript build and API tests.
- [ ] Validate tax math with finance-approved GST scenarios.
- [ ] Add place-of-supply engine and tax snapshot support.
- [ ] Add promotion/coupon calculation and price-list approval workflows.
- [ ] Attribute price-history changes to authenticated actor.
