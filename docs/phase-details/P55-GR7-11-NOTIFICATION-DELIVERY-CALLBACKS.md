# P55 — GR7-11: Signed email/SMS delivery callbacks

## Objective
Close the remaining notification-delivery callback implementation item within existing GAP-102. This phase does not introduce a new product feature.

## Delivered
- Added SMS delivery callback support alongside the existing email callback endpoint.
- Endpoints:
  - `POST /api/notifications/email/status`
  - `POST /api/notifications/sms/status`
- Added channel-specific secrets and, in P104, independently configured provider identities:
  - `EMAIL_WEBHOOK_SECRET`, `EMAIL_WEBHOOK_PROVIDER_CODE`
  - `SMS_WEBHOOK_SECRET`, `SMS_WEBHOOK_PROVIDER_CODE`
- Added channel-specific signature headers:
  - `x-email-webhook-signature`
  - `x-sms-webhook-signature`
- P55 originally bound channel, event ID, outbox ID, status, timestamp and provider message ID. P104 extends the signed canonical payload to also bind configured provider code and requires a provider message ID.
- Exact callback replay is idempotent. Reusing an event ID with changed channel or payload returns HTTP 409.
- Callback processing verifies that the referenced outbox row belongs to the callback channel.
- P104 adds a distinct provider delivery status, provider-code validation, mandatory provider message reference, immutable tenant-scoped event evidence and explicit rejection of contradictory terminal delivery outcomes. Provider HTTP acceptance remains `outbox.status=sent`; it does not mean the message was delivered.
- Stale callback events are stored as immutable evidence but cannot overwrite a newer provider delivery state.
- Added migration `202611250071-gr07-notification-delivery-callbacks.sql`.
- Added unit contract tests for signature and replay-payload identity.

## Provider callback contract
```json
{
  "eventId": "provider-event-id",
  "outboxId": "outbox-uuid",
  "status": "delivered",
  "timestamp": 1795600000,
  "providerMessageId": "provider-message-id"
}
```
P55 originally supported `delivered`, `bounced`, `complained`. P104 adds `permanently_failed` and stores provider delivery status separately from the outbox request status.

P104 canonicalizes the signed fields as a JSON array in this exact order:
`[channel, providerCode, eventId, outboxId, status, timestamp, providerMessageId]`
The provider must serialize this array as compact JSON (no insignificant whitespace) and calculate HMAC-SHA256 over its UTF-8 bytes.

The signature is lowercase/uppercase hexadecimal and is sent as `sha256=<hex>` in the channel-specific header.

## Operational configuration
Configure the channel secret and provider callback URL in the email/SMS provider dashboard. The API worker must be reachable over HTTPS. Do not reuse one secret across channels.

## Validation boundary
- Source changes and migration were reviewed statically.
- Contract tests were added but not executed because the extracted cumulative archive contains no installed `node_modules`.
- PostgreSQL migration execution, provider callback sandbox tests, RLS/runtime checks, concurrency tests and full API E2E remain unverified.
- A provider's HTTP 2xx delivery acceptance is not proof of final recipient delivery; the callback is the authoritative normalized delivery update.

## GAP status
GAP-102 remains PARTIAL. This phase completes the application-side email/SMS delivery callback implementation only. Provider-specific certification, deployed integration acceptance and full runtime validation remain.
