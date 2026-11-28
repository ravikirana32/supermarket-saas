# Domain Boundaries and Ownership
**Document ID:** ARCH-002 | **Version:** 1.0

| Domain | Owns | Must not be bypassed by |
|---|---|---|
| Identity | users, credentials, sessions, MFA | frontend role checks |
| Tenant | tenants, tenant settings | arbitrary tenant IDs |
| Organization | organizations, memberships | store UI direct writes |
| Store | stores, warehouses, terminals | marketplace |
| Catalogue | products, variants, units, barcodes | POS direct master edits |
| Pricing | price lists, price rules, promotions | client-calculated totals |
| Inventory | stock ledger, balances, reservations | POS direct stock mutation |
| Procurement | suppliers, POs, GRN, returns | inventory direct SQL |
| POS | sessions, sales, returns, cash drawers | ecommerce |
| Commerce | carts, online orders, order lifecycle | storefront direct DB |
| Payments | intents, provider events, refunds, settlement | order status assumptions |
| Marketplace | discovery, allocations, commissions | store tenant data bypass |
| Fulfilment | picking, packing, delivery | payment service |
| Accounting | chart, journals, ledger, periods | source domains posting arbitrary entries |
| Subscription | plans, entitlements, usage | UI-only feature gating |
| Sync | event ingestion, acknowledgements, conflict cases | direct unversioned sync writes |
| Audit | security and business activity records | mutable business tables |

Cross-domain interaction uses application interfaces and domain events. Initial monolith modules may share a database but must not write another domain's tables directly.
