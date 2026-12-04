# P551 — Exchange replacement carrier booking

## Delivered
- Extended the existing tenant-configured carrier adapter to book exchange replacement fulfilments directly.
- Reuses the same HTTPS-only carrier configuration, bounded response parsing, provider idempotency key, lookup-before-retry and provider shipment identity validation as standard deliveries.
- Carrier shipment records now support exactly one source: a standard delivery or an exchange replacement fulfilment. Added tenant-correlated foreign key, unique exchange/carrier identity and guarded rollback.
- Successful booking stores provider shipment ID, tracking code, optional trusted label URL and updates the exchange fulfilment to shipped.
- Existing carrier webhook/tracking refresh flow already correlates exchange fulfilments by carrier code and tracking code; delivery completion still requires customer OTP/signature proof.
- Added store-scoped carrier booking endpoint requiring commerce order management permission and recent MFA.

## Validation
- Source contract authored, not executed.
- Migration/rollback, carrier sandbox, PostgreSQL/RLS, webhook, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
