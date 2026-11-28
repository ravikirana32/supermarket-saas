# GR-02 — Final Delivery Report

**Status:** COMPLETE — source implementation delivered.
**Baseline:** P30 + RH-01 + RH-02 + RH-03 + GR-01 + all GR-02 increments.

## Organization and store implementation
- Organization create/list/update/archive and member list/assignment/status/removal APIs with tenant scoping, permission checks, MFA step-up and audit events.
- Invitation create/list/revoke/accept with 256-bit random capability, SHA-256 token storage, expiry, authenticated email match and atomic tenant/organization membership provisioning. Raw invitation tokens are not returned in API responses.
- Invitation creation writes an email notification to the transactional outbox. The generic provider worker claims with `FOR UPDATE SKIP LOCKED`, recovers expired leases, uses provider idempotency keys, retries with exponential backoff and stops after the configured maximum attempts.
- Signed provider status callback validates HMAC, a five-minute timestamp window and unique provider event ID; delivered, bounced and complaint events update outbox delivery status.
- Store onboarding UI/API, store profile, registered address, operating-hours replacement, membership/role management and lifecycle dependency guards. Store closure/inactivation is blocked by open cash shifts or active orders; reopening requires an active parent organization.

## Catalogue implementation
- Product/category/brand/variant/barcode create/read/update/archive/reactivate workflows and tenant administration UI.
- Product activation requires an active tenant tax code, at least one currently effective tax rate, active variant/category/brand/base UOM and active price-list coverage for every active variant. Tax rate lookup is tenant-scoped and currently accepts any state-specific rate effective today; final transaction tax is still resolved by the existing pricing engine at quote time.
- Bounded product/category/variant JSON bulk imports (maximum 500 rows) return per-row results; category, product and variant CSV exports are bounded to 10,000 rows.
- Product CSV upload supports a documented fixed header mapping, 900 KB/500-row cap, non-mutating preview validation and separate commit operation. It does not claim XLSX import or arbitrary user-defined field mapping.

## New API and worker surfaces
- `POST /api/catalogue/categories/bulk-import`
- `POST /api/catalogue/products/:productId/variants/bulk-import`
- `GET /api/catalogue/categories/export`
- `GET /api/catalogue/products/:productId/variants/export`
- `POST /api/catalogue/products/import-csv` with `mode=preview|commit`
- `POST /api/notifications/email/status` signed provider callback
- `pnpm notifications:worker` starts the generic notification outbox worker.

## Configuration
- `CUSTOMER_APP_URL` or `PUBLIC_APP_URL` supplies invitation URL origin.
- `EMAIL_PROVIDER_URL` and `EMAIL_PROVIDER_API_KEY` configure the generic email provider endpoint. The endpoint receives `{to, template, data}` and an `idempotency-key` header.
- `EMAIL_WEBHOOK_SECRET` signs canonical callback text `eventId.outboxId.status.timestamp` as HMAC-SHA256; provider sends `x-email-webhook-signature: sha256=<hex>`.
- `DATABASE_URL`, `NOTIFICATION_POLL_MS` and `NOTIFICATION_BATCH_SIZE` configure the worker. Provider-specific template rendering and credentials are deployment configuration, not hard-coded.

## Remaining boundary
- GAP-236: optional tenant-configurable invitation approval policy/approver workflow is moved to GR-12. Invitations are currently initiated only by users authorized with `organization.invite.manage`; there is no unauthorised public invitation path.
- XLSX import is not included; CSV fixed-header preview/commit is supported.
- Email delivery requires a configured provider and has not been live-tested in this environment.
- User-requested runtime, semantic build, database apply/rollback, RLS, API integration and E2E verification remain deferred.

## Gap closeout
- Current master register: 234 unique gap IDs — 114 OPEN, 103 PARTIAL, 17 RESOLVED; 217 outstanding.
- GAP-020, GAP-029, GAP-031, GAP-234 and GAP-235: RESOLVED at source level.
- GAP-236: OPEN, assigned to GR-12 (optional invitation approval workflow).
- Exact current master register counts are recorded in `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`.
