# P370 — Road-aware multi-store pickup sequencing

## Delivered in source
- Pickup plans now call the configured OSRM-compatible `DELIVERY_ROUTING_PROVIDER_URL` table API when all selected store pickup addresses have valid GPS coordinates.
- The earliest published pickup window anchors the first stop. Remaining stops are selected by shortest road travel time, then distance, while respecting each stop's published time window and a 10-minute pickup dwell.
- The plan persists route source, total road distance/duration, per-stop sequence, estimated arrival and an explicit fallback warning.
- If routing is not configured or coordinates are incomplete, the service retains chronological slot order and reports why; it does not invent road metrics.
- If the road route cannot satisfy all selected windows, chronological order is retained with a warning. Invalid provider matrices and provider failures fail closed.

## Remaining
- Live traffic, rerouting after a missed slot and customer-selected starting point are not part of this phase.
- Provider availability, local migration/RLS, build/typecheck/tests and browser/device acceptance remain owner-deferred.
