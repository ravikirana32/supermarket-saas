# P262 — Guest Checkout and Identity Linking

## Delivered
- Public storefront guest checkout starts email or SMS verification through the existing notification outbox.
- One-time code is HMAC-protected with CONTACT_VERIFICATION_PEPPER, expires in 10 minutes, allows at most five attempts and is rate-limited to five challenges per destination per hour plus IP middleware limits.
- Verification consumes the challenge atomically. Only then is an existing active identity reused or a new customer identity created with a high-entropy random password and password_setup_required flag.
- Existing MFA-enabled identities must sign in and cannot bypass MFA through guest checkout.
- The verified identity receives the least-privilege customer role, tenant membership and tenant-role assignment, then is linked to the tenant commerce customer record.
- Guest-created account password setup state is global to the identity, so a later verified session can still claim the account after an earlier guest session expires.
- Verified contact is stored in customer_verified_notification_contacts. Alternate-channel fallback consent is independent and opt-in only; no consent means fallback_opted_in_at remains NULL.
- New guest-created accounts can set a password through the guest session capability, enabling later normal sign-in and order continuity.
- Guest session tokens are 256-bit random capabilities; only SHA-256 hashes are stored. Sessions are tenant/store-bound, expire after seven days, support revocation and maintain a server-side active cart pointer.
- Guest checkout reuses the authoritative cart, pricing, tax, stock reservation, delivery quote, cash-on-delivery billing and order services. Delivery-slot lookup is supported.
- Guest order history, detail and cancellation are restricted to the same tenant, store and customer identity.
- Storefront supports OTP, guest checkout, guest order history, password claim and logout.
- Migration 144/forward-safe rollback, contract tests and CI wiring.

## Security boundaries
- Guest token is a scoped capability, not a general JWT and cannot access admin/POS APIs.
- Existing MFA-enabled accounts must authenticate normally.
- Contact destinations are normalized and verified before account/customer creation.
- OTP codes are never returned to the browser or written to application logs.
- The guest checkout path supports COD only. Online guest payment, mobile guest session parity and provider return/deep-link handling remain.
- Outbox enqueue is not proof of SMS/email delivery; provider configuration and runtime execution remain deployment-dependent.
