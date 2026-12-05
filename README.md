# Supermarket SaaS — Cumulative Development

Current delivered cumulative source phase: **P701 — Provider dispute identity guard source correction** The original product roadmap foundation remains P01–P30; subsequent P31+ releases are cumulative gap-remediation increments, and P221+ releases track runtime and production-readiness validation.

**Current implementation scope: Section F P298 onward.** Section E P291–P297 source implementation is complete. P298 adds direct Razorpay Standard Payment Links for authenticated and guest checkout. Customer mobile, discovery, SaaS administration, retention analytics, marketplace discovery scalability, referral reward integrity and privacy lifecycle are implemented at source level. User-deferred migrations, builds, tests, PostgreSQL/RLS, provider, browser/mobile and device acceptance remain unverified. Section D acceptance is tracked separately in `docs/runbooks/P288-P290-acceptance-matrix.md`.

See:
- `P29-DELIVERY-REPORT.md`
- `docs/phase-details/P29-INTEGRATED-FINANCE.md`
- `docs/roadmap/MASTER-ROADMAP.md`
- `docs/roadmap/PHASE-TRACKER.md`
- `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`

Cumulative archives preserve previous phases. Source delivery does not imply runtime or production verification; consult each phase report.

## Latest Section F checkpoint — P701
The current Section F continuation is recorded in `docs/roadmap/CONTINUATION-STATE.md`. P643–P670 extend commerce dispute provider polling with snapshot validation, stream/resource cleanup, strict timestamps, base-path-safe endpoint construction, canonical event hashing and financial-field type guards. Focused source contracts have been authored; they have not been executed. P695–P701 strengthen provider submission identity correlation, redact credentials/URLs/email from provider diagnostics, and enforce dispute identity correlation in provider submit and status responses. The next phase is P701. The aggregate source-contract command is `npm run test:commerce-dispute-poll-contracts` from `backend/api`; operational configuration and recovery guidance are in `docs/runbooks/commerce-dispute-provider-polling.md`. Local dependency installation, tests, typecheck/build, migrations, PostgreSQL/RLS, provider sandbox, browser/mobile and production certification remain owner-deferred. Section F is still in progress and the product is not certified complete.


Current activity: Section E source implementation is complete through P297; Section F P298–P321 source implementation is delivered. P300 adds chargeback reserve/release/write-off journals and a tenant-configured dispute evidence retention/legal-hold lifecycle. P301 adds durable marketplace saga crash recovery; P302 adds a permission-gated cross-store marketplace operations console; P303 adds Store Admin delivery configuration, service-zone and slot management; P304 adds driver availability and shift scheduling; P305 adds polygon delivery geofences; P306 adds workload-balanced multi-driver dispatch; P307 adds customer-visible delivery tax breakdown and print summary; P308 adds customer delivery issue intake and Store Admin resolution; P309 adds weekly recurring slot calendars and holiday closures; P310 adds MFA-protected return inspection, per-line quantity controls, idempotent inventory restocking or disposal; P311 adds governed scheduled Razorpay Payment Link reconciliation and safe late-capture convergence; P312 adds sequential partial marketplace captures and cumulative child allocation; P313 adds an MFA-protected legacy saga review and evidence-based disposition workbench; P314 adds hashed driver invitations, authenticated acceptance and driver profiles; P315 adds timezone-aware recurring driver shifts and availability generation; P316 adds Polygon/MultiPolygon topology validation and checkout matching; P317 adds an interactive Store Admin map editor for service-zone boundaries and holes; P318 adds optional OSRM road-aware stop sequencing and ETA estimates with explicit fallback; P319 adds delivery lifecycle notifications and durable 24-hour/2-hour slot reminder jobs; P320 adds immutable supplier-return receipt and accepted/rejected quantity evidence. Local migrations, builds, tests, PostgreSQL/RLS, storage gateway and browser acceptance remain deferred and are not certified. The master gap register distinguishes open/partial source work from user-deferred validation. Production remains RELEASE_BLOCKED until local builds/tests/migrations, PostgreSQL/RLS, provider, browser/mobile and operational acceptance are evidenced. GitHub Actions remain manually disabled.


## P19 — Offline synchronization

P19 adds terminal-bound sync transport, replay-aware event inbox, cursor/conflict schema, local Electron JSONL event journal and manual queue synchronization UI. Uploaded events remain `review_required`; offline sales settlement, store-edge inventory authority and catalogue/pricing/tax delta replication are not yet complete. See `P19-DELIVERY-REPORT.md` and `docs/phase-details/P19-OFFLINE-SYNCHRONIZATION.md`.


## P20 — Store Ecommerce

P20 adds a white-label store storefront foundation and independent React/Vite app under `apps/storefront`. Configure a store using the authenticated `PUT /api/stores/:storeId/storefront` API, publish it using the status API, and serve the frontend at `/{tenantSlug}/{storefrontSlug}/{storeCode}`. Public endpoints provide category/product discovery, indicative stock availability and server-derived ecommerce pricing. Cart and checkout remain P21 scope; see `P20-DELIVERY-REPORT.md`.


## P21 — Commerce Engine

P21 adds authenticated persistent customer carts, server-priced ecommerce checkout, tenant-scoped orders and stock reservations, signed payment callbacks, customer order history/cancellation and store fulfilment APIs. See `P21-DELIVERY-REPORT.md` and `docs/phase-details/P21-COMMERCE-ENGINE.md`. Provider SDK initiation, guest checkout, promotions, delivery fee/slot engine and storefront UI integration remain tracked gaps.

## P22 — Customer Mobile App

P22 adds a common React Native + Expo marketplace app under `apps/customer-mobile`. It supports tenant-member sign-in with secure token storage, published storefront selection, product/category search and product details, persistent carts, server-priced delivery COD checkout, and order history/detail timelines. Online payment is intentionally blocked until a real PSP session flow is implemented. Customer registration, global store discovery, address book and push notifications remain open; P23 adds tenant-branded native build configuration. See `P22-DELIVERY-REPORT.md` and `docs/phase-details/P22-CUSTOMER-MOBILE-APP.md`.

Run from `apps/customer-mobile` with `npm install` then `npx expo start`. Configure the API base URL ending in `/api`; on a physical device use the host machine's LAN address. A valid tenant member login and published store slug/code are required.


## P23 — Branded Tenant Mobile Apps

P23 extends the shared Expo customer app into tenant-specific Android/iOS app builds without source forks. Configure brand identity, theme colours, app scheme, unique Android package and iOS bundle IDs in a tenant JSON profile. Use `node scripts/validate-brand-config.mjs branding/my-store.json` and `node scripts/build-tenant.mjs branding/my-store.json preview` from `apps/customer-mobile`. EAS CLI/project credentials and platform signing are required. Custom-scheme and HTTPS store deep links prefill tenant/store selection; verified links still require tenant-domain association files and device qualification. See `P23-DELIVERY-REPORT.md` and `docs/phase-details/P23-BRANDED-MOBILE.md`.


## P24 — Customer Experience

P24 adds invitation-based customer registration using one-time high-entropy invitation tokens, a least-privilege customer role, password-reset token issue/consume endpoints with session revocation, customer profile update, saved address CRUD, order-update/marketing preferences, versioned consent records, personal-data export and account-deletion request APIs. The customer Expo app exposes invitation acceptance, password recovery, profile/address management, preferences and privacy actions. A notification outbox is provided, but no worker or provider credentials are bundled; password reset email/SMS and push delivery are not operational until configured. Deletion is a review workflow and does not immediately erase transaction records. See `P24-DELIVERY-REPORT.md` and `docs/phase-details/P24-CUSTOMER-EXPERIENCE.md`.

Apply migration `database/migrations/202611240020-customer-experience.sql` after P21 migration. Customer invitation creation requires an authenticated tenant user with `commerce.order.manage`; it returns the raw invitation token once. Customer registration requires the matching invited email or phone, a password of at least 10 characters, and explicit Terms/Privacy acceptance. Password-reset requests return a generic response; a notification worker/provider must deliver the reset token from the protected outbox before the customer can consume it.


## P25 — Marketplace Store Discovery

P25 adds a public cross-tenant marketplace store discovery API and mobile store selection. Search supports store/name/locality, city, state, postal code, store type, configured discovery category, delivery/pickup, featured status, open-now and optional coordinate/radius filters. Public results include published storefront details, store location, contact, operating-hour summaries, current-open calculation, fulfilment flags, minimum order, optional distance and delivery-serviceability hints. A tenant-scoped discovery profile API lets authorized store managers configure marketplace visibility, accepting-orders status, featured placement, categories, service cities/postal codes, approximate delivery radius and customer instructions. Only active stores with published storefronts and marketplace visibility are returned.

New migration: `database/migrations/202611240021-store-discovery.sql`. Store managers with `storefront.discovery.manage` can manage `GET/PUT /api/stores/:storeId/discovery`. Public endpoints are `GET /api/public/marketplace/stores` and `GET /api/public/marketplace/stores/:tenantSlug/:storeSlug/:storeCode`. The common Expo app now searches by store/locality and city, filters delivery/pickup and lets the customer select a discovered store. The old direct tenant/store slug/code selection remains as a fallback.

Delivery serviceability is informational only: configured city/postal/radius matches are hints and are not an authoritative delivery promise. Checkout still requires server-side address/serviceability validation, which is tracked for P25/P28. Search currently enumerates active tenants sequentially and is a foundation, not a high-scale federated search index. Store hours are read-only summaries; hours/holiday management remains open. See `P25-DELIVERY-REPORT.md` and `docs/phase-details/P25-STORE-DISCOVERY.md`.


## P26 — Marketplace Ordering

P26 adds authenticated existing-account invitation linking across tenants. A customer can join another participating store using an invitation that matches the email/phone on their signed-in global identity; the flow reuses the existing identity and password, grants only the customer role, records consent and rejects expired/replayed invitations. The common customer app exposes the linking flow and connects marketplace store discovery to the existing single-store catalogue, persistent cart, server-priced COD checkout and order tracking. Checkout idempotency keys remain stable across retries. Online PSP checkout remains disabled until a real provider session/redirect/return integration exists. P25 delivery-area hints are not treated as a delivery guarantee. See `P26-DELIVERY-REPORT.md`, `P26-IMPLEMENTATION-CHECKLIST.md` and `docs/phase-details/P26-MARKETPLACE-ORDERING.md`.


## P27 — Multi-store Ordering

P27 adds a cross-tenant marketplace parent order with one tenant-scoped child order per participating store. Customers can save separate store carts, then place one consolidated COD delivery order across 2–10 stores. Each child uses the existing P21 server-side price/tax quote, stock reservation and store fulfilment lifecycle; child orders are marked with the marketplace channel. Parent records are isolated by authenticated global user RLS. The orchestration uses a saga: child checkouts are committed per tenant and compensating cancellations are attempted if a later child fails; failed compensation is flagged for reconciliation. All stores must use the same currency. Online split payments, multi-store pickup, FX, authoritative delivery zones/fees/slots/capacity and automated saga recovery are not included. See `P27-DELIVERY-REPORT.md`, `P27-IMPLEMENTATION-CHECKLIST.md`, `P27-VERIFICATION-REPORT.md` and `docs/phase-details/P27-MULTI-STORE-ORDERING.md`.

Apply migration `database/migrations/202611250022-marketplace-parent-orders.sql` after the P25 store discovery migration. The authenticated cross-tenant API is `POST /api/marketplace/orders`, `GET /api/marketplace/orders` and `GET /api/marketplace/orders/:parentOrderId`. Each cart tenant must already have an active customer membership. The mobile app exposes a saved multi-store basket and consolidated COD delivery checkout.


## P28 — Delivery Platform

P28 adds authoritative delivery serviceability and operations. Configure a store using `PUT /api/stores/:storeId/delivery/config`, create city/state/postal or GPS-radius service zones using `POST /api/stores/:storeId/delivery/zones`, and generate capacity-managed slots using `POST /api/stores/:storeId/delivery/slots/generate`. Delivery checkout now requires an enabled profile and matching active zone; the server calculates delivery fees and reserves optional/mandatory slots in the same transaction as order creation. Customer quote and slot APIs are `POST /api/commerce/delivery/quote` and `GET /api/commerce/delivery/slots`. Store delivery queue, driver assignment and status APIs are documented in `docs/phase-details/P28-DELIVERY-PLATFORM.md`.

Each delivery order receives a tracking code and append-only event timeline. Drivers must be active store members and can update only assigned jobs. Customer order detail includes delivery tracking, including each child leg in marketplace parent orders. Mobile app supports optional GPS permission, slot selection and server-calculated fee preview. Install `expo-location` as part of the customer mobile dependency install before native builds.

Migration: `database/migrations/202611250023-delivery-platform.sql` after P27. Delivery is blocked until the store configures an enabled profile and at least one service zone. Admin UI, dedicated driver app, route optimization, proof of delivery and carrier integrations remain open. Runtime PostgreSQL and device verification remain pending.


## P29 — Integrated Finance

P29 introduces a tenant functional currency, chart of accounts, fiscal periods, double-entry journals and linked reversal journals. Initialize once with `POST /api/finance/initialize` and a chosen functional currency. Create/post manual journals with `/api/finance/journals`; post POS bills or completed/paid commerce orders using `/api/finance/source-postings`. Finance journals are tenant-isolated and immutable after posting.

Supplier invoices and partial/full payments are available through `/api/finance/supplier-invoices` and `/api/finance/supplier-invoices/:invoiceId/payments`. PSP settlement batches require exact allocations to confirmed non-cash tenders/order payments before reconciliation. Inventory valuation snapshots verify every supplied variant quantity against warehouse stock and post a warehouse-dimensioned GL adjustment. Marketplace commission policies, child-order accruals and payouts are supported.

Reports: `/api/finance/reports/trial-balance`, `/api/finance/reports/financial-summary`, `/api/finance/reports/gst-summary`. Delivery profiles now accept `deliveryTaxCodeId`; non-zero delivery fees require an active service tax code with an effective destination-state tax rate. Checkout includes delivery GST and its CGST/SGST/IGST/cess split in the order total and finance journals.

Migration: `database/migrations/202611250024-integrated-finance.sql` after P28. The tenant ledger is single-functional-currency until FX is implemented. Source posting is explicit/API initiated, not automatic. Inventory valuation is an import/snapshot, not FIFO cost layers or automatic COGS. Finance admin UI, statutory GST filing and runtime verification remain open.


## P30 — SaaS Commercialization

P30 adds normalized plan entitlements, idempotent tenant usage metering, subscription invoice and credit-note records, pending payment attempts and HMAC-verified provider payment confirmation. A protected lifecycle operation handles overdue subscriptions, a seven-day grace period, suspension and expired trials. Tenant domain verification and per-tenant feature flags are included; AI remains disabled by default. The initial superadmin overview app is under `apps/superadmin`.

Migration: `database/migrations/202611250030-saas-commercialization.sql` after P29. Platform routes require persisted platform permissions; tenant routes require tenant permissions. Subscription invoices are not yet posted to a platform GL, and tax amounts are explicitly supplied rather than calculated. Automated renewals, proration, PSP initiation, dunning, DNS/TLS, accounting integration and runtime verification remain open. See `P30-DELIVERY-REPORT.md`, `P30-IMPLEMENTATION-CHECKLIST.md`, `P30-VERIFICATION-REPORT.md` and `docs/phase-details/P30-SAAS-COMMERCIALIZATION.md`.


## Post-P30 runtime hardening

RH-01 adds `scripts/release-preflight.mjs` (`pnpm release:preflight`), corrects P30 platform plan permission inheritance, repairs the payment adapter secret example, and aligns CI with pnpm 10. RH-02 adds `scripts/dependency-preflight.mjs`, requires frozen-lockfile CI installation, and expands checks across API, storefront, superadmin, POS and customer mobile packages. See `RUNTIME-HARDENING-PLAN.md`, `RH-01-VERIFICATION-REPORT.md`, `RH-02-HARDENING-PLAN.md` and `RH-02-VERIFICATION-REPORT.md`. Runtime checks remain blocked until a real pnpm lockfile and dependencies are available and PostgreSQL/Redis test services can run.


## Database migrations and RH-03 verification

Use a clean PostgreSQL database for the initial migration chain. Set `DATABASE_URL`, ensure `psql` is installed, then run `pnpm db:migrate` followed by `pnpm db:verify`. The migration runner records SHA-256 checksums in `public.schema_migrations` atomically with each migration and refuses modified historical files. It is not a baseline/import tool for databases previously migrated outside this runner. CI provisions PostgreSQL 16/PostGIS and Redis 7 and runs the migration chain plus an idempotent rerun. Structural checks do not replace tenant-isolation, trigger, rollback, concurrency, or API integration tests.


## Gap remediation
The P01-P30 source roadmap is retained. GR-01 through GR-12 track post-roadmap gap remediation. GR-01 source implementation is COMPLETE; runtime validation is deferred. See `GR-01-DELIVERY-REPORT.md`, `GR-01-IMPLEMENTATION-CHECKLIST.md` and `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md`.


## Gap remediation update — GR-01 final closeout

GR-01 source implementation is COMPLETE. MFA login and step-up, tenant/platform/store RBAC, secure superadmin bootstrap, shared distributed rate limiting, append-only security events, refresh-token replay protection and tenant-scoped session revocation are implemented. Current register after GR-02 increment 3: 233 entries — 114 OPEN, 107 PARTIAL, 12 RESOLVED (221 outstanding). Runtime, database, semantic typecheck and E2E validation remain deferred.

## GR-01 security administration

- MFA-enabled users complete `POST /api/auth/mfa/verify-login` with the challenge token and TOTP/recovery code returned by password login.
- Sensitive RBAC mutations require MFA verified within the preceding 10 minutes; trusted-device bypass is not provided.
- Platform security event history is available through `GET /api/platform/security/events` to users with `platform.security.events.read`.
- Bootstrap the first platform administrator only after creating the identity user: set `BOOTSTRAP_SUPERADMIN_USER_ID` and `DATABASE_URL`, then run `pnpm security:bootstrap-admin` once. For an existing tenant with no roles, set `BOOTSTRAP_TENANT_ID` and `BOOTSTRAP_TENANT_OWNER_USER_ID`, then run `pnpm security:bootstrap-tenant-owner` once. New tenants assign the supplied owner automatically. Both commands refuse unsafe repeat execution.
- Authentication throttling keys by client IP and normalized login/challenge identity and uses the shared PostgreSQL `platform.api_rate_limit_buckets` table, so counters are shared across API instances.
- `MFA_ENCRYPTION_KEY` must be set in the deployment secret manager; never commit the real value.
- Tenant suspension blocks existing sessions only for that tenant; other tenant sessions remain active. A new login is required after reactivation.


## GR-02 organization/store/catalogue lifecycle

GR-02 is IN PROGRESS. Initial source increment delivers tenant-scoped organization lifecycle/member APIs, store profile/address/operating-hours APIs, product category/brand lifecycle APIs and product activation preconditions. See `GR-02-DELIVERY-REPORT.md`, `GR-02-IMPLEMENTATION-CHECKLIST.md`, `GR-02-VERIFICATION-REPORT.md` and `docs/phase-details/GR-02-ORGANIZATION-STORES-CATALOGUE.md`. Current master register: 233 unique entries — 114 OPEN, 107 PARTIAL and 12 RESOLVED (221 outstanding).


### Gap remediation — GR-02 increment 2
Organization invitation create/list/revoke/accept, tenant-safe membership provisioning, store lifecycle dependency guards, and product variant/multi-barcode lifecycle are implemented at source level. Outbound email, complete administration UI, bulk catalogue operations and tax/pricing activation integration remain tracked as GAP-234/GAP-235. Runtime and E2E checks remain deferred.


### Gap remediation — GR-02 increment 3

The administration workspace now supports organization, store, product, category and brand browsing/lifecycle actions. Product bulk JSON import (500 rows) and CSV export (10,000 rows) are available. See `GR-02-DELIVERY-REPORT.md`. GAP-235 is PARTIAL; invitation delivery, full onboarding UI, bulk category/variant workflows and tax/pricing eligibility remain.


## GR-02 organization invitation delivery

Invitation creation writes a one-time token payload to `identity.notification_outbox` in the same transaction as the invitation. Set `CUSTOMER_APP_URL`, `EMAIL_PROVIDER_URL`, `EMAIL_PROVIDER_API_KEY` and `EMAIL_WEBHOOK_SECRET` in the deployment environment. Optional SMS delivery uses `SMS_PROVIDER_URL` and `SMS_PROVIDER_API_KEY`. Start the worker with `pnpm notifications:worker` from the repository root. The worker claims only configured channels; each configured provider endpoint receives a JSON POST `{to, channel, template, data}` and an `idempotency-key` header. A successful HTTP response records provider acceptance, not final handset/inbox delivery. Provider delivery callbacks POST to `/api/notifications/email/status` with `eventId`, `outboxId`, `status` (`delivered`, `bounced`, or `complained`), Unix `timestamp`, optional `providerMessageId`, and `x-email-webhook-signature: sha256=<hex>`. The HMAC-SHA256 canonical input is `eventId.outboxId.status.timestamp`. Provider credentials and live callback validation are deployment responsibilities.

## GR-02 catalogue import/export

Product CSV import accepts up to 500 rows / 900 KB. Required headers are `name`, `baseUomId`, `productType`, and `variantsJson`; optional headers are `description`, `categoryId`, `brandId`, `taxCode`, `hsnSacCode` (4/6/8 digit HSN/SAC code), and `isPerishable`. Call `/api/catalogue/products/import-csv` with `mode=preview` before `mode=commit`. Product/category/variant bulk JSON imports are also bounded to 500 rows and return per-row results. Product/category/variant CSV exports are bounded to 10,000 rows. Product activation requires an active tax code, at least one effective tax rate for today and active price-list coverage for every active variant.


## Gap remediation — GR-03
GR3-01 tax governance source implementation is delivered. See `GR3-01-DELIVERY-REPORT.md`, `GR3-01-IMPLEMENTATION-CHECKLIST.md`, and `GR3-01-VERIFICATION-REPORT.md`. Next is GR3-02 price-list lifecycle and precedence. Runtime/database/E2E validation remains deferred.


## Gap remediation status

- GR-01: COMPLETE (source implementation).
- GR-02: COMPLETE (source implementation).
- GR-03: COMPLETE (source implementation) — tax governance, server-derived place-of-supply, immutable document tax classification snapshots, price-list lifecycle/precedence, bulk price CSV/JSON operations, promotions/coupons and outward GST/HSN reporting.
- GR-04: NEXT — inventory and warehouse operations.
- Latest cumulative delivery: `supermarket-saas-P30-GR3-cumulative.zip`.
- Runtime, PostgreSQL execution, semantic typecheck, E2E, statutory GST review and production gates remain deferred; see `GR-03-VERIFICATION-REPORT.md` and the master open-gaps register.


## GR-05 batch, expiry, recall and valuation

The cumulative baseline includes GR5-01: FEFO batch reservations and batch-specific picking, serial lifecycle/traceability, batch-aware POS and ecommerce stock issue, POS returns to originating batches, FIFO cost layers, finance valuation posting, batch recall notification queueing and scheduled expiry alerts. See `GR-05-DELIVERY-REPORT.md` and `docs/phase-details/GR-05-BATCH-RECALL-VALUATION.md`. Run the expiry alert worker with `pnpm inventory:batch-expiry-alert-worker`.

## P119 — GR-07 concurrent on-call capacity assignment protection
P119 serializes automatic shift handover and acknowledgement-timeout re-escalation capacity decisions with a shared tenant/team transaction-scoped PostgreSQL advisory lock. The lock is acquired before aggregate workload reads and candidate selection; existing row locks, `SKIP LOCKED`, manual-assignment protection and capacity rules remain intact. Run `npm --prefix backend/api run verify:p119-oncall-capacity-concurrency` for source integration checks. The live PostgreSQL lock probe is `npm --prefix backend/api run test:notification-oncall-capacity-lock-postgres` and requires `DATABASE_URL`, `P118_TEST_TENANT_ID` and `P118_TEST_TEAM_ROLE_ID`. Live DB/multi-worker/RLS/E2E acceptance remains outstanding; GAP-108 remains PARTIAL.


## P120 — GR-07 worker recovery and operational resilience
P120 adds a shared tenant transaction wrapper for the automatic on-call handover and acknowledgement-timeout re-escalation workers. Transient PostgreSQL serialization, deadlock, lock-timeout and connection failures receive bounded retries on fresh connections; failed attempts roll back, connection resources are released, and worker counters are restored before retry. Lock/statement/idle-transaction waits are bounded. Run `npm --prefix backend/api run test:notification-oncall-worker-retry` and `npm --prefix backend/api run verify:p120-oncall-worker-recovery`. Live PostgreSQL fault injection, multi-worker stress, forced-RLS and full E2E remain outstanding; GAP-108 remains PARTIAL.


## Latest remediation checkpoint
- Latest source-delivered cumulative phase: P121 (GR-07 PostgreSQL fault-injection and worker recovery acceptance harness).
- Live PostgreSQL fault-injection is opt-in and remains pending until a dedicated disposable `P121_TEST_DATABASE_URL` is supplied.


## Latest remediation checkpoint
- Latest source-delivered cumulative phase: P122 (GR-07 PostgreSQL deadlock, serialization and connection-loss recovery harness).
- Live P122 PostgreSQL scenarios are opt-in and remain pending until a dedicated disposable `P122_TEST_DATABASE_URL` is supplied.


## P123 — GR-07 multi-worker and tenant-isolation acceptance harness
P123 adds an opt-in PostgreSQL integration harness using only `P123_TEST_DATABASE_URL`. It requires a non-superuser role without `BYPASSRLS`, creates a uniquely named disposable schema with FORCE RLS, and checks tenant read/write isolation, shared tenant/team lock serialization, capacity-boundary behavior, independent tenant locks, rollback after interrupted work and manual assignment preservation. Run `npm --prefix backend/api run verify:p123-oncall-multiworker-rls` for source checks. Run `npm --prefix backend/api run test:notification-oncall-p123-multiworker-rls` only against a dedicated disposable database with `P123_ALLOW_DATABASE_TESTS=true`. Live database, supervisor restart and full operator/browser E2E acceptance remain outstanding; GAP-108 remains PARTIAL.

## Latest remediation checkpoint
- Latest source-delivered cumulative phase: P125 (GR-07 on-call worker operational observability).
- P125 emits privacy-safe JSON run, tenant-batch, retry and retry-exhaustion telemetry for both on-call workers; run IDs correlate one-shot executions. The in-memory health projection is process-local only; durable run history, monitoring API/dashboard and deployed log/supervisor acceptance remain future work.
- Live P123 PostgreSQL tests remain opt-in and require a dedicated disposable `P123_TEST_DATABASE_URL`; they are not claimed as executed.


## P125 — GR-07 on-call worker operational observability
P125 adds a shared process-local telemetry helper to the automatic handover and acknowledgement-timeout workers. It emits unique run IDs, batch lifecycle/duration events, bounded retry and exhaustion events, aggregate counters and an in-memory last-successful-run projection. Tenant IDs, operator IDs, SQL text and raw error messages are excluded. Run `pnpm verify:p125-oncall-worker-observability` for source integration checks. Persistent run history, Superadmin monitoring UI/API, deployed log collector and production alerting remain future work; no gap status is promoted. See `docs/runbooks/notification-oncall-worker-observability.md`.


## P126 — GR-07 persistent on-call worker history
P126 persists on-call worker run summaries, tenant-scoped batch outcomes and retry history; adds forced RLS for tenant history, a permission-protected monitoring API and Superadmin views. Apply migration `202611260098-gr07-notification-oncall-worker-history.sql` before expecting durable history. Run `pnpm test:notification-oncall-p126-persistence-contract` and `pnpm verify:p126-oncall-worker-history` for source checks. Live PostgreSQL/RLS/API, crash-restart and browser acceptance remain outstanding; GAP-108 remains PARTIAL. See `docs/runbooks/notification-oncall-worker-history.md`.

### P127 — GR-07 on-call worker heartbeat and operational health
- Migration 099 persists worker heartbeat and operational health findings; configure `ONCALL_WORKER_HEARTBEAT_SECONDS`, `ONCALL_WORKER_DELAYED_SECONDS`, `ONCALL_WORKER_STALE_SECONDS` and `ONCALL_WORKER_RUNNING_STALE_SECONDS`.
- Schedule `pnpm --dir backend/api notifications:oncall-health-monitor` every minute after applying migrations. The monitor records stale/failed/unknown findings and resolves them after recovery.
- Superadmin Notification Delivery Operations displays worker health/findings; acknowledgement requires recent MFA and `platform.notifications.delivery.manage`.
- See `docs/runbooks/notification-oncall-worker-health.md`. Live PostgreSQL, scheduler, API authorization and browser E2E remain final validation.


## P128 — GR-07 worker health escalation and incident management
P128 turns persistent worker-health findings into auditable incidents with an acknowledgement SLA, active-user ownership, escalation and explicit resolution. Apply migration `202611260100-gr07-notification-oncall-health-incidents.sql` after migrations 098 and 099. Configure `ONCALL_HEALTH_ACK_SLA_MINUTES` (5–1440, default 15) and schedule `pnpm notifications:oncall-health-incident-escalation-worker` every minute. The escalation worker updates internal incident state only and does not send customer notifications. Acknowledgement, assignment and resolution require recent MFA and `platform.notifications.delivery.manage`. Run `pnpm verify:p128-oncall-health-incidents`. Live PostgreSQL, scheduler concurrency, API MFA/audit and browser E2E remain final acceptance tasks; GAP-108 remains PARTIAL. See `docs/runbooks/notification-oncall-health-incidents.md`.

## P129 — GR-07 incident escalation policies and analytics
P129 adds severity-specific worker-health incident policies, configurable acknowledgement SLA/escalation interval/maximum escalation count/cooldown, primary/backup/additional responders, auto-assignment, responder-ladder escalation, repeated-incident suppression, policy audit history, incident analytics and Superadmin policy configuration. Apply migration `202611260101-gr07-notification-oncall-escalation-policies.sql` after migration 100. Configure the policy through Notification Delivery Operations; policy writes require recent MFA and `platform.notifications.delivery.manage`. The escalation worker uses `FOR UPDATE SKIP LOCKED` and does not dispatch customer notifications. Run `pnpm test:notification-oncall-p129-escalation-policy-contract` and `pnpm verify:p129-oncall-escalation-policies`. Live PostgreSQL, scheduler concurrency, API authorization/audit, full builds and browser E2E remain final acceptance; GAP-108 remains PARTIAL. See `docs/runbooks/notification-oncall-health-escalation-policies.md`.


## Latest cumulative checkpoint — P235 (2026-11-29)
P235 is based on GitHub main commit P234. It adds read-only GitHub Actions runner recovery diagnostics, queue-stall/allocation-failure classification, sanitized JSON reporting, deterministic mocked-API tests, a local Mac runbook and a non-blocking quality-workflow artifact. See `P235-DELIVERY-REPORT.md`, `P235-IMPLEMENTATION-CHECKLIST.md` and `docs/runbooks/p235-actions-runner-recovery.md`. Source delivery does not mean tests or live runner recovery executed. Production remains blocked; P236 is next.


P321 hardens supplier invoice-to-PO matching with exact integer arithmetic, idempotent same-match replay, conflicting rematch protection and concurrent update conflict detection. Explicit GRN-level allocation and supplier credit/debit note workflows remain open; see GAP-204 and the phase tracker.


P322 adds explicit supplier invoice line to completed PO goods-receipt line allocation using accepted receipt quantities and immutable match evidence. Supplier credit/debit notes and remaining GAP-204 work remain open.


P323 adds supplier credit notes against accepted GRN allocations, AP/GST journals, idempotency, immutable tenant-isolated evidence and supplier payment balance reduction. Supplier debit notes, TDS and approval workflows remain open.


P324 requires supplier-accepted P320 return receipt evidence for supplier credit notes and caps credited quantities to accepted returns, with immutable evidence linkage. GAP-204 remains partial.


P325 adds supplier payment TDS withholding with server-calculated amount, liability posting, certificate evidence and idempotency conflict protection. Statutory tax configuration and sign-off remain tenant/accountant responsibilities.


P326 corrects supplier payment TDS input typing, credit-note-aware AP balances, idempotency compatibility and withholding constraints.


P327 corrects the supplier-payment TDS constraint-only migration and request validator. No local runtime validation is claimed.


P329 supports partial PSP settlement allocations across multiple batches while enforcing cumulative confirmed-source limits. Bank feed automation and provider/database runtime acceptance remain outstanding.


P330 corrects partial PSP settlement replay to avoid double-counting the replayed batch's own allocations.


P331 hardens the TDS request validator and Store Admin document idempotency key lifecycle for supplier credit notes and GRN matches.


P332 audits Section F source delivery through P331 and updates the master gap register without promoting unresolved functionality or deferred validation to complete. Section F remains in progress; see `docs/roadmap/SECTION-F-KICKOFF.md`.


P333 hardens configurable carrier integrations with bounded JSON and label responses and safer provider outcome classification. Named carrier integrations and rate-shopping/settlement remain outstanding.


P334 improves carrier compatibility for empty non-2xx error responses while retaining strict successful-response validation.


P335 adds supplier debit-note claim issuance and acknowledgement/rejection/settlement lifecycle against accepted supplier returns. Supplier credit notes remain the accounting posting source to prevent duplicate AP/GST journals.


P336 hardens supplier debit-note claims against overclaim and cumulative tax rounding across split GRN receipts.


P337 corrects supplier debit-note claim tax allocation and adds a split-claim rounding contract.


P338 adds database-enforced supplier debit-note claim state transitions, settlement caps and immutable settlement evidence.


P339 permits direct full settlement of acknowledged supplier debit-note claims when covered by one supplier credit note.


P340 corrects priority/status column placement for twelve Section F gap rows; source statuses remain PARTIAL and no global counts are recalculated.


P341 adds consolidated customer visibility for marketplace delivery legs across child stores, including tracking/status rollups while explicitly preserving the fact that courier dispatch, route and ETA are still independent per store. GAP-183/GAP-198 remain PARTIAL; see `docs/roadmap/SECTION-F-KICKOFF.md`.


P342 validates delivery serviceability and the requested slot for every child store before creating a marketplace parent-order saga, reducing avoidable partial multi-store checkouts. Shared courier/route/ETA remain open under GAP-183/GAP-198.


P343 introduces maker-checker supplier invoice approval with MFA, immutable tenant-isolated review evidence and a payment gate; existing invoices remain approved for compatibility. Supplier payment approvals and statutory TDS governance remain open under GAP-204.


P344 reconciles delivery gap status: GAP-183 is PARTIAL after P342's per-store serviceability preflight; GAP-198 remains OPEN because actual multi-store single-courier dispatch and shared route/ETA are not yet implemented.


P345 adds multi-store marketplace delivery slot-window coordination during preflight, rejecting incomplete or non-overlapping selected slots before parent-order creation. Slot capacity remains reserved per store; shared courier/route/ETA remain open (GAP-198).


P346 adds supplier payment maker-checker approval: requests queue under tenant isolation and a distinct MFA-verified finance user must approve/reject before the existing idempotent payment posting service executes. GAP-204 remains PARTIAL pending statutory TDS governance and supplier portal workflow.

P701 adds stale commerce dispute evidence dispatch recovery. The bounded tenant-scoped worker moves abandoned dispatching submissions to unknown/manual review without unsafe provider replay. See [dispatch recovery runbook](docs/runbooks/commerce-dispute-evidence-dispatch-recovery.md). Latest Section F phase: P701; next P701.


## Latest Section F checkpoint — P701
- P701 persists immutable, bounded provider evidence request snapshots and dispatches the exact committed snapshot; historical rows remain nullable and automatic resend remains disabled pending provider idempotency guarantees.
- Source contract authored, not executed. PostgreSQL/RLS, migration/rollback, build/typecheck, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP closure is claimed.


## Section F — P702 delivered scope
- Provider dispatch now reads back the JSONB request snapshot and verifies its canonical SHA-256 digest before outbound I/O. Integrity mismatch transitions the claim to unknown/manual review with an append-only diagnostic event; no provider call is made.
- Source contract authored, not executed. PostgreSQL/RLS, build/typecheck, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P703.


## Section F — P703 delivered scope
- Idempotent evidence-submission replay now verifies the stored request snapshot and canonical SHA-256 digest before returning a prior result. Corrupt snapshots fail closed; legacy submissions without snapshots are routed to manual review rather than silently treated as replay-safe.
- Source contract authored, not executed. PostgreSQL/RLS, typecheck/build, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P704.


## Section F — P704 delivered scope
- Stale-dispatch recovery events now include the immutable request snapshot SHA-256, or explicitly record that the digest is unavailable for a legacy row, improving manual-review correlation without exposing evidence payloads.
- Source contract authored, not executed. Worker runtime, PostgreSQL/RLS, concurrency and log/audit acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P705.


## Section F — P705 delivered scope
- Provider reconciliation now verifies any persisted request snapshot and digest before status lookup. Integrity mismatches are quarantined as unknown/manual review with an append-only event; provider lookup is suppressed. Historical legacy rows with both snapshot fields NULL remain eligible for provider-ID reconciliation.
- Source contract authored, not executed. PostgreSQL/RLS, build/typecheck, reconciliation concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P706.


## Section F — P706 delivered scope
- Provider response persistence is now fenced by the original dispatching state. If the recovery worker already moved the row to manual review, a late provider response is recorded as an append-only unknown event and cannot overwrite the recovered state or advance the dispute to evidence_submitted.
- Source contract authored, not executed. Race/failure injection, PostgreSQL concurrency, build/typecheck and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P707.


## Section F — P707 delivered scope
- Dispatch-start audit events now record the immutable request snapshot SHA-256, linking the original provider dispatch claim to subsequent recovery and reconciliation evidence without storing the request payload in the event stream.
- Source contract authored, not executed. Event persistence, audit retention, PostgreSQL/RLS and provider acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P708.


## Section F — P708 delivered scope
- Provider reconciliation outcome and error events now carry the original request snapshot SHA-256, or explicitly identify legacy rows without a digest, connecting provider lookup results to the exact submission request identity.
- Source contract authored, not executed. PostgreSQL/RLS, audit persistence/retention and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P709.


## Section F — P709 delivered scope
- Dispatch recovery worker summaries now distinguish legacy rows without immutable snapshots from snapshot-backed rows, alongside scanned and tenant-error counts, so operators can quantify which manual-review records have request-level forensic identity.
- Source contract authored, not executed. Worker runtime, PostgreSQL/RLS, log aggregation and operational dashboard acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P710.


## Section F — P710 delivered scope
- Dispatch recovery worker now emits a structured heartbeat on every poll, including zero-work cycles, with timestamp, poll interval, tenant count, stale dispatch count, legacy/snapshot-backed counts and tenant errors. Operators can distinguish a healthy idle worker from a silent/stalled process.
- Source contract authored, not executed. Scheduler/runtime, log collection/alerting, PostgreSQL/RLS and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P711.


## Section F — P711 delivered scope
- Dispatch recovery now emits a heartbeat even when active-tenant enumeration fails, explicitly surfacing the bounded error instead of producing a silent poll failure. Tenant processing remains isolated and is skipped safely when enumeration is unavailable.
- Source contract authored, not executed. Database outage/failure injection, worker runtime, alerting and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P712.


## Section F — P712 delivered scope
- Dispatch recovery now enumerates active tenants with a bounded, stable keyset cursor rather than loading the entire tenant population into memory. Page size is configurable and bounded; a mid-scan enumeration failure is reported in the heartbeat while already processed tenant results are retained.
- Source contract authored, not executed. Large-tenant runtime/performance, database pagination, failure injection and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P713.


## Section F — P713 delivered scope
- Added an authenticated, store-permission-scoped provider evidence manual-review queue for unknown submissions. It returns order/provider references, evidence deadline, provider submission reference, response code, reason, immutable request digest and timestamps, with a bounded limit and tenant transaction/RLS context.
- Source contract authored, not executed. API integration, PostgreSQL/RLS and Superadmin acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P714.


## Section F — P714 delivered scope
- Superadmin Commerce Disputes now has a store-scoped provider evidence manual-review queue showing unknown outcomes, order/provider identifiers, reason, HTTP response, evidence deadline, request snapshot digest and update time. The panel explicitly communicates that unknown outcomes are read-only and are never automatically resent.
- UI source contract authored, not executed. Browser/API integration, auth/MFA, PostgreSQL/RLS and visual acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P715.


## Section F — P715 delivered scope
- Dispute detail API and Superadmin now expose reconciliation attempt count, last/next reconciliation timestamps, lease expiry, last sanitized reconciliation error and immutable request snapshot digest for each evidence submission. Operators can distinguish due, leased, repeatedly failing and legacy cases without seeing stored request payloads.
- Source contracts authored, not executed. API/UI build, browser interaction, PostgreSQL/RLS and provider reconciliation acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P716.


## Section F — P716 delivered scope
- Manual-review queue API now returns aggregate counts for unknown submissions, overdue evidence deadlines, deadlines within 24 hours, legacy rows without snapshots, snapshot-backed rows and oldest unresolved update. Each row includes deadline-priority flags. Superadmin displays the triage metrics and flags overdue/legacy cases explicitly.
- Source contracts authored, not executed. PostgreSQL/RLS, API/UI builds, browser integration and operational acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P717.


## Section F — P717 delivered scope
- Provider evidence manual-review queue now supports bounded UUID keyset pagination with a look-ahead row, next cursor and has-more flag. Superadmin can append subsequent pages while retaining the summary metrics, avoiding silent truncation when the queue exceeds 100 submissions.
- Source contracts authored, not executed. API/UI builds, query-plan/performance, PostgreSQL/RLS and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P718.


## Section F — P718 delivered scope
- Added append-only manual-review event history for unknown dispute-evidence submissions. Store-scoped GET history and MFA-protected POST review notes support provider_contacted, awaiting_provider, evidence_corrected and escalated actions; submission state is not changed and no provider resend or outcome is inferred. Migration enforces tenant RLS and rejects UPDATE/DELETE, with rollback included.
- Source contract authored, not executed. Migration/rollback, PostgreSQL/RLS, MFA/API and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P719.


## Section F — P719 delivered scope
- Superadmin manual-review queue now lets store operators record provider-contact, awaiting-provider, evidence-corrected or escalated actions with a required reason, and inspect the append-only actor/time/note history. API enforces recent MFA for writes; review actions never mutate provider submission outcomes.
- UI source contract authored, not executed. Browser/MFA/API integration and PostgreSQL RLS acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P720.


## Section F — P720 delivered scope
- Manual-review queue now surfaces the latest append-only review action, note, operator identity and timestamp per unknown evidence submission, using a tenant-scoped lateral latest-event lookup. Operators can immediately see whether a case is already being handled without opening each history panel.
- Source contracts authored, not executed. Query-plan, PostgreSQL/RLS, API/UI build and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P721.


## Section F — P721 delivered scope
- Manual-review write actions now require a caller idempotency key and persist a SHA-256 request fingerprint under a tenant/submission-scoped unique index. Exact retries return the prior event; key reuse with a different action/note fails with a conflict. Superadmin retains the same key when a request fails and clears it only after success.
- Source contracts authored, not executed. Migration/rollback, concurrent duplicate submission, API/UI builds, PostgreSQL/RLS and browser/MFA acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P722.


## Section F — P722 delivered scope
- Manual-review queue analytics now distinguish reviewed vs untouched unknown submissions, escalated cases and cases awaiting provider response, alongside deadline and snapshot coverage. Superadmin exposes these operational totals so supervisors can spot unowned backlog rather than relying only on the latest event per row.
- Source contracts authored, not executed. PostgreSQL/RLS, aggregate query performance, API/UI builds and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P723.


## Section F — P723 delivered scope
- Hardened manual-review audit storage: actor deletion is now RESTRICTED rather than attempting to mutate an append-only event, and the idempotency key/fingerprint pair must be either both NULL (legacy) or both populated. Includes forward migration and rollback.
- Source contract authored, not executed. PostgreSQL migration/rollback, FK behavior, RLS and existing-data acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P724.


## Section F — P724 delivered scope
- Corrected manual-review idempotency replay ordering: an exact prior request now returns its original immutable event even if the provider submission has since moved out of unknown status. A genuinely new review action still requires an unknown outcome; reused keys with changed payloads remain conflicts.
- Source contract authored, not executed. API transaction/concurrency and PostgreSQL acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P725.


## Section F — P725 delivered scope
- Superadmin retains a manual-review idempotency key until both history and queue refresh succeed. A successful POST followed by a UI refresh failure can be retried with the same key, preventing duplicate audit events.
- UI source contract authored, not executed. Browser/network-failure simulation and frontend build remain owner-deferred. No global GAP classifications promoted.
- Next phase: P726.


## Section F — P726 delivered scope
- Manual-review API now returns HTTP 201 for a newly recorded action and HTTP 200 for an exact idempotent replay, preserving a clear client contract for retries after network ambiguity.
- Source contract authored, not executed. HTTP integration, API build and end-to-end network replay acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P727.


## Section F — P727 delivered scope
- Manual-review history now supports bounded UUID keyset pagination, next cursor and has-more metadata. Superadmin can load older operator events instead of silently truncating long-lived review trails.
- Source contracts authored, not executed. API/UI build, PostgreSQL/RLS query performance and browser history acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P728.


## Section F — P728 delivered scope
- Dispatch recovery worker now drains multiple bounded stale-dispatch batches per tenant during each poll, stopping early when a tenant queue is empty. The maximum batches per tenant is configurable and clamped (1–20), and heartbeat output reports processed batches to improve backlog throughput without unbounded work.
- Source contract authored, not executed. Worker runtime, DB load, PostgreSQL/RLS and multi-tenant fairness acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P729.


## Section F — P729 delivered scope
- Added a hard global batch ceiling per dispatch-recovery poll in addition to per-tenant and per-tenant-page bounds. The worker stops cleanly at the ceiling and exposes the configured cap and limit-reached signal in its heartbeat, preventing a large tenant population from creating unbounded poll work.
- Source contract authored, not executed. Worker load/fairness, PostgreSQL/RLS and production scheduling acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P730.


## Section F — P730 delivered scope
- Dispatch recovery now carries a process-level keyset cursor across capped polling cycles, so later tenants are not starved when the global batch ceiling is reached. The cursor advances only after a tenant is processed and resets after a full pass; if the cap is reached before the current tenant receives work, that tenant remains next in line.
- Source contract authored, not executed. Multi-cycle fairness, worker restart behavior, database load and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P731.
