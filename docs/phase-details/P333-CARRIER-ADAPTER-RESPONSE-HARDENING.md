# P333 — Carrier adapter response and outcome hardening

- Carrier HTTP JSON responses are streamed with a 64 KiB cap, require valid JSON objects, and reject empty, malformed, oversized or array/scalar payloads.
- Carrier label downloads are streamed with a 5 MiB cap rather than buffering unbounded response bodies before checking size.
- Deterministic 4xx shipment-creation responses become failed/rejected outcomes; 408/409/425/429 and 5xx remain outcome_unknown and require lookup/reconciliation.
- Added response/outcome contract coverage. Named carrier integrations, rate shopping, carrier settlement and provider/device acceptance remain open.
