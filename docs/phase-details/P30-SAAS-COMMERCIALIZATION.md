# P30 — SaaS Commercialization

## Scope and delivered source

P30 extends the P05 platform administration foundation and P29 finance foundation. It remains a shared-schema, tenant-isolated deployment; no dedicated database provisioning is claimed.

### Subscription catalogue and entitlement model
- Plan catalogue remains in `platform.subscription_plans`; P30 adds normalized feature entitlements in `platform.plan_entitlements`.
- Protected platform APIs list and upsert monthly/yearly plans, INR or another configured ISO currency, prices in integer minor units, feature switches and optional numeric limits.
- Tenant subscription APIs expose the latest plan, lifecycle status and entitlement limits.
- Usage events are idempotent per tenant/metric/key. When a matching entitlement exists, disabled features and exceeded monthly limits are rejected.

### Tenant subscription billing
- Subscription invoices, invoice lines, credit notes, payment attempts and provider webhook event de-duplication.
- Invoice generation is idempotent for tenant/subscription/period and computes integer minor-unit totals.
- Payment attempts are pending until a provider callback passes HMAC verification. Client-side success claims are not accepted.
- A verified callback must match the stored provider, amount and currency; it is idempotent by provider event ID and marks invoice paid/subscription active.
- Protected lifecycle operation marks overdue subscriptions past_due, starts a seven-day grace period, suspends after grace, and expires ended trials.
- Lifecycle execution is not automatically scheduled; production must run the protected endpoint from a controlled scheduler.
- Proration, automated renewal invoice scheduler, dunning notifications, payment retries, automated refunds, tax registration/rate calculation and credit-note GL posting remain incomplete.

### Tenant onboarding and control plane
- Existing `/api/platform/tenants` provisioning flow continues to create tenant, owner membership, organization and initial subscription.
- P30 adds a protected commercial overview and a minimal `apps/superadmin` React/Vite dashboard.
- Platform permission checks are database-backed; there is no public superadmin bootstrap endpoint.
- Tenant custom domains can be registered and token-verified. DNS challenge publication, TLS issuance, domain routing and custom-domain activation are operational follow-ups.
- Feature flags support per-tenant overrides; `ai_features` is intentionally blocked from being enabled by this API and remains disabled by default.

## API summary

Platform (requires persisted platform permissions):
- `GET /api/platform/plans`
- `PUT /api/platform/plans/:code`
- `GET /api/platform/commercialization/overview`
- `POST /api/platform/tenants/:tenantId/invoices`
- `POST /api/platform/invoices/:invoiceId/credit-notes`
- `POST /api/platform/commercialization/run-lifecycle`
- `POST /api/platform/subscription-payments/confirm` (HMAC signed provider callback)

Tenant routes (tenant context + permission):
- `GET /api/tenant/:tenantSlug/subscription`
- `GET /api/tenant/:tenantSlug/subscription/usage?from=&to=`
- `POST /api/tenant/:tenantSlug/subscription/usage-events`
- `POST /api/tenant/:tenantSlug/subscription/payment-attempts`
- `POST /api/tenant/:tenantSlug/domains`
- `POST /api/tenant/:tenantSlug/domains/:domainId/verify`
- `PUT /api/tenant/:tenantSlug/feature-flags/:flagCode`

## Migration

Apply `database/migrations/202611250030-saas-commercialization.sql` after P29 migration `202611250024-integrated-finance.sql`.

New structures: plan entitlements, idempotent usage events, usage period snapshots, subscription invoices/lines, payment attempts, provider webhook deduplication, tenant domains, global and tenant feature flags, credit notes and subscription lifecycle metadata.

## Financial and tax boundaries

Subscription invoice/payment records are a billing subledger. P30 does not automatically post SaaS revenue, GST, refunds or credit notes into the P29 tenant/store finance ledger; platform revenue accounting requires a separate platform-owned finance ledger and tax review. Tax amount is explicitly supplied by the authorized invoice-generation caller and is not inferred by this service. No statutory GST filing or e-invoice claim is made.

## Security and operational boundaries

- Platform operations require persisted `platform.*` permissions; tenant endpoints require tenant membership permissions.
- Never expose platform admin APIs to tenant roles.
- Keep provider webhook secret in `PAYMENT_ADAPTER_SECRET`; rotate and store it in a secret manager.
- Grant platform roles through a controlled break-glass/identity administration process; P30 does not expose a bootstrap endpoint.
- Run lifecycle processing with a scheduler identity authorized for `platform.subscriptions.manage`.
- Verify webhook signatures against the exact raw request body.
- Do not log bearer tokens, webhook secrets or payment payload secrets.
- AI features remain off by default.
- Verify tenant RLS, role mappings, provider signatures, concurrent invoice generation and migration rollback in PostgreSQL before production.

## Known limitations

No prorated plan changes, automated invoice renewal, retry/dunning communications, PSP checkout-session creation, automatic credit note refund, accounting/GL posting, domain DNS/TLS automation, usage aggregation worker, admin UI for every workflow, tenant dedicated database, or full production readiness validation.
