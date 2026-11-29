# P260 — Customer Engagement and Notifications

## Delivered
- Authenticated tenant-scoped GET/PUT customer communication preferences over the existing customer_preferences table: order updates, promotional email consent and preferred locale.
- Promotional email preference changes append a versioned customer_consents record in the same transaction.
- Added transactional customer order notification enqueue helper. It queues deterministic idempotent outbox rows only to verified, non-revoked customer email/SMS contacts and only when order updates are enabled.
- Integrated outbox enqueue with order placement, payment confirmation/failure, customer cancellation and store fulfilment status transitions.
- Storefront loads and updates communication preferences, including Kannada and Hindi locale choices.
- Corrected the malformed dynamic tenant-RLS policy SQL in the original customer-experience migration and added forward repair migration 142 for existing databases. The rollback companion deliberately preserves forced tenant isolation.
- Contract tests and CI wiring.

## Delivery and consent boundaries
- No provider HTTP call occurs inside checkout/payment/order transactions. The existing generic notification worker owns delivery, retries and provider HTTP integration.
- Only verified customer email/SMS contacts are eligible. No destination is accepted from an order webhook or unverified profile field.
- Marketing preference updates append an explicit marketing_email consent record with policy version customer-marketing-v1. This phase does not enqueue promotional campaigns.
- Push notifications, device token registration, Expo push delivery and live provider acceptance remain open.
- Notification delivery depends on deployment-configured provider credentials and running worker; source enqueue is not proof of delivery.
