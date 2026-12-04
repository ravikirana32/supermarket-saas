# P580 Implementation Checklist

- [x] Load cancellation/return history for authenticated orders.
- [x] Load cancellation/return history for guest orders.
- [x] Display request type, status and reason.
- [x] Display selected return lines with product identity and quantities.
- [x] Display store resolution note and linked refund status/amount.
- [x] Enrich returned line history through tenant-correlated order-line joins.
- [x] Add focused source contract and update Section F docs.
- [ ] Execute PostgreSQL/RLS/API and Expo/device acceptance.
- [ ] Verify authenticated and guest request/refund lifecycle rendering.
