# P275 — Subscription Renewal, Dunning and Lifecycle Automation

**Status:** Source implementation delivered; scheduler/provider/runtime acceptance pending  
**Gaps:** GAP-221 (PARTIAL), GAP-222 (PARTIAL), GAP-227 (OPEN → PARTIAL)  
**Base:** P274 / `6354d82c830a1effc5ae8fd3da87ca4a19f5e038`

## Delivered

- Per-subscription billing preferences: auto-renew, renewal notice days and grace-period days. Tenant owners can load and update preferences from Store Admin. Disabling auto-renew sets period-end cancellation; already-issued invoices remain payable.
- Monthly/yearly renewal period calculation with end-of-month and leap-day safety.
- Idempotent renewal invoice generation using the P274 subscription invoice, effective-dated GST calculation, platform ledger and invoice-period uniqueness. Failed invoice generation queues an action-required email without advancing the subscription period.
- Lifecycle automation for overdue invoice → past_due/grace → suspended, trial expiry, period-end cancellation and tenant suspension only when no active/trialing/past_due subscription remains.
- Payment confirmation advances the exact subscription period end, preserves period-end cancellation intent and queues a reactivation email for past-due/suspended tenants.
- Dunning stages: 3-day and 1-day pre-due reminders, due-soon, 1-day/3-day overdue reminders and final grace-day reminder. Trial ending reminders are also queued.
- Transactional email is queued to active tenant-owner addresses through the existing `identity.notification_outbox`, with hashed per-recipient idempotency keys and immutable `platform.subscription_billing_events` history.
- Platform billing operations API/dashboard and a supervised scheduler worker.
- P274 carryover hardening: tenant billing GST state-code validation now requires numeric Indian state codes; credit-note idempotency replay returns the original note and rejects reuse with a different invoice/amount.

## Source files

- `backend/api/src/platform/subscription-billing-service.ts`
- `backend/api/src/platform/commercialization-service.ts`
- `backend/api/src/platform/commercialization-routes.ts`
- `backend/api/scripts/subscription-billing-worker.ts`
- `backend/api/src/platform/subscription-billing-contract.test.ts`
- `backend/api/src/platform/finance-ledger-service.ts`
- `apps/store-admin/src/main.tsx`
- `apps/superadmin/src/main.tsx`
- `database/migrations/202611290217-subscription-renewal-dunning.sql`
- `database/migrations/rollback/202611290217-subscription-renewal-dunning.rollback.sql`

## Operations

- Scheduler: `pnpm platform:subscription-billing:worker`
- One pass: `pnpm --dir backend/api platform:subscription-billing-worker -- --once`
- Notification delivery: `pnpm notifications:worker` (requires configured HTTPS email provider URL and API key).
- Platform operations: `GET /api/platform/commercialization/billing-operations`; run: `POST /api/platform/commercialization/run-billing-automation`.
- Tenant preferences: `GET/PUT /api/tenant/:tenantSlug/subscription/billing-preferences`.

## Remaining

- Mid-cycle plan upgrade/downgrade proration and adjustment accounting remain GAP-221 and are targeted for P276.
- Auto-renew generates renewal invoices; unattended card/UPI mandate charging is not implemented because stored payment mandates and provider recurring-charge credentials are not configured.
- Email templates/localization, provider delivery acceptance, SMS policy and bounce/complaint handling require configured provider integration and runtime verification.
- Validate period-end cancellation behavior when an invoice has already been issued; such invoices remain payable even if auto-renew is later disabled.
- Typecheck/build, migration/rollback, worker concurrency, tenant isolation, provider delivery, payment reactivation and browser acceptance were not run. GitHub Actions remain manually disabled.

## Current register

197 classified gap IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-227 advances to PARTIAL; GAP-221/222 remain PARTIAL.
