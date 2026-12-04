# P396 — Superadmin marketplace dispute recovery monitor

## Delivered
- Added a platform-authorized Superadmin recovery queue with cross-tenant search/status filters, summary totals and rows for parent order, tenant/store, provider dispute, reversal, shortfall and reserved amounts.
- Added per-recovery immutable event history and MFA-protected actions to retry seller transfer recovery or reconcile the associated payment/payout attempt.
- Added `parent_order_dispute_recovery_reservations`, linking each future-payout offset reservation to the payment attempt that carries it. Reservations are created in the same transaction as the payment attempt, backfilled from P395 allocation snapshots, and marked applied only after successful capture/transfer reconciliation.
- Added additive platform-read RLS policies for disputes, recovery records/events, reservations and payment attempts. Existing customer/user policies remain in place.

## API and UI
- `GET /platform/marketplace/dispute-recoveries` — queue and summary.
- `GET /platform/marketplace/dispute-recoveries/:recoveryId/events` — immutable recovery event history.
- `POST /platform/marketplace/dispute-recoveries/:recoveryId/recover` — MFA-protected seller transfer recovery retry.
- `POST /platform/marketplace/dispute-recovery-reservations/:reservationId/reconcile` — MFA-protected payment/payout reconciliation.
- Added the Superadmin `marketplace-dispute-recovery` tab and recovery workspace panel.

## Boundaries
- Expiry-driven release of reservations for abandoned/expired provider orders and platform-wide reserve policy remain follow-up work.
- Local migrations/RLS, TypeScript build, UI tests and provider reconciliation acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p396-marketplace-dispute-recovery-monitor.test.mjs` and root `test:p396-marketplace-dispute-recovery-monitor` command. Source contract is authored but not executed here.
