# GR-03 — Tax, pricing and promotions

Status: COMPLETE (source implementation)  
Baseline: P30 + RH-01/RH-02/RH-03 + GR-01 + GR-02 + GR3-01  
Migrations: 040–041

## Scope delivered

### Tax governance
- Tax-code lifecycle with HSN/SAC, goods/services, taxable/nil-rated/exempt/non-GST and reverse-charge metadata.
- State-specific effective-dated CGST/SGST/IGST/cess rate versions.
- Transaction advisory-lock overlap prevention and immutable tax-rate versions.
- Tax quote fails closed when taxable goods/services lack an effective active rate.
- Interstate treatment is derived from the registered store supplier state and destination state. Caller-supplied `supplyInterstate` is ignored.
- POS bills and commerce orders snapshot tax code, HSN/SAC, tax treatment, reverse-charge flag, tax components/rates and supplier/place-of-supply states.

### Price-list governance
- Draft, active, inactive and archived price-list lifecycle.
- Future effective activation; quote resolution applies only within the valid date range.
- Store-specific list precedence over global lists; channel matching and explicit priority.
- Active price-list overlap protection by tenant/store/channel scope using advisory transaction locks.
- Price item single update, bounded bulk import, preview, CSV import/export and append-only price history with authenticated actor attribution.

### Promotions and coupons
- Fixed and percentage discount rules, minimum subtotal, cap, channel eligibility, product scope, validity dates and usage limits.
- Coupon codes, per-customer limits, approval-required promotions and MFA-protected approval/activation.
- Up to three promotion codes can be applied when all selected promotions are marked stackable; exclusive promotions cannot be combined.
- POS checkout uses a server quote endpoint before cash tender amount is submitted; checkout revalidates usage under transaction locks and records each redemption.
- Single-store ecommerce/marketplace commerce checkout applies promotions server-side, recalculates taxable amounts and taxes, and records customer/order redemption rows.

### GST reporting
- Monthly outward supply summary for posted POS bills and confirmed/fulfilled commerce orders.
- HSN/SAC, tax treatment, reverse-charge flag, tax component rates and values, supplier state and place-of-supply state.
- JSON and CSV export endpoints and superadmin report UI.

## Important limitations retained in the master gap register
- No statutory GST certification, GSTR-1/3B generation/filing, e-invoice or e-waybill integration.
- Input-tax credit and purchase-side GST reconciliation are not included in this outward-supply report.
- Delivery-fee tax aggregation and refund/credit-note GST adjustment remain outside GR-03.
- Buy-X-get-Y and advanced category/basket predicates remain partial.
- The web storefront still does not have its full checkout UI; single-store commerce checkout APIs and customer mobile checkout support promotions. Multi-store parent-order coupon allocation remains open.
- Existing historical documents created before migration 041 cannot be guaranteed to have original HSN/tax classification snapshots; new documents capture them on insert.
- Runtime, database, semantic typecheck, provider integration, finance-approved test vectors and E2E remain deferred for the user's later local validation.

## Verification performed
- TypeScript/TSX syntax transpilation: 125 files, zero syntax diagnostics.
- Documentation checker: passed.
- Static release preflight: passed with 36 ordered transactional migrations.
- JSON validation: 19/19.
- ZIP CRC verification: passed.
- Semantic TypeScript build is blocked by missing `@types/node` because dependencies are not installed.
- PostgreSQL migration execution, API integration and E2E were not run.

## Gap status
- GAP-039, GAP-042 and GAP-237: RESOLVED at source level.
- GAP-041, GAP-099, GAP-104, GAP-141 and GAP-215: PARTIAL with residual limitations recorded in the master register.
- GAP-038 and GAP-007 remain PARTIAL pending legal/statutory review and remaining tax lifecycle/reporting scope.
