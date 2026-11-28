# P04 — Organization and Stores

## Objective
Implement the business hierarchy under a tenant: organizations, store locations, operational settings, addresses, operating hours, warehouse associations, and store-level user access.

## Delivered
- `store.stores` with tenant/organization ownership, unique tenant store code, store type/status, timezone, currency, locale and GSTIN/contact fields.
- Store addresses with registered/billing/shipping type, Indian address fields, country code and optional coordinates.
- Weekly operating-hour records with closed-day and time validation.
- Store memberships constrained to active tenant membership.
- Store-role assignments tied to a store membership.
- Organization-scoped warehouse records with optional store association.
- Tenant-safe composite foreign keys.
- RLS policies for all six tenant-owned store tables.
- Store create/list/status and membership assignment API foundations.
- Store context middleware and store-level permission resolver.

## API
All routes require authentication and resolved tenant context:
- `GET /api/stores?organizationId=<uuid>` — requires `store.read`.
- `POST /api/stores` — requires `store.create`; creates store and registered address atomically.
- `PATCH /api/stores/:storeId/status` — requires active store membership and `store.update`.
- `POST /api/stores/:storeId/members` — requires active store membership and `store.members.manage`.

## Data/security rules
- Client tenant/store identifiers are selectors only, not authorization evidence.
- Store creation checks organization belongs to the resolved tenant.
- Store membership requires existing active tenant membership.
- Composite tenant foreign keys prevent cross-tenant organization/store references.
- All tenant-owned store tables use RLS via transaction-local `app.tenant_id`.
- Tenant timezone, currency and locale are explicit store attributes; defaults are `Asia/Kolkata`, `INR`, `en-IN` and must be reviewed per store.

## Migration
`202611240003-organization-stores.sql` follows P01/P02/P03 migrations.

## Acceptance checklist
- [ ] Apply all migrations to a clean PostgreSQL database.
- [ ] Create multiple organizations and stores in one tenant.
- [ ] Reject a store whose organization belongs to another tenant.
- [ ] Reject store membership for a user who is not an active tenant member.
- [ ] Verify users cannot access a store without active store membership.
- [ ] Verify tenant A cannot read/write tenant B stores, addresses, hours, memberships, roles or warehouses.
- [ ] Verify operating-hours constraints and duplicate store codes.
- [ ] Run API typecheck/tests and endpoint integration suite.

## Known limitations (updated after GR-02 initial delivery)
- Organization create/list/update/archive and organization-member list/assignment/status/removal APIs are now delivered in GR-02. External invitations for users not yet in the tenant, acceptance/expiry and notification delivery remain.
- Store profile update, address list/upsert and operating-hours read/atomic seven-day replacement APIs are now delivered in GR-02. Holiday calendars and date-specific overrides remain.
- Store-role assignment API is delivered in GR-01; full role lifecycle and store UI workflows remain.
- Warehouse CRUD/inventory workflows are foundations only; inventory operations belong to later phases.
- Audit event writes are not yet connected to store mutations.
- Tests are contract-level placeholders; live PostgreSQL RLS integration tests remain pending.
