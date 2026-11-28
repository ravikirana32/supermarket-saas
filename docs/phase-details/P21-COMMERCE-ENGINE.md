# P21 — Commerce Engine

## Delivered source scope
- Tenant-scoped customer profile foundation tied to authenticated identity users.
- Persistent per-customer/per-store carts, line add/update/remove, expiry timestamp and optimistic version counter.
- Cart ownership enforcement by authenticated user and tenant.
- Storefront publication and store delivery/pickup flags are checked before cart creation/checkout.
- Store assortment and active product/variant validation when adding cart lines.
- Server-side checkout uses the existing ecommerce price/tax quote engine; browser-supplied price, tax and delivery fee are not accepted.
- Delivery address snapshot and intra/interstate quote input.
- Atomic order + order-line + inventory reservation + stock movement + cart conversion transaction.
- Stable idempotency keys and PostgreSQL advisory lock for checkout replay serialization.
- Single fulfilment stock location selected only when every line has enough available stock.
- Online payment attempt records and signed HMAC confirmation/failure callback with provider-event replay protection.
- Payment confirmation marks order paid/confirmed; payment failure releases stock reservations.
- Cash-on-delivery order path; order is marked paid only when store marks it completed.
- Customer order list/detail/timeline and cancellation of eligible unpaid orders.
- Store order queue and validated fulfilment status transitions.
- Stock reservations are consumed into immutable stock issue movements on completion; cancellation/failure releases reservations.
- Tenant RLS across commerce customer, cart, order, reservation, payment and event tables.

## API routes
Authenticated tenant context:
- `GET /api/commerce/customer/profile`
- `POST /api/commerce/carts`
- `GET /api/commerce/carts/:cartId`
- `POST /api/commerce/carts/:cartId/lines`
- `PATCH /api/commerce/carts/:cartId/lines/:lineId` (null quantity removes line)
- `POST /api/commerce/checkout`
- `GET /api/commerce/orders`
- `GET /api/commerce/orders/:orderId`
- `POST /api/commerce/orders/:orderId/cancel`
- `GET /api/commerce/stores/:storeId/orders`
- `PATCH /api/commerce/stores/:storeId/orders/:orderId/status`

Signed provider callback (HMAC using `PAYMENT_ADAPTER_SECRET`):
- `POST /api/commerce/payment-adapter/confirm`

## Order lifecycle
- Online: `awaiting_payment` → `confirmed` → `processing` → `ready_for_pickup` or `out_for_delivery` → `completed`.
- COD: `confirmed` with `pending_cod` payment → processing/fulfilment → completed, which records payment as paid.
- Payment failure: `payment_failed`, reservations released.
- Eligible unpaid cancellation: `cancelled`, reservations released.
- Paid orders cannot be cancelled through this flow; refund workflow is required.

## Important boundaries
- Payment attempt persistence and signed callback exist, but no provider SDK/checkout URL/session creation is implemented. Integration must initiate payment with a supported provider and return provider instructions to the customer.
- Guest checkout, guest cart token security and cart merge are not implemented.
- Delivery fee is zero until a trusted store delivery fee/serviceability engine exists; client-supplied fees are deliberately ignored.
- Pickup/delivery time slots, address serviceability, distance/zone pricing, cutoff times and capacity are not implemented.
- One fulfilment location must satisfy all cart lines; split-location allocation is not implemented.
- Ecommerce promotions/coupons are not applied yet; P16 promotion calculation is not yet shared with ecommerce checkout.
- No reservation expiry worker or automatic timeout cancellation is delivered.
- Customer address book APIs, order return/refund, partial fulfilment and customer notifications remain open.
- Commerce order ledger is separate from POS billing bills; accounting/billing integration is planned for P29.
- No storefront React auth/cart/checkout UI integration is included; this phase delivers the authenticated commerce API foundation and store order APIs.

## Security
- Customer data and carts are isolated by tenant RLS and authenticated customer ownership.
- Store order listing/status changes require store-level permission.
- Payment callback validates raw-body HMAC using constant-time comparison, verifies provider, amount, currency and unique provider event. Late success after order closure is recorded for refund review.
- Order totals are computed server-side; no client amount is trusted.
- Checkout uses an advisory transaction lock and a unique tenant idempotency key.
- Stock is reserved with an atomic conditional balance update and immutable movement record.

## Verification boundary
Source transpilation and static contract assertions only. PostgreSQL migration application, concurrency, API integration, payment provider, RLS isolation and browser/mobile tests have not been executed.
