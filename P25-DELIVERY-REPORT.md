# P25 Delivery Report — Store Discovery

**Status:** Source implementation delivered; runtime validation pending  
**Baseline:** P24 cumulative  
**Phase:** 25 / 30

## Delivered
- Tenant-RLS protected discovery profile migration.
- Store discovery profile configuration API for authorized store managers.
- Public cross-tenant marketplace store listing and store detail APIs.
- Search by store/display name, store code and locality; filters for city, state, postal/service area, store type, configured category, delivery/pickup, featured and open-now.
- Optional coordinate/radius filtering using Haversine distance.
- Operating-hours summary and current-open calculation in store timezone.
- Delivery service-area hints based on configured postal codes, cities and optional radius; P21 cart/checkout store resolution now rejects hidden stores and stores with `acceptingOrders=false`.
- Customer mobile app marketplace search and store selection.
- Preserved manual store selection and branded app deep links.
- Updated documentation, phase tracker and master gap register.

## Important behavior
Only active tenants, active stores and published storefronts with marketplace visibility enabled are discoverable. A store may be configured to stop accepting orders while remaining visible. Serviceability results are explicitly informational and cannot replace checkout validation. Stores without coordinates are omitted from explicit radius searches.

## Limitations
No admin web application exists in the repository; profile management is API-only. No geocoding or GPS permission flow. No authoritative delivery zone/capacity/fee/slot enforcement at checkout. Store hours are read-only and holiday exceptions are not supported. Cross-tenant discovery enumerates tenants sequentially and requires a future shared search index/cache for scale.

## Gap changes
- GAP-151 updated from OPEN to PARTIAL.
- Added GAP-169 through GAP-174 for admin UI, authoritative serviceability, hours/holidays, geocoding, search scale and runtime verification.

## Open-gap snapshot
The master register contains 172 gap entries: 83 OPEN and 89 PARTIAL (status counts include legacy case variants). P25 updates GAP-151 from OPEN to PARTIAL and adds GAP-169 through GAP-174.

## Verification
Static checks passed: 100 TypeScript/TSX files transpiled with zero syntax diagnostics; JSON 17/17; Markdown fences 108/108; documentation checker 54 files; tenant brand config valid; P25 source contract assertions 12/12. PostgreSQL, runtime integration, semantic typecheck, query plans and mobile build/device tests are not claimed.
