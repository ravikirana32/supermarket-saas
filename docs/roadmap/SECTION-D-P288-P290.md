# Section D implementation — P288 and P290

## P288 — multi-store marketplace
- Marketplace checkout accepts online payment with a provider code and pickup fulfilment. Each child order remains owned by its store/tenant and creates its own native commerce payment; the parent records store-wise payment allocations.
- Parent totals are normalized into a selected settlement currency using explicit MARKETPLACE_FX_RATES_JSON rates. Rates are snapshotted on every parent child row (fx_rate, fx_source, settlement_amount_minor). No implicit or guessed FX rate is used.
- Online parent status is aggregated from child payment status when the parent order is read. Child cancellation/return requests can be initiated together using the parent cancellation endpoint; each store retains its own approval and refund execution authority.
- A durable saga-attempt ledger and marketplace:saga-recovery-worker retry failed child-order compensation. The worker uses an advisory lock per parent, records each attempt and leaves unresolved children flagged for manual review.
- FX config example: MARKETPLACE_FX_RATES_JSON={"USD:INR":83.25,"EUR:INR":90.10}. Rates are operator-supplied; use an authoritative source and refresh them before checkout.
- Payment checkout sessions remain per child order using the existing commerce payment-session workflow; this is store-wise split allocation, not a single aggregated PSP charge.

## P290 — carrier ecosystem
- Added durable carrier shipment records, idempotency keys, attempt counts, unknown-outcome state, provider shipment IDs, tracking codes and label URL persistence.
- Added Store Admin endpoints to create a shipment, refresh tracking and download a provider label. Labels are restricted to HTTPS and the configured carrier origin, limited to 5 MiB, and accepted only as PDF/PNG/JPEG.
- Carrier requests use a provider-neutral REST adapter contract and a stable idempotency key. Unknown create outcomes retain the same key to prevent accidental duplicate bookings.
- Configure DELIVERY_CARRIER_ADAPTERS_JSON as a tenant/carrier JSON map containing baseUrl, apiKey, supportsShipmentCreate, supportsTracking and supportsLabels. Store the value in the deployment secret manager.
- Adapter contract: POST /shipments with idempotency-key; response shipmentId, trackingCode and optional labelUrl. GET /shipments/{providerShipmentId}/tracking returns events[] with stable eventId, status and optional note.
- Existing signed carrier webhooks remain supported through DELIVERY_CARRIER_WEBHOOK_SECRETS_JSON.

## Operational acceptance still required
- Configure production FX rates and carrier adapter credentials; validate provider endpoint contract and sandbox account before enabling live shipment booking.
- Local TypeScript build, migrations/rollback, PostgreSQL RLS/concurrency, payment-provider callbacks, multi-store cancellation/refund, carrier sandbox, driver mobile background execution, OTP/POD policy, and browser/mobile E2E were not run. This is not production certification.