# Delhivery B2C carrier integration runbook

## Scope

The native Delhivery connector uses the Delhivery Express / B2C parcel API. It is not the Delhivery B2B freight API. Shiprocket remains unchanged and generic carrier adapters remain available.

Implemented server-side operations:
- Tenant-encrypted API token and account identity, with independent staging and production credentials
- Pincode serviceability and connection test
- Forward shipment manifestation with unique order reference, seller GSTIN, product HSN, package weight/dimensions and optional e-waybill
- Waybill persistence, tracking pull and scan-push webhook ingestion
- PDF packing-slip / shipping-label retrieval
- Warehouse pickup request creation
- Pre-pickup cancellation
- NDR reattempt and consignee detail correction
- Store Admin connection and shipment operations, plus Superadmin cross-tenant carrier monitoring and reconciliation

## Delhivery account prerequisites

Obtain these from the Delhivery account/business contact:
- Exact registered client / HQ name (case-sensitive)
- Staging API token
- Production API token (separate from staging)
- Registered pickup-location name for each store/warehouse (exact case)
- Confirmation that the account is enabled for the required Prepaid and COD services
- Seller GSTIN and valid product HSN/SAC classification
- Delhivery scan-push webhook setup confirmation

The API token is static and environment-specific. Never place it in browser environment variables, frontend source, logs, or repository files.

## Server encryption configuration

The connector uses the existing tenant provider credential vault and the same server-side AES-256-GCM keyring as Shiprocket:
- `DELIVERY_CREDENTIALS_ENCRYPTION_ACTIVE_KEY_ID`
- `DELIVERY_CREDENTIALS_ENCRYPTION_KEYS_JSON` (or the legacy v1 key variable)

All API instances that share the database must have the same keyring. Provision keys through the deployment secret manager. Back up the keyring separately from the database; losing the keyring makes encrypted provider credentials unrecoverable.

## Store Admin setup

1. Open Store Admin → Delivery → Delhivery account connection.
2. Select Staging and enter the staging token, exact Delhivery client name and seller GSTIN.
3. Enter a known serviceable pincode and select **Test token**. This validates the token against Delhivery's pincode API without persisting the submitted token.
4. Select **Save encrypted credentials**. The token is encrypted at rest and never returned. The generated scan-push token is displayed once; copy it securely.
5. For production, complete staging/UAT first, then save the separate production token and select Production.
6. To disable the integration, use **Disable connection**. Sensitive writes require recent MFA.

Saving a new token also rotates the generated scan-push token. Reconfigure the Delhivery webhook header after every save or rotation.

## Delhivery scan-push webhook

The API exposes the tenant endpoint shown in the Store Admin connection panel:
`/api/carriers/delhivery/tenants/{tenantId}/webhooks`

Configure Delhivery to POST its scan payload to the public HTTPS URL formed from the API origin and this path. Configure the custom header:
`x-delhivery-webhook-token: <one-time token shown after save/rotation>`

The endpoint validates the token using constant-time comparison, validates the Shipment/AWB/status envelope, normalizes the scan and applies it through the existing tenant-scoped delivery event path. Delhivery's webhook subscription is configured by Delhivery support/account operations; it is not an API call from this application. Ask Delhivery to send a test scan after the endpoint and header are configured.

If the one-time token is lost, rotate it in Store Admin and update Delhivery's configured header. The API does not reveal the saved token again.

## Shipment prerequisites and booking

Before booking:
- Confirm the store's exact Delhivery pickup-location name.
- Confirm the destination pincode is serviceable for the selected payment mode.
- Every order line must have an HSN/SAC code snapshot.
- The tenant seller GSTIN must be configured.
- For shipment value above ₹50,000, provide the 12-digit e-waybill number.
- Package weight and dimensions must be accurate.

The connector serializes one HSN code per order unit as a comma-separated `hsn_code` string, based on Delhivery's documented allowance for multiple HSN codes when quantity is greater than one. Confirm this representation against the merchant's staging account before production; do not change the field mapping without provider confirmation.

An ambiguous manifestation result is marked `outcome_unknown`. The system does not blindly manifest the order again. If the waybill was not persisted, an operator must investigate the Delhivery account before any manual recovery. A known waybill can be reconciled through tracking.

## Pickup, labels, tracking and cancellation

- The shipment is manifested first and the waybill is stored as the provider shipment ID and tracking code.
- Download the Delhivery PDF packing slip from the label action.
- Request pickup with the registered pickup location, pickup date, pickup time and expected package count. Pickup requests are grouped by registered warehouse within the selected store. The connector blocks another request while a previous pickup group for that tenant warehouse remains open; tracking scans must show pickup before the next group is scheduled. Schedule during the account's working hours.
- Tracking can be refreshed manually; Delhivery scan-push events use the same delivery event pipeline.
- Cancellation is allowed only in provider-supported pre-pickup states. The connector checks the current provider status before sending cancellation. Delhivery may represent cancellation of forward COD/Prepaid shipments as Returned, so do not equate the initial cancellation request with final shipment state.

## NDR operations

The Store Admin exposes:
- Reattempt, restricted to Delhivery's documented eligible NSL codes
- Consignee name, phone and address correction, restricted to pending packages
- Deferred delivery date, restricted to documented NSL codes and the six-day maximum from the first pending scan

NDR requests are asynchronous. The returned provider request/UPL ID is recorded in carrier action history; Store Admin can poll the provider result and reconcile per-waybill success/failure.

## Tests and owner acceptance

Run from `backend/api`:
```sh
npm run test:p771-delhivery-client
npm run test:p771-delhivery-credential-vault
npm run typecheck
npm run build
```

The source tests are authored and registered; they have not been executed in this environment. Before production certification, the owner must:
1. Apply migration `202612060011-delhivery-native-carrier.sql` and verify rollback in disposable PostgreSQL.
2. Verify tenant RLS isolation and recent-MFA enforcement for credential writes, disable, webhook rotation, pickup, cancellation and NDR.
3. Verify credential ciphertext and webhook token never appear in logs or status responses.
4. Run staging pincode, Prepaid/COD manifest, waybill, PDF label, pickup, tracking, cancellation and NDR scenarios with the merchant's real Delhivery staging account.
5. Verify scan-push with Delhivery using a live test waybill and the configured custom header.
6. Validate multi-store isolation, retry/ambiguous-outcome behavior, Store Admin and Superadmin browser flows, API build and production configuration.
7. Complete Delhivery's account-side webhook/UAT process and obtain business approval before switching to production.

Do not describe the connector as production-certified until all owner acceptance items pass.


## Reverse pickup for approved customer returns

- Store Admin can approve a return request and create a Delhivery reverse pickup from the original delivered customer address.
- The reverse manifest uses `payment_mode=Pickup` and `package_type=Pickup`. Delhivery schedules the reverse pickup; do not call the forward `/fm/request/new/` pickup endpoint for a reverse shipment.
- The exact registered Delhivery `pickup_location` is required. When no separate return-address fields are supplied, Delhivery routes the returned parcel to the account's registered warehouse.
- The customer's return pickup PIN must have Delhivery pickup serviceability. The package weight, dimensions, HSN, declared return value and e-waybill requirement are validated before manifest dispatch.
- Reverse AWBs are stored separately from forward delivery shipments. Scan-push webhooks are routed to the reverse-pickup ledger before the normal forward shipment handler.
- Store Admin must refresh/receive a terminal DTO/delivered-to-origin scan before completing the return inspection. A cancelled or ambiguous reverse pickup is not treated as physically received.
- An ambiguous reverse manifest outcome is marked `outcome_unknown`; automatic re-manifest is blocked. Investigate the provider order reference and resolve manually before retrying.
- Customer mobile and storefront order details display reverse pickup provider status and AWB. Superadmin carrier operations includes tenant-level reverse pickup health aggregates.
- Return inspection and refund completion remain separate: reverse pickup receipt is not itself an inspection, restock, refund or refund confirmation.
