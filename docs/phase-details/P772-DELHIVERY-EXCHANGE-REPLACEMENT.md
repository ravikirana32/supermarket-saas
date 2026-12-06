# P772 — Native Delhivery exchange replacement fulfilment

## Objective
Complete the exchange replacement carrier lifecycle for Delhivery as a native provider path.

## Implementation
- Adds Delhivery as a native carrier in exchange replacement booking; it no longer falls through to the generic adapter.
- Validates recipient/address, Indian pincode, prepaid serviceability, replacement value, package dimensions/weight and each replacement unit's HSN and integer quantity before provider manifestation.
- Uses the tenant-encrypted Delhivery credentials, seller GSTIN, configured client identity and existing native manifestation client.
- Persists the provider channel reference before the external call. After provider acceptance, persists upload reference/waybill and converges exchange fulfilment plus append-only carrier-booked event.
- Unknown manifestation outcomes are marked outcome_unknown and never blindly replayed. Warehouse pickup remains a separate explicit operation.

## Tests and acceptance
- Adds source-contract tests for native path selection, preflight validation, per-unit HSN mapping, durable waybill/event convergence and ambiguous outcome protection.
- Tests are authored but not executed. TypeScript build, PostgreSQL/RLS, browser/mobile and Delhivery staging acceptance remain owner-deferred.
