# P262 Implementation Checklist

- [x] Add tenant/store-bound guest challenge and session tables with forced RLS.
- [x] Add global password_setup_required state for guest-created identity accounts.
- [x] Add rate-limited email/SMS challenge issuance through notification outbox.
- [x] HMAC-protect OTP values, expire challenges after 10 minutes and cap attempts at five.
- [x] Consume challenge once and serialize identity creation with an advisory lock.
- [x] Reuse an existing active identity after contact proof; require sign-in for MFA-enabled accounts.
- [x] Create least-privilege customer identity, tenant membership/role and commerce customer after verification.
- [x] Add password-claim endpoint for newly created guest accounts, including re-verification after an earlier guest session expires.
- [x] Record verified contact independently from optional alternate-channel fallback consent.
- [x] Add random hash-only guest token, seven-day expiry, tenant/store binding and revocation.
- [x] Add authoritative guest COD checkout using existing cart, pricing, tax, stock and delivery services.
- [x] Add delivery-slot lookup, idempotent retries, store-scoped order list/detail/cancellation.
- [x] Integrate guest OTP, checkout, order history, password claim and logout in storefront.
- [x] Add migration 144/forward-safe rollback, contract tests, CI and documentation.
- [ ] Execute OTP delivery, PostgreSQL/RLS, guest concurrency, stock reservation and COD billing E2E.
- [ ] Add guest online payment sessions and payment return/deep-link flow.
- [ ] Add Expo mobile guest session and order continuity.
