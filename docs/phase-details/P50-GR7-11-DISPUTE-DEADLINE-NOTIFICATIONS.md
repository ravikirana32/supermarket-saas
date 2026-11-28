# P50 — GR7-11 dispute deadline notification outbox

## Scope
P50 connects the durable P49 dispute deadline alert queue to the existing tenant notification outbox.

## Delivered
- Newly created 72-hour, 24-hour and overdue dispute alerts enqueue one notification per active tenant owner/store manager with a usable email or phone destination.
- Notification payload includes alert ID, dispute ID, alert type, evidence due timestamp and provider dispute identifiers.
- Idempotency key is stable per alert and recipient, so rerunning the deadline worker does not create duplicate notification deliveries.
- Notification creation shares the transaction that creates the deadline alert; failed enqueue rolls back alert creation.
- Delivery is delegated to the existing notification outbox delivery infrastructure. This phase does not claim that email/SMS providers are configured or that messages have been delivered.
- Acknowledging an in-app alert remains separate from provider delivery status.

## Security and boundaries
- Recipients are active tenant members with tenant-owner or store-manager role.
- Tenant ID is included in the outbox row and all recipient selection is tenant-scoped.
- No dispute outcome, refund, tender or journal is changed by notification enqueue.
- No evidence file is uploaded and no evidence is submitted to a provider.

## Validation
- Source-level checks only. PostgreSQL execution, RLS verification, notification worker delivery, provider credentials and end-to-end tests remain release gates.

## Gap status
- GAP-102 remains PARTIAL. Notifications are now queued, but provider-native dispute polling, evidence storage/submission and runtime acceptance remain incomplete.
- No gap status is promoted to RESOLVED in P50.
