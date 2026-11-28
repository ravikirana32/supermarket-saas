# P06 — Product Catalogue

## Objective
Provide a tenant-owned supermarket catalogue foundation with reusable global units, product categories, brands, product masters, SKUs/barcodes, variants and store assortments.

## Delivered
- Global unit-of-measure reference table with starter grocery units.
- Tenant-owned category hierarchy and tenant-specific brand records.
- Product master with category, brand, base UOM, product type, tax-code placeholder and perishability.
- Product variants with tenant-unique SKU, tenant-unique optional barcode and JSONB attributes.
- Tenant assortment enablement and store-level assortment links.
- Product media metadata with object key, supported MIME type, max 15 MiB file size, alt text and sort order.
- Tenant RLS policies on all tenant-owned catalogue tables.
- Composite tenant foreign keys across product/category/brand/variant/store/assortment/media relations.
- Product create/list, store assortment enablement and product media metadata APIs.
- Search by product name, SKU and barcode; category/status filters, pagination and sorting.
- Permission codes seeded for catalogue routes.

## API
- `POST /api/catalogue/products` — `catalogue.product.create`; creates a draft product, variants and tenant assortment atomically.
- `GET /api/catalogue/products` — `catalogue.product.read`; supports search/category/status/limit/offset/sort.
- `PUT /api/stores/:storeId/catalogue/:productId` — active store member and `catalogue.store_assortment.manage`.
- `POST /api/catalogue/products/:productId/media` — `catalogue.product.update`; registers metadata for an already uploaded object.

## Data rules
- A product must belong to one tenant; product category and tenant brand must belong to that same tenant.
- Brand records are tenant-owned in this phase; a shared global brand catalogue requires a separate shared-reference design before enabling cross-tenant references.
- SKUs and barcodes are unique within a tenant.
- Each product requires at least one variant.
- Store assortment can only reference a product already enabled in the tenant assortment.
- UOM reference rows are global; new UOM creation is not exposed to tenant APIs.
- Media API stores metadata only. Binary upload, signed URL generation, object scanning and lifecycle deletion are not implemented in this phase.
- Product is initially created as `draft`; activation workflow is deferred to pricing/tax validation phase.

## Migration
`202611240005-product-catalogue.sql` follows migrations P01-P05.

## Acceptance checklist
- [ ] Apply all migrations to a clean PostgreSQL database.
- [ ] Verify category parent must belong to same tenant.
- [ ] Verify tenant A cannot read or mutate tenant B products, variants, media or assortment.
- [ ] Verify global brand can be referenced while tenant-specific brand cannot cross tenants.
- [ ] Verify duplicate SKU/barcode is rejected within tenant.
- [ ] Verify duplicate SKU in another tenant is permitted.
- [ ] Verify store assortment requires tenant-enabled product and same-tenant store.
- [ ] Verify media size/type constraints.
- [ ] Run TypeScript build, API tests and database-backed integration suite.

## Known limitations
- Product update/archive APIs and category/brand CRUD APIs are not yet exposed.
- Product variant update/bulk operations and barcode label workflows remain future work.
- Product image binary upload and S3-compatible signed upload/download integration are not implemented.
- Product import/export (CSV/Excel), validation preview and job processing remain open.
- Product activation should later validate tax/pricing/inventory requirements.
- Catalogue tests are contract-level placeholders; PostgreSQL RLS integration tests remain pending.


## GR-02 lifecycle remediation update

GR-02 adds category and brand list/create/update/archive APIs, product update/archive/reactivation, and activation prerequisites for tax code, active variant, active category/brand and active base UOM. Variant lifecycle/bulk/barcode operations, complete UI workflows, product media binary pipeline and pricing/tax quote eligibility remain open.
