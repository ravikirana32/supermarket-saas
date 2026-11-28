# P28 — Delivery Platform

## Objective
Provide authoritative store delivery serviceability, delivery fees, time-slot capacity, driver assignment, dispatch state and customer tracking for single-store and multi-store marketplace child orders.

## Data model
Migration `database/migrations/202611250023-delivery-platform.sql` adds:
- `delivery.store_delivery_profiles`: store enablement, base/per-kilometre fee, free-delivery threshold, max distance, COD policy, preparation time and slot policy.
- `delivery.service_zones`: enabled city/postal-code zones or GPS radius zones.
- `delivery.delivery_slots`: store time windows with capacity and atomic reserved count.
- `delivery.deliveries`: one delivery leg per tenant order, unique tracking code, address snapshot, slot, driver and status.
- `delivery.delivery_events`: append-only status timeline.

All five tables use forced tenant RLS through `app.tenant_id`. Slot and delivery event foreign keys include tenant/store identity to prevent cross-tenant or cross-store references.

## Store configuration and operations APIs
All store APIs require authentication, tenant membership, store context and `delivery.manage`:
- `GET /api/stores/:storeId/delivery/config`
- `PUT /api/stores/:storeId/delivery/config`
- `POST /api/stores/:storeId/delivery/zones`
- `PUT /api/stores/:storeId/delivery/zones/:zoneId`
- `PATCH /api/stores/:storeId/delivery/zones/:zoneId/enabled`
- `POST /api/stores/:storeId/delivery/slots/generate`
- `GET /api/stores/:storeId/delivery/slots?from=&to=`
- `POST /api/stores/:storeId/delivery/slots/:slotId/close`
- `GET /api/stores/:storeId/delivery/drivers`
- `GET /api/stores/:storeId/deliveries`
- `POST /api/stores/:storeId/deliveries/:deliveryId/assign`
- `PATCH /api/stores/:storeId/deliveries/:deliveryId/status`

A driver must be an active member of the store before assignment. Driver job APIs expose only jobs assigned to the authenticated user:
- `GET /api/delivery/driver/jobs`
- `PATCH /api/delivery/driver/jobs/:deliveryId/status`

## Serviceability and pricing
At checkout the backend:
1. Requires an enabled delivery profile and at least one enabled service zone.
2. Matches the normalized customer city or postal code, or verifies coordinates against a configured radius.
3. Requires GPS coordinates when a radius zone, maximum distance or per-kilometre charge requires them.
4. Rejects addresses outside configured serviceability.
5. Computes fees on the server: base fee plus per-kilometre fee rounded up to the next kilometre, unless the free-delivery threshold is met.
6. Rejects COD when the store disables COD delivery.
7. If slot booking is mandatory, requires a valid future slot beyond the store preparation lead time.

Customer quote API:
- `POST /api/commerce/delivery/quote` with `cartId`, address, payment method and optional slot ID. Product/tax subtotal is recalculated server-side; client-submitted fee/subtotal is not accepted.

Available slots:
- `GET /api/commerce/delivery/slots?storeId=&from=&to=`
- Store operations can generate up to 48 consecutive slots in one request. Capacity is reserved with a conditional update inside the same tenant transaction as order creation. Competing checkouts cannot exceed capacity.

## Checkout integration
- P21 single-store checkout now uses the P28 authoritative quote and includes delivery fee in the order total.
- P27 multi-store checkout creates one delivery leg per child order and supports a distinct `deliverySlotId` per store cart.
- Delivery leg, slot reservation and order are committed in the same tenant transaction.
- Customer/store cancellation cancels the delivery leg and releases slot capacity.
- Store order completion is rejected until its delivery leg is marked `delivered`.
- COD is not marked paid by a driver event. Existing store order completion remains the point at which COD payment is posted.

## Delivery lifecycle
`queued → assigned → accepted → picked_up → in_transit → delivered`

Exception paths:
- `assigned/accepted → cancelled` where permitted.
- `picked_up/in_transit → failed → assigned` (reassignment) or `returned`.
- Driver updates are restricted to the assigned driver; store managers with `delivery.manage` can administer the delivery. The store must first move the order to `out_for_delivery` before pickup, transit or delivered events can be recorded.
- Every transition is recorded in append-only `delivery.delivery_events`.

## Customer tracking
- `GET /api/commerce/orders/:orderId` now includes a delivery object and event timeline for the authenticated customer.
- P27 marketplace parent-order detail includes delivery details for each child store and a consolidated delivery status.
- The customer mobile app can capture optional foreground GPS coordinates, view available slots, preview server-calculated delivery fees and follow tracking status/events.

## Deliberate scope limits
- Zones support city names, postal codes and circular GPS radius, not arbitrary polygon/geofence drawing.
- Delivery slots are generated by store operations; no recurring calendar generator or holiday engine is included.
- Driver identity is an existing active store member. Dedicated driver onboarding, driver app, background GPS tracking, route optimization, proof-of-delivery photos/signatures, carrier APIs and SMS/push delivery are not included.
- Customer GPS is optional and permission-based. City/postal service zones do not require GPS.
- Store delivery configuration/admin UI is not included; APIs are available for a future admin surface.
- Marketplace parent orders expose per-store delivery legs. A single courier collecting from multiple stores and one shared route is not implemented.
- No automated delivery dispatch/driver optimization or third-party carrier settlement. Delivery-fee GST classification and invoice/accounting allocation remain P29 finance scope.
- Runtime PostgreSQL, concurrency, API and native device tests remain pending.

## Migration order
Apply after P27:
`database/migrations/202611250023-delivery-platform.sql`.
