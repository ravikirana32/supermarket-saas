# P26 Delivery Report — Marketplace Ordering

**Status:** Source implementation delivered; runtime validation pending  
**Baseline:** P25 cumulative  
**Phase:** 26 / 30

## Delivered
- Authenticated existing-customer invitation linking across tenant boundaries, reusing the existing global identity and password.
- One-time invitation row locking, expiry validation, identity email/phone match, tenant membership activation, customer-role grant, tenant customer-profile upsert and explicit consent history.
- Customer mobile UI for linking an existing account to an invited tenant.
- Mobile checkout idempotency key persists through failed/retried attempts and rotates only after successful order creation.
- Existing marketplace store discovery → store selection → catalogue → persistent cart → COD checkout → order history/detail flow retained.
- Existing P21 order lifecycle and store-side fulfilment queue/status endpoints retained.
- P25 marketplace visibility and accepting-orders gates continue to block hidden or paused stores.
- P26 contract tests and phase documentation added.

## Payment and fulfilment constraints
- Online PSP checkout remains intentionally blocked in the customer app. The existing signed payment callback does not create a PSP checkout session or redirect URL.
- COD uses the existing P21 server-side checkout rules; COD pickup remains rejected by the commerce service.
- Delivery serviceability hints are not treated as delivery promises. Authoritative zone/address validation, fee, slot and capacity checks remain P28 scope.
- Multi-store carts and split orders remain P27 scope.

## Gap changes
- GAP-163 updated: existing-account linking is now implemented; invitation admin UX and delivery remain incomplete.
- Added GAP-175 through GAP-179 for account-linking verification, marketplace customer journey integration, PSP session integration, delivery serviceability and runtime verification.
- GAP-153 remains OPEN until a real provider session and customer return flow exist.

## Verification
P26 static verification results are recorded in `P26-VERIFICATION-REPORT.md`. No PostgreSQL migration was required for this phase. Database-backed invitation concurrency/replay, cross-tenant RLS, checkout integration, provider sandbox and Expo device tests are not claimed.
