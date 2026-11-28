# P26 — Marketplace Ordering

## Objective
Deliver a safe single-store marketplace purchase journey on the P25 discovery and P21 commerce foundations. P27 remains responsible for multi-store carts and parent/child order splitting.

## Delivered source changes
- Added `POST /api/auth/customer-invitations/accept-existing` for an authenticated global identity to join another tenant without creating a duplicate identity or changing its password.
- Invitation linking locks the invitation row, validates expiry/one-time use, matches the invitation email/phone against the signed-in identity, activates the tenant membership, grants only the customer role, upserts the tenant customer profile and records explicit Terms/Privacy consent.
- Existing registration remains available for genuinely new identities. The existing registration endpoint does not become an account-recovery or account-linking bypass.
- Customer mobile app exposes existing-account invitation linking after sign-in. It requires explicit Terms and Privacy acknowledgement and preserves the current global login.
- Marketplace discovery remains cross-tenant and store selection continues into the existing product catalogue, persistent cart, server-priced checkout, COD, order history and order detail/timeline.
- Mobile checkout now persists one idempotency key in SecureStore across retries and app restarts, and rotates it only after a successful order response, reducing accidental duplicate orders when a request is retried.
- Existing store order queue/status APIs remain the store-side fulfilment workflow. P25 visibility and accepting-orders gates remain enforced by the commerce store resolver.
- Added P26 contract tests for existing-account invitation linking and checkout idempotency/payment-mode constraints.

## Security and payment behavior
- Existing-account linking requires a valid authenticated session. Invitation email/phone must match the identity already authenticated; a different identity cannot claim the invitation.
- The invitation is row-locked and marked accepted inside the same transaction as membership, customer profile and consent writes. Replays are rejected.
- The new route does not accept a password and does not modify the global password.
- Customer checkout still uses P21 server-side pricing, tax, stock reservation, order creation and idempotency. Client-supplied totals/payment-success state are not trusted.
- Online checkout remains unavailable in the mobile UI because the repository has no real PSP SDK/session creation and redirect/deep-link return integration. P21 signed callback is a confirmation adapter, not a customer payment session. The UI must not claim an online payment has been initiated or completed.
- COD remains the available mobile checkout path subject to P21 fulfilment rules. COD pickup is rejected by the existing commerce service.
- P25 delivery serviceability values remain hints only. P26 does not promise delivery based on an approximate city/postal/radius match; authoritative address validation, fee, capacity and slots remain P28 work.

## API
- `POST /api/auth/customer-invitations/accept-existing` — authenticated. Body: `{ token, termsAccepted: true, privacyAccepted: true, policyVersion? }`. Returns the linked tenant slug and existing user identity.
- Existing P21 customer APIs remain the single-store commerce contract:
  - `POST /api/commerce/carts`
  - `GET /api/commerce/carts/:cartId`
  - `POST /api/commerce/carts/:cartId/lines`
  - `PATCH /api/commerce/carts/:cartId/lines/:lineId`
  - `POST /api/commerce/checkout`
  - `GET /api/commerce/orders`
  - `GET /api/commerce/orders/:orderId`
  - Store order queue and status endpoints under `/api/commerce/stores/:storeId/orders`.

## Deliberate scope boundaries
- No multi-store cart, order splitting or parent/child orders (P27).
- No provider-specific online payment SDK/session/redirect, webhook onboarding, refunds or chargebacks (P29 / payment integration).
- No authoritative delivery zone, fee, slot or capacity engine (P28).
- No invitation email/SMS worker or self-service tenant membership request.
- No new storefront web checkout integration in this phase.
- No runtime claim: PostgreSQL migrations, API integration, Expo build and device checkout still require a configured environment.

## Verification
See `P26-VERIFICATION-REPORT.md`. Static source and archive checks are not substitutes for PostgreSQL/RLS, API integration, payment-provider sandbox and physical-device tests.
