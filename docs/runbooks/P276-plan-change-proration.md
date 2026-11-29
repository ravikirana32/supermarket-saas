# P276 Plan Change and Proration Runbook

## Apply

1. Apply migrations in order through `202611290218-subscription-plan-proration.sql`.
2. Ensure P274 platform finance settings, effective-dated GST rule and tenant billing profiles are configured.
3. Keep the P275 subscription billing worker running; it applies due scheduled plan changes before generating renewal invoices.

## Change a tenant plan

Superadmin → Subscription billing:
- Enter tenant UUID and active target plan code.
- Choose **Immediate with proration** or **Next billing period**.
- Submit with a fresh idempotency key (the UI generates one).
- Inspect plan-change history for `pending_payment`, `scheduled`, `applied` or `cancelled`.

API:
- `POST /api/platform/tenants/:tenantId/subscription`
- `GET /api/platform/tenants/:tenantId/subscription/plan-changes`

## Accounting behavior

- Upgrade: positive remaining-period difference creates a proration invoice with server-calculated GST and balanced platform journal. The target plan is not activated until the signed provider payment confirmation succeeds.
- Downgrade: negative difference creates a credit note against the paid current-period invoice, using the original invoice GST snapshot. The credit note posts to refund payable; initiate settlement using the existing refund workflow.
- Unpaid current period: plan change is scheduled rather than creating an uncollectable credit.
- Already-issued next-period invoice: the plan change waits until that committed invoice period ends. Existing invoices are never silently repriced or voided.
- Scheduled plan change: the P275 worker applies it before the next renewal invoice. If period-end cancellation is selected, the pending schedule is cancelled.
- Past-due subscriptions cannot change plans until payment recovery.
- A second immediate plan change in the same period is scheduled for the next period to preserve snapshot integrity.

## Required acceptance (not run)

- Upgrade proration amount, GST split, balanced journal and signed payment callback apply the plan exactly once.
- Downgrade credit-note tax allocation, refund-payable posting and provider refund settlement.
- Month-end, leap-year, monthly↔yearly conversion, rounding and zero-remaining-time cases.
- Concurrent duplicate idempotency keys and simultaneous plan change/payment callbacks.
- Existing open/paid renewal invoice protects its committed amount; schedule effective date is after it.
- Scheduled plan change applies before renewal invoice generation; cancellation cancels schedule.
- Platform ledger, GSTR-1, invoice list and plan-change history include proration.
- Apply/rollback/reapply migration, typecheck/build and Superadmin browser acceptance.
