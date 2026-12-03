# P27 — Multi-store Ordering

## Objective
Allow a customer with active membership in participating stores to buy from multiple stores in one marketplace checkout while preserving each store's independent stock, order and fulfilment lifecycle.

## Architecture
- `marketplace.parent_orders` is the user-owned global parent record. It uses `app.user_id` RLS rather than a single tenant context.
- `marketplace.parent_order_children` links the parent to child ecommerce orders using `(tenant_id, order_id)` and stores each store's display metadata, amount, currency and sequence.
- `marketplace.parent_order_events` is append-only.
- Existing `commerce.orders` remain tenant-scoped. P27 child orders are tagged with `channel='marketplace'`.
- One child order is created per distinct store cart. The same global identity must already have active membership in every cart tenant (P26 invitation linking supports this).
- Parent order history hydrates each child under its own tenant transaction and only for the authenticated owner.

## Checkout flow
1. Customer selects 2–10 active store carts from participating tenants.
2. API verifies each tenant is active and the signed-in user has active membership.
3. API verifies cart ownership, active/non-empty state, distinct store identity, published storefront, marketplace visibility and accepting-orders state.
4. All stores must share one currency. Mixed currency orders are rejected rather than silently converted.
5. A parent order is created under a per-user advisory lock and stable idempotency key.
6. Child orders are created sequentially through the P21 `checkoutCart` service, using server-side pricing/tax, stock reservation and a shared delivery address. Child channel is `marketplace`.
7. Each child link is recorded; parent total and child count are finalized after all child orders succeed.
8. If a later child checkout fails, the orchestrator attempts to cancel previously created COD child orders to release reservations. The parent is marked failed. If any compensation fails, `compensation_required=true` is persisted for manual reconciliation.

## API
All endpoints require a valid global access token and do not require a single `x-tenant-slug` header:
- `POST /api/marketplace/orders`
- `GET /api/marketplace/orders`
- `GET /api/marketplace/orders/:parentOrderId`

POST body includes:
- `idempotencyKey`
- `paymentMethod: "cash_on_delivery"` (only supported method)
- `fulfilmentMethod: "delivery"` (only supported mode)
- `carts`: 2–10 `{ tenantSlug, cartId, customerNote? }` entries
- one shared `address`
- customer `profile`

Parent-order list/detail returns parent totals and per-store child order status/payment status. Existing `/api/commerce/stores/:storeId/orders` and child order status transitions remain the store's operational workflow. Customers can continue to inspect/cancel individual child orders through the existing tenant-specific order endpoints where allowed.

## Mobile app
- Save the current store cart into a secure multi-store cart list.
- Change store and add products to another store's cart.
- Submit saved carts plus the current cart as one marketplace parent order.
- Use one shared delivery address and COD.
- Show marketplace parent orders in order history and drill into per-store child order details.
- Multi-store cart metadata is persisted using Expo SecureStore.

## Deliberate constraints
- COD delivery only. Online split payment is not enabled because P26 has no provider session integration or payment allocation/refund orchestration.
- Pickup is not supported in a multi-store parent checkout.
- All participating stores must use the same currency; no FX conversion or consolidated multi-currency total.
- Delivery fees remain zero under P21. P25 service-area hints remain informational; P28 must provide authoritative delivery zones, fees, slots, capacity, allocation and tracking.
- Parent/child creation spans tenant transactions and is a saga, not a distributed ACID transaction. P301 persists request context and per-child checkpoints before execution, leases child creation with stable idempotency keys, resumes stale `preparing` parents, and retries compensation. Unknown child outcomes are preserved in a manual-review state rather than assumed absent.
- Store staff continue processing child orders independently. A cross-store parent order operations console is not included.

## Migration
`database/migrations/202611250022-marketplace-parent-orders.sql` creates parent orders, child links and parent events with forced RLS. Parent rows are isolated by `app.user_id`; child/event rows use the same user ownership boundary. The migration references existing commerce orders and store records and must be applied after P21/P25 migrations.

## Verification
See `P27-VERIFICATION-REPORT.md`. Static syntax and source checks do not prove PostgreSQL RLS behavior, saga concurrency, stock reservation integrity, or Expo runtime behavior.
