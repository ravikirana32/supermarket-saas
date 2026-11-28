# P07 — Tax and Pricing

## Objective
Provide tenant-scoped tax configuration, effective-dated GST rates, price lists and one authoritative quote calculation shared by POS, ecommerce and marketplace channels.

## Delivered
- Tenant tax codes with HSN/SAC reference, supply type and active status.
- Effective-dated state-specific tax rates expressed in basis points.
- Separate CGST, SGST, IGST and cess rate components.
- Price lists by channel (`pos`, `ecommerce`, `marketplace`, `all`) and optional store.
- MRP, selling price, purchase cost in integer minor currency units (INR paise convention).
- Tax-inclusive/exclusive price handling.
- Price-list item upsert with append-only price history trigger.
- Promotion and promotion-product eligibility schema foundation (percentage/fixed discount, minimum subtotal, maximum discount, channel and validity window).
- Tax quote service using PostgreSQL numeric arithmetic and effective date selection.
- Tenant RLS policies and composite tenant foreign keys.
- APIs to manage tax codes/rates, price lists/items, activate lists, request a quote and read price history.
- Corrected inherited escaped newline sequences in `server.ts` that would otherwise be invalid TypeScript.

## API
- `POST /api/pricing/tax-codes` — `pricing.tax.manage`
- `POST /api/pricing/tax-codes/:taxCodeId/rates` — `pricing.tax.manage`
- `POST /api/pricing/price-lists` — `pricing.price_list.manage`
- `PUT /api/pricing/price-lists/:priceListId/items/:variantId` — `pricing.price_list.manage`
- `POST /api/pricing/price-lists/:priceListId/activate` — `pricing.price_list.manage`
- `POST /api/pricing/quote` — `pricing.quote`
- `GET /api/pricing/variants/:variantId/history` — `pricing.price_history.read`

## Calculation rules
- All configured rates are integer basis points: 100 bps = 1%.
- Money is stored as integer minor units; API uses string integers to avoid JavaScript floating-point money errors.
- Quantity accepts up to three decimal places.
- Inclusive price: taxable amount = rounded gross × 10000 / (10000 + applicable tax basis points). The applicable rate is CGST+SGST for intra-state supply or IGST for interstate supply, plus cess.
- Exclusive price: tax is added to the taxable amount.
- Intra-state quote returns CGST + SGST; interstate quote returns IGST; cess is separately calculated.
- Tax rates are selected by state code and effective date.
- A quote requires an active product, active variant, active price list and effective price-list period.
- Store-specific price lists take precedence over tenant-wide lists.
- A selling price cannot exceed MRP.

## Migration
`202611240006-tax-pricing.sql` follows migrations P01-P06.

## Acceptance checklist
- [ ] Apply all migrations to a clean PostgreSQL database.
- [ ] Verify a tax rate effective date boundary selects the correct rate.
- [ ] Verify inclusive/exclusive calculations for intra-state and interstate supplies.
- [ ] Verify rounding and fractional quantity cases against finance-approved examples.
- [ ] Verify store-specific price list precedence over tenant-wide list.
- [ ] Verify price history row is appended on insert and every meaningful price change.
- [ ] Verify price history cannot be updated or deleted by application role.
- [ ] Verify cross-tenant tax/price-list access is blocked by RLS and composite FKs.
- [ ] Run TypeScript build, API tests and database-backed integration tests.

## Known limitations
- GST rates/HSN classifications are operator-configured; no legal tax rates are hardcoded as authoritative.
- The quote endpoint currently returns the tax components but does not apply promotions or coupon rules.
- Tax place-of-supply determination is supplied by the caller as a validated state code and interstate flag; a full GST place-of-supply engine remains open.
- Price history trigger currently records the database row but does not attribute the authenticated actor; actor propagation needs a transaction-local audit context.
- Price-list deactivation, overlap validation, approval workflow and scheduled future activation remain incomplete.
- Product tax-code assignment update API is not included.
- Accounting invoice snapshots and historical order-line price/tax snapshots are deferred to commerce/billing phases.
- Runtime verification has not been performed in this delivery.
