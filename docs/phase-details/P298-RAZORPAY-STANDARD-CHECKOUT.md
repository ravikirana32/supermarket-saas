# P298 — Razorpay Standard Checkout

## Source implementation
- Added a direct Razorpay Standard Payment Links provider for authenticated and verified guest single-store checkout. The existing generic hosted-session adapter remains available as a fallback.
- Payment Links are INR-only, full-payment, 30-minute links. Each link uses a per-session-attempt provider reference derived from the local payment UUID and includes tenant/order/payment correlation notes.
- Link creation first looks up the reference ID and recovers an existing provider link after an unknown POST outcome. Stale in-flight requests reuse the previous attempt reference; expired links can be renewed with a new attempt reference.
- The provider checkout URL is validated against the Razorpay hosted checkout origin before it is stored and returned to the storefront.
- Callback return paths are derived from the order's tenant slug, storefront slug and store code, so multi-tenant storefronts return to the correct storefront.
- Added server-side Payment Link callback signature verification, provider API re-fetch of the Payment Link and captured payment, exact amount/currency/reference/notes/session checks, and settlement through the existing order payment lifecycle.
- Added signed payment_link.paid webhook processing. Callback and webhook delivery are idempotent, including duplicate delivery of the same captured payment under different provider event IDs.
- Added validated feature/configuration flags and environment examples. Generic payment adapters are preserved.

## Boundaries
- Standard checkout currently accepts INR and full payment only; partial capture/payment links are not enabled.
- Provider refund and chargeback automation remain Section F follow-up work (P299). Marketplace Razorpay Route remains a separate parent/child seller-settlement flow.
- Test/live credentials, callback/webhook registration, sandbox payment attempts, provider reconciliation, typecheck/build, automated tests, migrations/rollback and browser/mobile acceptance remain deferred to the user's local validation window.
