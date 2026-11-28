# P103 — GR-07 Notification Dead-Letter Recovery

## Scope
Provide a controlled Superadmin recovery path for notification outbox items that exhausted their bounded delivery attempts.

## Delivered
- Migration `202611260085-gr07-notification-dead-letter-operator-recovery.sql` adds `platform.notifications.delivery.recover`, a three-recovery counter and append-only `identity.notification_delivery_recovery_events` with forced tenant RLS.
- `POST /platform/notifications/delivery/:outboxId/recover` requires recent MFA, the recovery permission, tenant ID and an 8–500 character operator reason.
- The transaction locks the tenant-owned outbox row, accepts only `dead_letter`, rejects exhausted recovery limits, returns the item to `pending`, clears its lease/error, and extends the attempt budget by three up to an absolute maximum of 20.
- The original outbox UUID is preserved and remains the provider idempotency key. No new delivery identity is minted during manual recovery.
- Superadmin delivery operations UI exposes a reason field and a confirm-before-requeue action for dead-letter rows. The API also returns recovery history.

## Safety rules
- Sent, cancelled, pending, processing and failed items are not eligible for this dead-letter-only operation.
- At most three operator recoveries are permitted per outbox item.
- Recovery events are immutable and tenant-isolated; an audit event records the operator action.
- Provider HTTP acceptance remains distinct from actual downstream delivery confirmation.

## Verification and deferred acceptance
- Recovery contract probe: 11/11 PASS.
- Source verification probe: 12/12 PASS.
- Runtime PostgreSQL migration, forced-RLS/cross-tenant tests, concurrent operator recovery, provider idempotency behavior and real email/SMS delivery remain deferred to final local validation.
- GAP-108 remains PARTIAL; no global gap status/count promotion.
