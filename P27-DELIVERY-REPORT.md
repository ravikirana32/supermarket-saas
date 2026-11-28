# P27 Delivery Report — Multi-store Ordering

**Status:** Source implementation delivered; runtime validation pending  
**Baseline:** P26 cumulative  
**Phase:** 27 / 30

## Delivered
- Global user-owned marketplace parent order, per-store child links and append-only parent events.
- Forced RLS using authenticated global `app.user_id` for parent orders, child links and parent events.
- Cross-tenant cart validation: active tenant, active membership, cart ownership, non-empty cart, distinct store, published storefront, marketplace visibility and accepting-orders state.
- One child order per store, created using P21 server-side pricing/tax and stock reservation.
- Child orders are marked `channel='marketplace'` while preserving P21 single-store default `channel='ecommerce'`.
- Parent idempotency uses a per-user advisory lock. Parent total and child count are finalized after all child orders are linked.
- Best-effort saga compensation attempts to cancel previously created COD child orders if a later store checkout fails. Failed compensation is recorded using `compensation_required`.
- Parent order list/detail returns per-store child order/payment/fulfilment states and a consolidated fulfilment summary.
- Customer mobile app can save store carts, change store, submit saved carts plus the current cart as a consolidated COD delivery order, and view parent/child order details.
- Added P27 API contract tests and documentation.

## Deliberate restrictions
- 2–10 distinct store carts per parent.
- One shared currency per parent order; mixed currencies are rejected.
- COD delivery only. No online split tender, per-child payment session, refund allocation or chargeback workflow.
- Multi-store pickup is not supported.
- Delivery fee remains zero under P21; P25 serviceability hints are not authoritative. P28 owns delivery zones, fee, slots, capacity, allocation and tracking.
- Child orders are processed independently by store staff through the existing P21 store queue/status APIs.
- The cross-tenant checkout is a saga, not an ACID transaction. Compensation is best-effort and failed compensation is flagged; automatic reconciliation and stale-preparing recovery are pending.

## Gap changes
- Added GAP-180 through GAP-188 for saga compensation/recovery, mobile cross-store validation, split payment, delivery orchestration, currency/FX, multi-store pickup, runtime verification and parent-order operations visibility.

## Verification
Static verification results are in `P27-VERIFICATION-REPORT.md`. No claim is made that the migration was applied, PostgreSQL RLS was exercised, the backend was semantically typechecked, Vitest was executed, or the Expo app was built/tested on a device.
