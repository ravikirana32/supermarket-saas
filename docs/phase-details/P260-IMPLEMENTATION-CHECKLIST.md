# P260 Implementation Checklist

- [x] Add tenant-scoped customer preference read/update APIs.
- [x] Support order updates, promotional email opt-in and preferred locale.
- [x] Append versioned marketing consent history on preference changes.
- [x] Queue order-placed notifications transactionally.
- [x] Queue payment-confirmed and payment-failed notifications.
- [x] Queue customer cancellation and store fulfilment status notifications.
- [x] Require verified, non-revoked email/SMS destinations.
- [x] Respect customer order-update opt-out.
- [x] Use deterministic outbox idempotency keys.
- [x] Integrate storefront communication preference controls.
- [x] Add contract tests, CI wiring and phase documentation.
- [ ] Configure and run the notification worker with real provider credentials.
- [ ] Execute PostgreSQL/RLS, checkout transaction rollback and outbox idempotency tests.
- [ ] Add push token registration, Expo push delivery and notification inbox.
- [ ] Add promotional campaign consent/segment dispatch and unsubscribe lifecycle.
