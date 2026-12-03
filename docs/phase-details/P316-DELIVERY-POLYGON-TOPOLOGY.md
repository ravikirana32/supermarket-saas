# P316 — Delivery polygon topology and multipolygon support

## Scope
- Add reusable GeoJSON Polygon/MultiPolygon validation for coordinate ranges, closed rings, non-zero area and self-intersection.
- Validate hole containment, reject overlapping/nested holes and reject overlapping/touching/contained MultiPolygon parts.
- Extend point-in-polygon checkout matching to MultiPolygon while preserving exclusion-hole behavior.
- Enforce geometry validation on service-zone create/update and extend API schema support for MultiPolygon.
- Add focused geometry unit tests and a source contract probe.

## Remaining gap
- Interactive map drawing/editing is still outstanding; Store Admin currently edits GeoJSON coordinates. Traffic routing and provider/device acceptance remain separately scoped.
- User-run typecheck/build, automated tests, PostgreSQL/RLS and browser acceptance remain deferred.
