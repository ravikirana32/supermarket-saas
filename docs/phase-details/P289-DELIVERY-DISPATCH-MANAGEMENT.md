# P289 — Delivery dispatch management

## Objective
Improve store delivery operations with driver workload visibility, route planning and safe dispatch decisions while preserving tenant/store authorization.

## Delivered source changes
- `GET /api/stores/:storeId/delivery/drivers` returns active and queued/failed workload counts per active store member. Drivers with fewer active deliveries sort first.
- `POST /api/stores/:storeId/delivery/route-plan` accepts 1–100 delivery IDs and a dispatch start coordinate. The endpoint is protected by authentication, store context and `delivery.manage`.
- Route planning accepts only delivery records in the same tenant/store and in queued, assigned or accepted states. Every requested ID must resolve to an eligible record.
- Coordinates are read from the persisted address snapshot (top-level latitude/longitude or coordinates.latitude/longitude). Invalid or missing coordinates fail closed.
- A deterministic nearest-neighbour great-circle planner returns ordered stops, sequence numbers, total estimated distance and generation time. The endpoint is preview-only and does not mutate assignments.
- Corrected missing `listStoreDrivers` and `closeDeliverySlot` imports in the delivery router.

## API
`POST /api/stores/:storeId/delivery/route-plan`
```json
{"deliveryIds":["00000000-0000-4000-8000-000000000001"],"startLatitude":12.9716,"startLongitude":77.5946}
```

## Store Admin dispatch workspace
- Added a Delivery dispatch tab with store-scoped delivery loading, status filtering, queue metrics, active driver workload, and manual assignment/reassignment for queued, assigned or failed deliveries.
- Driver selection displays current active delivery counts so dispatchers can spread work. The board refreshes after successful assignment.
- Route preview can be requested from the current delivery list using a dispatcher-supplied start coordinate. Ordered stops and straight-line estimated distance are shown with a clear preview-only warning.

## Explicit limitations
This is not road-network routing: distances are great-circle estimates and do not account for traffic, road restrictions, delivery time windows or vehicle constraints. The route plan is not automatically assigned to a driver. Driver shift calendars, availability, capacity limits, background optimization remain open. Do not interpret route preview as a committed dispatch.

## Validation deferred
Run API typecheck/build, delivery contract tests, PostgreSQL RLS/tenant-isolation tests, API authorization tests and Store Admin browser acceptance locally. No build, database, browser or runtime test was executed in this implementation session.

