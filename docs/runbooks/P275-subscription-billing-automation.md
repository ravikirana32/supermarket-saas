# P275 Subscription Billing Automation Runbook

## Apply and configure

1. Apply migrations in order through `202611290217-subscription-renewal-dunning.sql`.
2. Ensure P274 platform finance settings, effective-dated SAC rule and each tenant billing profile are configured. Renewal invoices use the same server-side GST and platform ledger path as manual subscription invoices.
3. Configure `EMAIL_PROVIDER_URL` and `EMAIL_PROVIDER_API_KEY` for the existing notification delivery worker. Provider URL must use HTTPS outside local development.
4. Start the subscription scheduler: `pnpm platform:subscription-billing:worker`.
5. Start notification delivery separately: `pnpm notifications:worker`.

## Tenant owner preferences

In Store Admin, open **Subscription billing**, load current preferences, then configure:
- Auto-renew (creates the next renewal invoice; does not charge a stored payment mandate).
- Renewal notice window (1–30 days).
- Payment grace period (1–30 days).

Disabling auto-renew schedules cancellation at the end of the current paid period. Renewal invoices already issued remain payable; turning auto-renew off does not silently void an invoice or reverse its ledger.

## Scheduler behavior

- When a subscription enters its renewal notice window, the worker creates one next-period invoice. The unique tenant/subscription/period constraint and source journal key make reruns idempotent.
- Renewal invoice tax is calculated from P274 effective-dated GST settings. If tenant/platform billing configuration is incomplete, no invoice is created and an action-required email is queued.
- An unpaid invoice moves an active subscription to past_due and starts the configured grace period. Expired grace suspends the subscription and tenant only if no other recoverable subscription remains.
- Trial expiry and period-end cancellation are processed independently.
- A signed successful payment callback advances the subscription period end, reactivates past-due/suspended access and queues a reactivation notice. An explicit cancel-at-period-end choice is preserved.
- Dunning and trial reminder events are unique by subscription/invoice/stage; email outbox records are unique per recipient.

## Monitoring

- Platform Superadmin → Subscription billing shows active/trialing/past-due/suspended counts, open invoices and lifecycle/dunning event history.
- API: `GET /api/platform/commercialization/billing-operations`.
- Manual scheduler pass: `POST /api/platform/commercialization/run-billing-automation` (platform billing manage permission).
- Inspect `platform.subscription_billing_events` for event/idempotency and recipient counts; inspect `identity.notification_outbox` for provider attempts and delivery status.

## Required acceptance (not run in this phase)

- API/store-admin/superadmin typecheck and builds.
- Apply/rollback/reapply P275 migration.
- Two concurrent workers produce one renewal invoice and one notification per stage/recipient.
- Month-end, leap-year, renewal notice and dunning boundaries.
- Auto-renew off, cancellation with issued invoice, unpaid invoice grace and suspension.
- Successful payment before/after suspension advances only the matching subscription and preserves cancellation intent.
- Missing GST profile produces action-required notification and no unbalanced invoice.
- Notification provider success, transient failure, permanent failure, dead-letter and replay.
- Browser acceptance for tenant preferences and platform operations.
