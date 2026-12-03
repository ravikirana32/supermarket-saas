# P317 — Interactive delivery service-zone map editor

## Scope
- Add an interactive Leaflet map editor to Store Admin service-zone setup.
- Support click-to-add coordinate vertices, closing outer/hole rings, undoing points, clearing geometry and adding multiple polygon areas.
- Serialize one area as GeoJSON Polygon and multiple areas as MultiPolygon; retain the raw GeoJSON editor for advanced edits.
- Use configurable `VITE_DELIVERY_MAP_TILE_URL`, OpenStreetMap default tiles and visible attribution.
- Add Leaflet dependencies and source contract probe.

## Deferred acceptance
- Map tile provider terms/quotas, network/CSP, browser interaction, typecheck/build and device acceptance remain deferred. P316 backend geometry validation remains authoritative.
