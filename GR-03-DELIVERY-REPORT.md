# GR-03 Delivery Report — Tax, Pricing and Promotions

Status: COMPLETE (source implementation)  
Cumulative baseline: P30 + RH-01 + RH-02 + RH-03 + GR-01 + GR-02 + GR-03  
Migrations: 36 total; GR-03 adds migration 041 (GR3-01 added 040).

## Delivered
- Effective-dated tax-code/rate governance, GST components, tax treatment, HSN/SAC and reverse-charge metadata.
- Server-derived intrastate/interstate determination from registered store state and destination state.
- Immutable tax classification snapshots for POS bills and ecommerce/marketplace orders.
- Price-list lifecycle, scheduling, store/channel precedence, overlap prevention, actor-attributed history, bulk JSON and CSV preview/commit/export.
- Promotions/coupons with product and channel scope, fixed/percent discount, min/max, usage/customer caps, approval, and up to three stackable coupon codes.
- POS quote preview + checkout tender validation; commerce checkout applies coupon discounts server-side for single-store ecommerce/marketplace orders.
- Monthly outward GST/HSN summary and CSV export for POS and commerce orders.
- Superadmin tabs for pricing, promotions, tax-code administration and GST report.
- Customer mobile coupon entry and POS coupon entry.

## Verification
- TypeScript/TSX syntax: 125 files, zero syntax diagnostics.
- Documentation checker: PASS.
- Static release preflight: PASS, 36 transactional migrations.
- JSON validation: 19/19.
- ZIP CRC: PASS.
- `tsc --noEmit -p backend/api/tsconfig.json`: blocked at TS2688, missing `@types/node` (dependencies absent).
- PostgreSQL execution, migrations, Vitest, API integration, browser/device E2E and provider tests: NOT RUN (deferred per user request).

## Gap position after GR-03
See `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md` for row-level status. Current authoritative counts: 109 OPEN, 106 PARTIAL, 20 RESOLVED; 215 outstanding of 235 unique register entries.

## Limitations
This is source-complete, not production-certified GST or runtime-approved. Statutory GSTR filing, e-invoice/e-waybill, input-tax reconciliation, delivery-fee/refund tax adjustment, buy-X-get-Y/category-basket promotion rules, web storefront checkout UI and multi-store parent-order coupon allocation remain in the master register.
