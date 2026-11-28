# GR3-01 Delivery Report — Tax Governance

**Status:** Source implementation increment complete; GR-03 remains in progress.
**Baseline:** P30 + RH-01/RH-02/RH-03 + GR-01 + GR-02 final.

## Delivered
- Effective-dated tax rate governance with state-specific CGST, SGST, IGST and cess basis-point components.
- Database trigger serializes concurrent rate writes with a transaction advisory lock and rejects overlapping active date ranges for the same tenant, tax code and state.
- Tax rate versions are immutable for tax code, jurisdiction, component values and effective dates. Deactivation is supported; corrections require a new version.
- Tax code lifecycle APIs: list, create, update, activate, deactivate and archive.
- Classification fields: goods/services, HSN/SAC, taxable/nil-rated/exempt/non-GST and reverse-charge indicator.
- Tax rate list and deactivation APIs.
- Tax mutation audit events are inserted within the same database transaction.
- Pricing quote excludes inactive/archived tax codes and will not silently quote a taxable item without an active effective rate.
- Source contract tests added for overlap prevention, immutable versions, lifecycle endpoints and quote safety.

## Migration
- `database/migrations/202611250040-gr03-tax-governance.sql`

## API surface
- `GET /api/pricing/tax-codes`
- `POST /api/pricing/tax-codes`
- `PATCH /api/pricing/tax-codes/:taxCodeId`
- `POST /api/pricing/tax-codes/:taxCodeId/activate`
- `POST /api/pricing/tax-codes/:taxCodeId/deactivate`
- `DELETE /api/pricing/tax-codes/:taxCodeId`
- `GET /api/pricing/tax-codes/:taxCodeId/rates`
- `POST /api/pricing/tax-codes/:taxCodeId/rates`
- `POST /api/pricing/tax-codes/:taxCodeId/rates/:rateId/deactivate`

## Explicit limitations remaining
- Price-list overlap and store/channel precedence are GR3-02.
- Server-derived place-of-supply and seller registration/jurisdiction rules remain open; current quote accepts a caller-supplied interstate indicator.
- Immutable tax snapshots on posted POS/commerce/finance documents are GR3-05.
- Finance-approved GST test vectors, PostgreSQL execution, RLS, semantic typecheck and E2E are deferred for local validation.
- No GST legal certification or statutory filing capability is claimed.

## Verification performed
- Documentation checker: PASS (61 non-empty Markdown files).
- Static release preflight: PASS (35 ordered transactional migrations).
- TypeScript/TSX syntax transpilation: PASS (114 files, zero syntax diagnostics).
- Database migration execution and semantic TypeScript build: NOT RUN; intentionally deferred.
