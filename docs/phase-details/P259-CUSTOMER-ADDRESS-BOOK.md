# P259 — Customer Address Book and Checkout Integration

## Delivered
- Authenticated tenant-scoped customer address list/create/update/delete/default APIs using the existing commerce.customer_addresses table.
- Strict Zod validation for labels, recipient, phone, address lines, city, state, postal and country fields.
- Maximum 20 saved addresses per customer.
- Customer-row locking serializes writes/default changes and prevents concurrent default-address races.
- First saved address becomes default; editing a default preserves it; explicit default selection clears other defaults; deleting the default promotes the most recently updated remaining address.
- Storefront loads saved addresses, selects one for checkout, creates/updates the selected address, changes default and deletes saved addresses.
- Contract tests and CI wiring.

## Boundaries
- This is an authenticated customer feature; no guest address storage or cross-tenant lookup is introduced.
- Geocoding, postal-code verification, serviceability validation, map pinning and delivery-zone confirmation remain separate.
- Delivery quote and checkout continue to make the authoritative delivery/serviceability decision on the server.
- Runtime/PostgreSQL/RLS/browser/mobile acceptance is not executed here.
