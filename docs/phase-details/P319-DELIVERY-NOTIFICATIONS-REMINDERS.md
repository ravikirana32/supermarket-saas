# P319 — Delivery status notifications and slot reminders

## Scope
- Queue delivery lifecycle updates to the existing notification outbox for verified customer email/SMS contacts and active push devices, respecting customer order-update preferences.
- Use delivery-event-derived idempotency keys so status retries do not create duplicate notifications.
- Add durable tenant-scoped reminder jobs for 24-hour and 2-hour delivery-slot reminders.
- Add a bounded worker that schedules due reminders, queues outbox messages and records queued/skipped outcomes. The existing notification outbox worker remains responsible for provider delivery/retries.
- Add migration/rollback, worker command, contract probe and documentation.

## Deferred acceptance
- Provider credentials, email/SMS/Expo delivery, scheduler runtime, migration/rollback, PostgreSQL/RLS/concurrency, typecheck/build, automated tests and mobile push acceptance remain deferred.
