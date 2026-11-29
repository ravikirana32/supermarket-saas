# P276 — Mid-cycle Subscription Plan Proration

**Status:** Source implementation delivered; validation pending  
**Gap:** GAP-221 (PARTIAL)  
**Base:** P275 / `b9d3cd35371cb8947a7839b4de5f7cde5e07f114`

## Delivered

- Added `platform.subscription_plan_changes` with idempotency, one pending/scheduled change per subscription, effective date, from/to plans, proration amount, linked invoice/credit note and lifecycle status.
- Added `subscription_invoices.invoice_kind` to distinguish normal subscription invoices from proration invoices.
- Immediate upgrade: calculates old/new remaining-period values using actual current and target billing-period durations, creates a GST-calculated proration invoice, posts the balanced platform ledger journal and leaves the old plan active until a signed payment callback confirms the invoice. Payment confirmation applies the target plan atomically.
- Immediate downgrade: calculates proportional remaining-period credit, creates a GST-aware credit note against the paid current-period invoice, posts the refund-payable ledger journal and applies the lower plan atomically. The refund is settled through the existing refund-attempt/provider workflow.
- If the current period has no paid invoice, or a renewal invoice has already been issued for the next period, the plan change is scheduled after the committed period. The P275 billing worker applies scheduled plan changes before it creates the next renewal invoice.
- Period-end cancellation cancels a scheduled plan change. Past-due subscriptions cannot change plans until payment recovery.
- Multiple immediate mid-cycle changes in the same billing period are scheduled for the next period to avoid re-prorating against an outdated invoice snapshot.
- Added plan-change history API and Superadmin controls. Store Admin can view normal/proration invoices and their status.
- Added pure contract tests for monthly upgrade/downgrade proration, rounding and zero remaining time.

## Source files

- `backend/api/src/platform/subscription-plan-change-service.ts`
- `backend/api/src/platform/commercialization-service.ts`
- `backend/api/src/platform/commercialization-routes.ts`
- `backend/api/src/platform/routes.ts`
- `backend/api/src/platform/subscription-billing-service.ts`
- `backend/api/src/platform/finance-ledger-service.ts`
- `backend/api/src/platform/subscription-plan-change-contract.test.ts`
- `apps/superadmin/src/main.tsx`
- `apps/store-admin/src/main.tsx`
- `database/migrations/202611290218-subscription-plan-proration.sql`
- `database/migrations/rollback/202611290218-subscription-plan-proration.rollback.sql`

## Operations

- Change plan: `POST /api/platform/tenants/:tenantId/subscription` with `planCode`, optional `effective=immediate|period_end`, and an idempotency key.
- History: `GET /api/platform/tenants/:tenantId/subscription/plan-changes`.
- Scheduled changes are applied by the P275 worker before renewal invoices: `pnpm platform:subscription-billing:worker`.
- Proration invoices are visible in Store Admin → Subscription billing and Superadmin → Platform finance.

## Remaining

- Hosted checkout initiation for upgrade proration invoices is not yet wired to a concrete provider; the signed payment callback remains the activation gate.
- Downgrade credit notes create refund-payable balances; actual provider refund settlement still requires the configured payment provider and acceptance.
- No automatic stored-card/UPI mandate charging is introduced.
- Typecheck/build, migration/rollback, concurrent plan-change/payment callback, invoice/credit-note posting, scheduled worker, provider refund and browser acceptance were not run. GitHub Actions remain manually disabled.

## Current register

197 classified gap IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-221 remains PARTIAL pending runtime/provider/statutory acceptance.
