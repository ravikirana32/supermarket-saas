# P24 — Customer Experience

## Objective
Complete customer account and self-service foundations shared by marketplace and tenant-branded mobile apps.

## Delivered backend
- Migration `202611240020-customer-experience.sql`.
- Least-privilege global `customer` role with only cart, own-order read and own-profile permissions.
- Tenant-scoped customer preferences, versioned consent history and privacy request records.
- Existing P21 `commerce.customer_addresses` table is activated through owner-scoped CRUD APIs; the migration does not recreate it.
- Invitation tokens are 256-bit random values; only SHA-256 hashes are stored. Authorized tenant staff with `commerce.order.manage` can issue an invitation. Raw token is returned once.
- Invite acceptance creates an identity user, tenant membership, customer role assignment, commerce customer profile and versioned Terms/Privacy consent in one transaction. Email/phone must match the invitation. Public unrestricted registration is intentionally not enabled.
- Password reset request uses generic responses to prevent account enumeration. It writes a hashed 30-minute reset token and a protected notification-outbox item. Consumption is one-time, updates the password hash and revokes all active sessions.
- Customer profile update, saved address list/create/update/delete, notification preferences, consent history, data export and deletion request endpoints.
- Notification outbox schema supports future email/SMS/push worker delivery; no delivery worker or provider adapter is shipped in P24.

## API routes
Invitation:
- `POST /api/commerce/customer-invites` — authenticated tenant user with `commerce.order.manage`; creates invitation, returns raw token once.
- `POST /api/auth/customer-invitations/accept` — public, invitation-token protected.

Password:
- `POST /api/auth/password-reset/request` — generic 202 response; queues delivery.
- `POST /api/auth/password-reset/consume` — consumes one-time token and revokes sessions.

Customer (authenticated tenant context and `commerce.customer.profile.manage`):
- `GET /api/commerce/customer/profile`
- `PATCH /api/commerce/customer/profile`
- `GET /api/commerce/customer/addresses`
- `POST /api/commerce/customer/addresses`
- `PATCH /api/commerce/customer/addresses/:addressId`
- `DELETE /api/commerce/customer/addresses/:addressId`
- `GET /api/commerce/customer/preferences`
- `PUT /api/commerce/customer/preferences`
- `GET /api/commerce/customer/consents`
- `POST /api/commerce/customer/consents`
- `POST /api/commerce/customer/privacy/export`
- `POST /api/commerce/customer/privacy/deletion`

## Mobile
- Invitation acceptance form, explicit Terms/Privacy acceptance, and password reset request/consume forms.
- Profile update and saved address CRUD.
- Order update and promotional preferences.
- Personal-data export and deletion request controls.
- Existing customer shopping, cart and order workflows remain in place.
- Notification delivery status is not represented as live; app explains provider/worker dependency.

## Security and data handling
- Tokens are high entropy and stored hashed in the database; raw invite/reset values are only returned to the invite issuer or placed in the protected outbox for delivery.
- Passwords are bcrypt-hashed with cost 12 and minimum length 10.
- Password reset invalidates every existing session.
- Customer CRUD always resolves authenticated tenant membership and uses tenant RLS transactions; every record query is additionally scoped to the authenticated customer ID.
- Customer role does not receive store order management, inventory, finance or platform permissions.
- Consent is append-only history, not an overwrite of past choices.
- Export is tenant/customer scoped. Deletion is a request for controlled review, not immediate physical deletion; financial/statutory retention rules must be defined by the operator and legal adviser.

## Known limitations
- Invitation issuance is an API only; no admin UI, email/SMS invitation sender or existing-global-account linking.
- Password reset notification outbox has no worker/provider. Tokens cannot reach customers until delivery is configured.
- No MFA, email/phone verification, CAPTCHA, adaptive abuse detection or breached-password screening.
- Profile email change is not supported; phone update currently does not change global login identity.
- Address geocoding, PIN-code validation, serviceability, delivery slots and saved-address selection in checkout are not complete.
- Push device-token registration, Expo push provider and order event notification worker remain open.
- Privacy deletion approval, anonymization/purge execution, legal holds, retention schedules and auditable completion remain open.
- Runtime PostgreSQL migration/rollback, RLS isolation and mobile device tests remain release gates.
