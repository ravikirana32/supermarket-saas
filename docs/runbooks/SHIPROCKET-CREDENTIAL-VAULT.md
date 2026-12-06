# Shiprocket tenant credential vault operations

## Required server configuration

Set `DELIVERY_CREDENTIALS_ENCRYPTION_KEY` on every API instance to the same 32-byte key encoded as 64 hexadecimal characters for the original `v1` key. Generate a new key in a trusted secrets-management environment, for example:

```sh
openssl rand -hex 32
```

Do not commit the key, place it in frontend build variables, print it in logs, or share it with store users. Store it in the deployment secret manager and restrict read access to the API runtime. All API replicas that serve the same database must use the same keyring and active key ID. For multi-key operation, configure `DELIVERY_CREDENTIALS_ENCRYPTION_KEYS_JSON` as a JSON map of key IDs to 64-character hex keys and `DELIVERY_CREDENTIALS_ENCRYPTION_ACTIVE_KEY_ID` as the current key ID. Keep the `v1` entry available until all tenants have been re-encrypted and all backups encrypted with v1 have expired.

## Deployment sequence

1. Back up the existing Shiprocket credential environment configuration securely.
2. Provision the master key in the deployment secret manager before enabling the new settings UI.
3. Apply migration `202612060003-tenant-shiprocket-credential-vault.sql`.
4. Deploy the API and Store Admin changes.
5. For each tenant, use Store Admin → Delivery → Shiprocket account connection, enter the account email/password and optional webhook security token, test the connection, then save. Saving is protected by recent MFA.
6. Confirm the settings page reports the connection configured. Confirm API logs and responses contain no credential values.
7. After all tenants are migrated and webhook delivery is verified, remove the corresponding legacy entries from `DELIVERY_SHIPROCKET_CREDENTIALS_JSON` and `DELIVERY_SHIPROCKET_WEBHOOK_SECRETS_JSON`.

## Integration disable and webhook token rotation

Store Admin supports disabling the Shiprocket integration. Disablement retains encrypted credentials for later re-enablement but blocks provider API authentication and webhook authentication. Re-enabling is performed by saving valid account credentials again with recent MFA. The webhook token can be rotated independently; the operation decrypts and re-encrypts the current account credential bundle and records an audit event.

## Key custody and recovery

The database stores AES-256-GCM ciphertext, a random 12-byte nonce, and an authentication tag. The master key is not stored in the database. Back up the master key separately from database backups; loss of the key makes stored provider credentials unrecoverable. Restoring a database without its matching master key must be treated as an integration outage and credentials must be re-entered.

Master-key rotation is not yet automated. Do not replace the key on a running deployment while encrypted credentials exist. A future rotation procedure must decrypt and re-encrypt all tenant records transactionally with a new key and verify every record before retiring the old key.

## Security behavior

- Secret write and connection-test endpoints require `delivery.manage` and recent MFA.
- Status responses expose metadata only; secrets cannot be read back.
- Tenant RLS is enabled and forced on both credential and credential-audit tables.
- Shiprocket authentication reads the encrypted tenant credential first; legacy environment maps are a temporary migration fallback.
- Webhook authentication uses the encrypted tenant webhook token when configured and compares the supplied `x-api-key` in constant time.
- Authentication/decryption failures do not trigger shipment rebooking and must be investigated without logging secrets.

## Acceptance still required

Run API typecheck/build and the credential-vault Vitest suite, apply and roll back the migration in a disposable PostgreSQL environment, test two-tenant RLS isolation, test MFA denial/approval, verify no secrets in browser/network responses, and certify login, webhook and shipment lifecycle against Shiprocket sandbox. These checks have not been executed by this source-only change.


## Shipment cancellation and NDR/RTO operator safety

- Shipment cancellation is allowed only before Shiprocket reports Out for Pickup or later movement/delivery/RTO states. The application performs a provider detail lookup before submitting cancellation. Shiprocket cancellation is asynchronous; the local state records a cancellation request, not a final cancellation confirmation.
- NDR listing is filtered to AWBs belonging to the selected store. Store Admin exposes only re-attempt and return-to-origin. RTO requires explicit confirmation and an operator comment. Fake-attempt is intentionally not exposed until proof-audio/image handling is implemented and reviewed.
- Each carrier action requires recent MFA and an idempotency key and is retained in the tenant-scoped carrier shipment action history. Review provider tracking/webhook events before treating a cancellation or RTO request as completed.


## Superadmin carrier operations

Platform Operations and Platform Security users with the separate `platform.delivery.carriers.manage` permission can reconcile a Shiprocket shipment only when its provider shipment ID is already persisted. The action requires recent MFA and an operator reason and is recorded in the platform audit log. A shipment whose Shiprocket order-create outcome is unknown and has no provider shipment ID must remain under manual provider-account investigation; do not retry order creation automatically.



## Ambiguous order-create recovery

For each Shiprocket booking, the application persists the exact channel order reference before making the provider order-create request. If the request outcome is ambiguous and no provider shipment ID was stored, the reconciliation flow searches Shiprocket orders using the channel-order reference filter. It accepts a result only when exactly one order matches the exact channel order ID and both provider order and shipment identifiers are present. It then verifies the shipment/order identity and resumes AWB, pickup and label repair. Zero, multiple or incomplete matches remain in manual review; the system must never create another provider order merely because the first lookup returned no result.
