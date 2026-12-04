# P380 — Time-window-aware consolidated multi-store delivery routing

## Delivered
- Replaced fixed parent-child sequence routing with an OSRM-compatible road-duration/distance matrix for all store pickups plus the customer destination.
- Anchors the first pickup to the earliest published slot window, then selects the shortest road-time next stop that can still meet its published pickup window, including a 10-minute hand-off dwell.
- Includes the final pickup-to-customer leg in total road distance, driving duration and estimated delivery time.
- Persists the optimized route plan, route warning, per-store sequence, per-leg distance/duration and estimated pickup arrival.
- Uses chronological slot/parent order with explicit warning and null route metrics when routing is not configured, coordinates are incomplete, or no feasible route satisfies the published windows.
- Exposes provider identity, tracking data, route plan and per-leg carrier state through the customer delivery consolidation API. Dispatch payload includes the same route plan.

## Boundaries
- The route starts at the first pickup store because no courier/device starting location is available in this workflow.
- Live traffic, dynamic rerouting after dispatch and provider-certified route acceptance remain outstanding.
- Local routing-provider, migration/RLS, TypeScript/build, API and browser/mobile acceptance remain owner-deferred.

## Acceptance
- Added focused P380 source contract tests; authored but not executed here.
