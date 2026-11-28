# P106 — GR-07 Verified notification contacts

## Objective

Provide a trusted customer-owned email/SMS contact enrollment flow so P105 cross-channel notification fallback can be enabled only for destinations that have been proven by a one-time code and explicitly opted in for transactional fallback.

## Delivered

- Tenant-scoped, expiring verification challenges with HMAC-SHA256 code hashes using `CONTACT_VERIFICATION_PEPPER` (minimum 32 characters), six-digit codes, 10-minute expiry, five-attempt ceiling and per-user/API rate limits.
- Authenticated customer endpoints to request verification, confirm verification with explicit `allowTransactionalFallback: true`, list active verified contacts and revoke fallback permission.
- OTP delivery through the existing `identity.notification_outbox` using `CUSTOMER_CONTACT_VERIFICATION`; the code is never returned from the API.
- Tenant-scoped verified contact records and append-only audit events for opt-in, replacement and revocation.
- Tenant-scoped fallback policy defaults disabled and supports independently governed email-to-SMS and SMS-to-email directions. Superadmin policy read is permission-gated; changes require recent MFA and are audited.
- P104/P105 callback integration resolves an alternate contact only when the tenant policy allows the direction and the contact is verified, opted in, not revoked and on the opposite channel; destination is never accepted from webhook or operator input. Fallback children cannot recursively trigger fallback.
- The notification worker revalidates tenant policy and active verified-contact consent immediately before provider dispatch. If consent or policy was revoked while queued, it cancels the child outbox and records immutable `fallback_cancelled` attempt evidence. A message already handed to a provider cannot be recalled.
- Deterministic fallback child outbox creation and existing one-shot source guard remain unchanged.

## API

- `GET /commerce/customer/notification-contacts`
- `POST /commerce/customer/notification-contacts/verification` with `{channel,destination}`
- `POST /commerce/customer/notification-contacts/verification/confirm` with `{challengeId,code,allowTransactionalFallback:true}`
- `DELETE /commerce/customer/notification-contacts/:contactId/fallback`

The routes inherit authenticated tenant/customer profile authorization. Email is validated as an email address; SMS must be E.164. Contact confirmation does not change the account's login email or phone. Replacing a verified contact revokes the previous active contact and records a replacement event.

## Validation

P106 includes a 18-case contact policy probe and 29 source assertions, including Superadmin policy controls and callback policy enforcement. Static probes and syntax/transpilation checks do not replace PostgreSQL forced-RLS, OTP delivery, concurrency, email/SMS provider sandbox, mobile UI or end-to-end acceptance.

## Deployment and safety

Apply migration `202611260088-gr07-verified-notification-contacts.sql` after P105 migration 087. The migration also extends delivery-attempt history with `fallback_cancelled`. Configure a unique `CONTACT_VERIFICATION_PEPPER` secret of at least 32 characters; do not reuse the JWT, payment or webhook secret. Configure the existing email/SMS notification providers to render `CUSTOMER_CONTACT_VERIFICATION`. Keep fallback disabled until the migration and API are deployed together. Do not manually populate `fallback_verified_at` or contact verified fields.
