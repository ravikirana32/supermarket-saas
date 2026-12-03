# P305 — Polygon Delivery Service Zones

## Source implementation
- Added optional Polygon GeoJSON storage to delivery service zones, including a database-level geometry-type/coordinate-array guard and a partial lookup index.
- Added API validation for longitude/latitude bounds, at least four points per ring and closed rings.
- Delivery-zone matching now supports point-in-polygon checks, including exclusion holes, while preserving city, postal-code and circular-radius matching.
- Added a Store Admin polygon GeoJSON editor to the service-zone create/edit flow. Checkout remains the authoritative serviceability check.

## Acceptance boundaries
- GAP-193 advances OPEN → PARTIAL. Interactive map drawing, topology/self-intersection validation and advanced multipolygon editing remain.
- Migration/rollback, PostgreSQL, geometry edge-case tests, build and browser acceptance remain owner-deferred.
