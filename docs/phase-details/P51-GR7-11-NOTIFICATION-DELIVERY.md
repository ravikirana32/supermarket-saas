# P51 — GR7-11 notification delivery

## Delivered
- The shared notification outbox worker now supports both `email` and `sms` channels.
- Email and SMS use independent provider endpoints and bearer credentials:
  - `EMAIL_PROVIDER_URL` / `EMAIL_PROVIDER_API_KEY`
  - `SMS_PROVIDER_URL` / `SMS_PROVIDER_API_KEY`
- The worker only claims channels for which both URL and API key are configured. Unconfigured channel rows remain pending and are not consumed.
- Both channels share the existing row-level idempotency key, lease fencing, retry backoff and maximum-attempt policy.
- Provider requests include `to`, `channel`, `template`, and `data`, with the outbox row ID as the provider idempotency key.
- A successful HTTP response records provider acceptance in the existing `sent` state. It does not assert final email inbox or SMS handset delivery.
- Deadline alert generation now returns the actual number of outbox rows inserted, accounting for idempotent conflicts.

## Configuration
Add `SMS_PROVIDER_URL` and `SMS_PROVIDER_API_KEY` only when an SMS provider endpoint implementing the generic JSON POST contract is configured. HTTPS is required outside local development.

## Boundaries
- No provider-specific SDK is bundled; the configured provider endpoint is an adapter boundary.
- Provider delivery callbacks for SMS are not implemented here.
- Native dispute polling, evidence binary storage and provider-native evidence submission remain outstanding.
- No refund, dispute outcome, tender or accounting journal is changed by notification dispatch.

## Gap status
GAP-102 remains PARTIAL. No gap is promoted to RESOLVED in P51.

## Validation
Source syntax and static contract checks only. Full typecheck, Vitest, PostgreSQL, RLS, worker concurrency, provider delivery and API/E2E acceptance remain release gates.
