# P28 Delivery Report — Delivery Platform

**Status:** Source implementation delivered; runtime validation pending  
**Baseline:** P27 cumulative  
**Phase:** 28 / 30

## Delivered
- Store delivery profile: enablement, base/per-km charges, free threshold, max distance, COD enablement, preparation lead time and slot booking policy.
- Service zones by city, optional state code, postal code and GPS radius.
- Haversine distance validation and server-side fee calculation. Per-kilometre fees round distance up to the next kilometre; free threshold waives delivery fee.
- Time slots with capacity, slot generation/closure and atomic capacity reservation.
- Delivery leg per ecommerce/marketplace child order with high-entropy tracking code and address snapshot.
- Driver assignment restricted to active store members, assigned-driver job list and assigned-driver-only lifecycle transitions.
- Append-only delivery event history.
- Delivery cancellation and slot capacity release integrated with customer/store order cancellation.
- Store cannot complete a delivery order until the delivery leg is marked delivered. COD payment is not marked paid by driver actions.
- Customer delivery quote and slot discovery APIs.
- Single-store and multi-store checkout integration. Delivery fees are calculated by backend; clients cannot set fees.
- Customer mobile: available slots, optional GPS permission, fee estimate, single order tracking and per-store parent-order delivery tracking.

## Important behavior
- Delivery checkout is blocked until a store enables a delivery profile and configures an active service zone.
- Radius, max-distance and per-kilometre policies require GPS coordinates. City/postal zones can work without GPS.
- Mandatory slot booking is controlled by each store profile. Slot capacity is reserved transactionally at checkout.
- Multi-store parent orders continue to use independent delivery legs; this phase does not combine multiple store pickups into one courier route.

## Not included
- Store admin configuration UI; operations APIs are available.
- Dedicated driver app, background driver GPS, route optimization, proof-of-delivery, polygon/geofence zones, carrier integrations, holiday/recurring slot calendar, push/SMS delivery and automated driver dispatch.
- Delivery-fee GST classification and invoice/accounting allocation are not modeled yet (GAP-199).\n- Runtime database/API/mobile tests.

## Gap changes
- Added GAP-189 through GAP-199 for runtime validation, admin UI, driver app, polygon zones, route optimization, proof of delivery, carrier integrations, notifications, calendar/holiday support and consolidated multi-store courier routes.
