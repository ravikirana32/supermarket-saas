# P104 — GR-07 Notification Provider Delivery Confirmation & Reconciliation

## Scope
Reconcile signed email/SMS provider delivery callbacks with the durable notification outbox without confusing provider request acceptance with downstream delivery.

## Delivered
- Migration `202611260086-gr07-notification-provider-delivery-reconciliation.sql` adds `provider_delivery_status` and a safe provider delivery error code to the outbox; provider events now record provider code, tenant and resolution (`applied`, `stale`, `conflict`) and are append-only under forced tenant RLS.
- Webhook payloads bind provider identity, event ID, outbox ID, channel, delivery status, timestamp and provider message ID into the HMAC-SHA256 canonical JSON-array payload. Expected provider identity is configured independently for email and SMS.
- Supports `delivered`, `bounced`, `complained` and `permanently_failed` as separate provider outcomes.
- Exact event replay is idempotent. Reuse of an event ID with different contents returns 409. A different terminal outcome after a terminal outcome is stored as conflict evidence and returns 409.
- Provider message ID is mandatory and is checked against any ID already recorded on the outbox row. Provider acceptance remains `status='sent'`; delivery status is a separate field.
- Older events are retained as stale evidence without regressing current status.

## Verification and deferred acceptance
- P104 notification provider contract probe: 10/10 PASS.
- P104 source verification: 12/12 PASS.
- Existing P55 webhook behavior is extended rather than replaced; email and SMS routes remain `/api/notifications/{channel}/status`.
- PostgreSQL migration execution, forced-RLS/cross-tenant tests, provider HMAC sandbox, concurrent callback/replay tests, actual email/SMS delivery and complete end-to-end acceptance remain deferred to final local validation.
- GAP-108 remains PARTIAL; no global gap status/count promotion.
