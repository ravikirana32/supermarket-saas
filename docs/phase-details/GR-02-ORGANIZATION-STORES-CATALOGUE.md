# GR-02 — Organization, Stores and Catalogue Lifecycle

## Objective
Complete the organization/store administration and core catalogue lifecycle foundations left incomplete after P04/P06. This remediation phase is separate from P01–P30 and preserves their baseline.

## Delivered in initial increment and increment 2

### Organizations
- Tenant-scoped organization list/create/update/archive APIs.
- Archive is blocked while active or suspended stores remain attached.
- Tenant-scoped organization-member list, assignment/status update and removal APIs.
- Organization member records now carry tenant_id, status and forced RLS.
- Mutations require persisted `organization.manage` permission, recent MFA and append-only audit events.

### Stores
- Store profile update for name, timezone, currency, locale, GSTIN and contact information.
- Store address list and address-type upsert APIs.
- Operating-hours read and atomic full-week replacement API; requires exactly one entry for each weekday and validates closed/open time semantics.
- Store member suspension removes store-role assignments first.
- Store-scoped access uses active store membership; tenant identity is resolved from authenticated context.

### Catalogue
- Category list/create/update/archive APIs.
- Brand list/create/update/archive APIs.
- Product update/archive/reactivation API.
- Product activation requires a tax code, at least one active variant, active assigned category/brand and active base UOM.
- Product archive disables tenant assortment; explicit reactivation restores it after activation validation.
- Mutations use recent MFA, persisted permissions and audit events.

## API summary

- `GET/POST /api/organizations`
- `PATCH /api/organizations/:organizationId`
- `POST /api/organizations/:organizationId/archive`
- `GET /api/organizations/:organizationId/members`
- `PUT/DELETE /api/organizations/:organizationId/members/:userId`
- `PATCH /api/stores/:storeId`
- `GET/PUT /api/stores/:storeId/addresses`
- `GET/PUT /api/stores/:storeId/operating-hours`
- `DELETE /api/stores/:storeId/members/:userId` (suspends membership)
- `GET/POST /api/catalogue/categories`, `PATCH /api/catalogue/categories/:categoryId`, `POST /api/catalogue/categories/:categoryId/archive`
- `GET/POST /api/catalogue/brands`, `PATCH /api/catalogue/brands/:brandId`, `POST /api/catalogue/brands/:brandId/archive`
- `PATCH /api/catalogue/products/:productId`

## API summary — increment 2
- `POST /api/organizations/:organizationId/invitations` (returns one-time token; email delivery deferred)
- `GET /api/organizations/:organizationId/invitations`
- `POST /api/organizations/:organizationId/invitations/:invitationId/revoke`
- `POST /api/organizations/invitations/accept` (authenticated; does not require pre-existing tenant membership)
- `GET/POST /api/catalogue/products/:productId/variants`
- `PATCH /api/catalogue/variants/:variantId`
- `POST /api/catalogue/variants/:variantId/archive|reactivate`
- `POST /api/catalogue/variants/:variantId/barcodes`
- `DELETE /api/catalogue/variants/:variantId/barcodes/:barcodeId`
- `POST /api/catalogue/variants/:variantId/barcodes/:barcodeId/reactivate`
- `PATCH /api/stores/:storeId/status` (tenant store-management permission and recent MFA)

## Migrations
- `202611250036-gr02-organization-store-lifecycle.sql`
- `202611250037-gr02-invitations-variants.sql`

## Remaining limitations
- Invitation creation/list/revoke and authenticated email-matched acceptance for users who are not yet tenant members are implemented with hashed one-time tokens and expiry. Outbound email delivery, retries, bounce handling and approval notifications remain open (GAP-234).
- Store address update is keyed by address type; the schema permits historical duplicate address types and the API updates all matching rows. A data-cleanup policy is needed before adding a uniqueness constraint.
- Store operating-hours API replaces all seven weekdays atomically; holiday calendars, date-specific overrides and overnight opening intervals remain.
- Store inactivation/suspension/closure is blocked while cash shifts are open or commerce orders remain in active fulfilment states; reactivation requires an active parent organization. Inventory-specific and subscription-specific closure policy remains for future review.
- Product variant create/read/update/archive/reactivation and typed multi-barcode alias lifecycle are implemented. Bulk import/export remains open (GAP-235).
- Product activation validates required catalogue references but does not replace the tax/pricing quote engine or legal GST validation.
- Category/brand archive guards active product references; historical references are retained.
- Full web/superadmin/POS/mobile UI workflows remain incomplete.
- PostgreSQL migration execution, semantic typecheck/build, integration tests, RLS tests and E2E are deferred by user request.

## Acceptance criteria still to execute locally
- Apply migrations 036 and 037 on clean and upgraded databases.
- Verify tenant RLS for organizations and organization members.
- Verify archive is rejected while active/suspended stores exist.
- Verify organization member assignment rejects users outside the tenant.
- Verify store address/hour operations cannot cross tenant/store boundaries.
- Verify operating-hours validation and transaction rollback.
- Verify product activation rejects missing tax code, active variant, active category/brand or UOM.
- Run API semantic typecheck, Vitest, UI tests and E2E.


## Increment 2 data and security behavior
- Invitation acceptance uses a dedicated authenticated router mounted before tenant-context middleware, because an invitee cannot yet be a tenant member. A transaction-local token-hash RLS gate reveals only the invitation matching the supplied 256-bit bearer token; tenant context is set before tenant membership and organization membership writes.
- The invited account email must exactly match the normalized invitation email. Acceptance provisions tenant and organization membership in one transaction. No tenant role is granted automatically; a tenant administrator assigns least-privilege roles separately.
- Invitation acceptance is rate-limited. The raw token is returned once to the authorized inviter; it is not stored. Outbound mail delivery is not present.
- Variant barcode aliases are tenant-unique; only one active primary alias is permitted per variant. Legacy single barcode values are backfilled. Archiving a variant deactivates its aliases; reactivation is explicit and does not silently restore primary status.
- Store status transitions check for open cash shifts and active commerce orders. Store reopen is denied when the parent organization is inactive or archived.


## Increment 3 — administration workspace and product bulk operations

- Tenant-authenticated administration workspace: organizations, stores, products, categories and brands.
- Organization create/list/rename/archive; store browse/profile/status; product browse/rename/status; category and brand browse/create/rename/archive.
- `POST /api/catalogue/products/bulk-import`: up to 500 JSON product records, each validated against the normal product creation schema; per-row outcomes and audit event.
- `GET /api/catalogue/products/export`: CSV export, maximum 10,000 rows per request.
- Import is partial-success by design: each product is committed independently. CSV/XLSX upload, mapping/preview, category/variant bulk operations, full store onboarding UI, invitation email delivery and tax/price-book eligibility integration remain incomplete.
