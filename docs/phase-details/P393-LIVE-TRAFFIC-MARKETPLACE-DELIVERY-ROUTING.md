# P393 — Live-traffic marketplace delivery rerouting

## Delivered
- Signed carrier webhooks may include bounded driver coordinates and capture time. Only fresh, monotonically newer locations are stored; stale or duplicate coordinates do not overwrite newer positions.
- Added a server-side Google Routes API adapter using DRIVE + TRAFFIC_AWARE, an explicit response field mask and a server-only API key.
- On fresh carrier location updates, the backend rate-limits route refreshes and recalculates the remaining fixed stop sequence from the current driver position to the customer destination.
- Traffic duration is stored separately from static duration. Per-store arrival estimates, final customer ETA, route source and route revision are updated.
- Each traffic route revision is persisted in an append-only, user-isolated history table. Customer mobile displays traffic-aware ETA versus typical/static duration.
- Added an authenticated manual route-refresh endpoint; refresh is throttled and returns explicit not-configured/stale/throttled outcomes when appropriate.

## Configuration
- Set \`GOOGLE_MAPS_ROUTES_API_KEY\` on the API service and restrict the key to Routes API.
- Optional \`GOOGLE_ROUTES_COMPUTE_URL\` is accepted only when it resolves to the official HTTPS Routes API endpoint.
- Carrier webhook field mapping may map a location object with latitude, longitude and optional capturedAt.

## Boundaries
- The route refresh preserves the current remaining store-stop sequence; it recalculates traffic-aware paths/ETAs rather than reordering stops or tracking a driver continuously.
- Google Routes traffic-aware requests may have higher latency and billing than traffic-unaware requests. External API enablement and sandbox/production acceptance remain deployment responsibilities.
- Local migration/RLS, TypeScript/build, webhook/provider and mobile/browser acceptance remain owner-deferred.

## Acceptance
- Added focused P393 source contract tests; authored but not executed here.
