# P771 — Native Delhivery B2C carrier integration

Customer-facing tracking is included in customer-mobile, storefront web and marketplace order details; driver-mobile workflows remain unchanged because Delhivery performs the external carrier leg.

## Objective

Add Delhivery as a first-class native B2C carrier alongside Shiprocket, preserving existing Shiprocket behavior and generic adapters. Complete the provider workflow across tenant credentials, serviceability, shipment manifestation, tracking, label, pickup, cancellation, NDR, webhooks, Store Admin and Superadmin operations.

## Source delivered on the P771 working branch

- Tenant-scoped Delhivery credentials are stored in the existing AES-256-GCM integration credential vault. The record includes environment, API token, exact Delhivery client identity, seller GSTIN and a generated scan-push webhook token. Status responses return metadata only.
- Store Admin supports staging/production token testing, encrypted save, disable, serviceability check and webhook-token rotation.
- Native B2C client uses Delhivery's Token authorization scheme and separate staging/production hosts.
- Shipment manifestation sends the required form-encoded `format=json&data=` payload, validates the provider response and persists the waybill and provider upload reference.
- Manifestation validates destination pincode serviceability, COD/Prepaid availability, GSTIN and HSN snapshots. Orders above ₹50,000 require a supplied 12-digit e-waybill.
- Unknown manifestation outcomes are not automatically retried. Manual-review states are also prevented from falling through to a second manifest request.
- Tracking refresh, PDF label retrieval, warehouse-grouped pickup requests, cancellation, NDR reattempt/deferred delivery/detail edits and asynchronous UPL result polling are integrated into the existing carrier shipment/action lifecycle.
- Delhivery scan-push webhooks use a tenant-specific custom header token, constant-time comparison, payload normalization and the existing delivery event pipeline.
- Superadmin carrier operations includes Delhivery reconciliation and provider action correlation.
- Migration adds provider pickup and asynchronous provider-action identifiers, with rollback.
- Contract tests cover serviceability, manifest, tracking, pickup, label, cancellation, NDR and credential cryptography.
- Runbook documents setup, security, provider account prerequisites and owner acceptance.

## Deliberate fail-closed boundaries

- Multiple HSN codes are serialized one per order unit as a comma-separated HSN string, following Delhivery's allowance for multiple HSN values. This exact serialization still requires staging-account acceptance before production.
- Deferred-delivery NDR is enabled only when the tracking response contains a valid first-pending scan; the requested date is checked against the provider's six-day maximum.
- A manifestation timeout without a persisted waybill remains manual-review only; the connector does not re-manifest blindly.
- Delhivery scan-push registration is an account-side Delhivery operation. The application provides the endpoint and custom header token but cannot register the webhook with Delhivery automatically.

## Validation status

- P771 was squash-merged to main in one phase commit: `21f903da2f681458ce1be291701def50806f1e0e` (PR #78). The working-branch commits are not present individually on main.
- Local dependency installation, TypeScript build, Vitest execution, PostgreSQL migration/RLS verification, browser acceptance and Delhivery staging/production certification have **not** been executed in this environment.
- P771 source implementation is **MERGED** to main as one phase commit. TypeScript builds, tests, PostgreSQL/RLS, browser/mobile acceptance and Delhivery staging/UAT remain owner-deferred; production certification is not claimed.
