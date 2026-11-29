# P264 — Guest Online Payments and Customer Payment Recovery

## Delivered
- Guest checkout now accepts either cash-on-delivery or online payment while keeping pricing, tax, promotions, stock reservation and delivery calculation in the authoritative checkout service.
- Fixed the guest checkout handoff to pass the validated delivery address and selected delivery slot (the previous final call omitted both).
- Added public, rate-limited payment-session capability discovery that exposes only enabled/provider code, never adapter secrets.
- Added guest-token-protected hosted payment session creation. The service verifies that the payment belongs to the verified guest customer and selected store before calling the P261 signed, HTTPS-origin-allowlisted adapter.
- Added guest-token-protected, read-only payment status lookup scoped to the same tenant, store and customer.
- Web storefront and Expo app can select online payment for a verified guest, create a hosted session and open the provider checkout. COD remains available when the adapter is not configured.
- Both clients verify the final payment state from the server after a return link; a browser/app return alone never marks an order paid.
- Guest cart is retained during a pending/failed online attempt. Failed attempts can prepare a new idempotency key and place a new order rather than replaying the failed order.
- Added contract tests, CI wiring and roadmap/gap documentation.

## Payment and recovery boundaries
- Provider callback signature verification remains the sole payment-settlement authority. Client redirects/status URLs cannot settle payment.
- The existing payment session is not silently recreated after its expiry. The customer must cancel/review the stale pending order and create a fresh order/session; automatic same-order session renewal is a follow-up.
- Provider-specific SDK certification, sandbox transactions, refund/chargeback handling and automated reconciliation remain pending.
- OTP and payment delivery depend on configured workers/provider credentials.
- Database, RLS, browser, Expo device and provider runtime acceptance are not executed in this authoring environment.

## Gap status
- GAP-139, GAP-147 and GAP-153 remain PARTIAL with guest online initiation and guest status continuity added; provider certification, expiry recovery, refunds/chargebacks and cross-client runtime proof remain.
- Inventory remains 180 classified IDs: 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.
