# P263 — Mobile Guest Checkout and Payment Return Continuity

## Delivered
- Expo app supports a guest mode without creating an authenticated session.
- Guest cart is held locally and persisted in Expo SecureStore until verification and checkout.
- Email/SMS OTP challenge, verified contact and optional alternate-channel transactional fallback consent use the P262 public storefront APIs.
- Guest session capability is stored in SecureStore and sent only as x-guest-checkout-token. The backend keeps only a token hash and scopes it to tenant/store for seven days.
- Guest mobile checkout is cash-on-delivery only and uses server-authoritative cart, pricing, tax, stock, delivery and order posting.
- Guest delivery-slot lookup and paired GPS latitude/longitude are supported.
- Guest order list/detail/cancellation, password claim for new guest identities and guest logout are integrated.
- Store changes clear/revoke the previous guest capability and discard its local cart.
- Authenticated mobile checkout uses P261 payment session config, requests a provider session and opens the allowlisted hosted checkout URL using React Native Linking.
- P261 payment session creation appends payment_id and order_id to the fixed return URL.
- Expo deep-link parser validates both identifiers as UUIDs. The app persists payment return details and, after the customer signs in, queries a read-only payment status endpoint scoped to the authenticated tenant/customer.
- Existing app.config.js supports iOS associated domains and Android verified app links via BRAND_APP_LINK_DOMAIN.

## Configuration
- Configure PAYMENT_ADAPTER_RETURN_URL to an HTTPS URL on the same host as BRAND_APP_LINK_DOMAIN, with the app's checkout return route (for example /checkout/return).
- Configure BRAND_APP_LINK_DOMAIN to the exact return host without scheme/path.
- The payment adapter must preserve payment_id and order_id query parameters when redirecting back.
- For local development/custom schemes, configure the Expo scheme and provider return/deep-link behavior consistently.

## Boundaries
- Guest checkout is COD-only. Guest hosted payment sessions are not enabled.
- Mobile return status is queried after sign-in; there is no automatic polling. A user can manually recheck while status remains pending.
- Named PSP SDK certification, callback delivery, refunds, chargebacks and provider reconciliation remain.
- Expo build, app-store signing, universal-link association files, device E2E, OTP delivery, PostgreSQL/RLS and provider sandbox validation are not executed here.
