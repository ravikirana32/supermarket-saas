# P318 — Road-aware delivery route preview

## Scope
- Add optional OSRM-compatible table API integration configured by `DELIVERY_ROUTING_PROVIDER_URL`.
- Send only validated GPS coordinates and request road distance/duration matrices; validate response dimensions and numeric reachability.
- Use road duration for nearest-next-stop sequencing, road distance as tie-breaker, and report per-leg/total distance and estimated duration.
- Apply road-aware sequencing to single-route previews and each driver's route after workload/schedule balancing.
- Fall back explicitly to great-circle sequencing with a warning when no provider is configured, the matrix is unavailable/invalid/unreachable, or provider point limits are exceeded.
- Update Store Admin preview to show routing mode, fallback warning and estimated minutes.

## Configuration and limits
- Set `DELIVERY_ROUTING_PROVIDER_URL` to an OSRM-compatible HTTPS base URL (HTTP is allowed only for localhost/127.0.0.1/osrm in private development networks).
- Provider live traffic, dynamic reassignment and operational ETA guarantees are not implemented.
- Provider/network, build/typecheck, test execution and browser acceptance remain deferred.
