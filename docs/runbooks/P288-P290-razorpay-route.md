# P288/P290 Razorpay Route and delivery acceptance

## Razorpay Route prerequisites
- Activate Razorpay Route for the platform merchant account and complete Razorpay's marketplace/business-model review.
- Onboard each participating store as a Route Linked Account in Razorpay Dashboard. Linked Account IDs must be supplied by a platform operator; this application does not fabricate KYC or bank onboarding.
- Configure API secrets in the backend secret manager: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET. Never expose KEY_SECRET or webhook secret to browser/mobile clients.
- Register the webhook URL \`/api/marketplace/razorpay/webhook\` for \`payment.captured\`, \`refund.processed\`, and \`refund.failed\`. Forward the exact raw request body and Razorpay event headers.
- Grant platform permissions \`platform.marketplace.route.read\` and \`platform.marketplace.route.manage\` to the intended Superadmin role.
- Configure each tenant/store linked account through the Superadmin API. Commission is basis points (0-10000); transferred seller net is gross minus platform commission.
- Route supports INR transfers. Marketplace parent settlement currency and all converted child settlement snapshots must be INR. FX source governance remains the existing operator-configured FX rate map.

## APIs
- \`PUT /api/platform/marketplace/route-accounts\` (recent MFA + platform permission)
- \`GET /api/platform/marketplace/route-accounts?tenantId=<uuid>\`
- \`POST /api/marketplace/orders/:parentOrderId/razorpay/order\`
- \`POST /api/marketplace/razorpay/webhook\`
- \`POST /api/platform/marketplace/orders/:parentOrderId/refund-cases/:refundCaseId/execute\` (recent MFA + platform permission)

## Refund operations
Store cancellation/return approvals remain authoritative. The platform execution endpoint only proceeds when every child in the parent refund case has an approved store request and a corresponding manual-review refund intent. It reverses each linked-account transfer (capped at the transfer balance) before issuing one parent-payment refund. Any ambiguous or failed provider outcome is retained as attention_required; do not retry with a new idempotency key. Refund completion is confirmed only by the signed Razorpay refund webhook.

## P290 external dependencies
Configure \`DELIVERY_OTP_HASH_SECRET\`, tenant SMS adapter JSON, carrier adapter credentials and signed carrier webhook secrets. Run migrations/rollback, API typecheck/build, OTP expiry/replay/lockout tests, SMS sandbox, Android/iOS background-location tests, carrier sandbox and full marketplace payment/refund E2E before production enablement.


## Missed/ambiguous Razorpay callback recovery
- Superadmin endpoint: `POST /api/platform/marketplace/orders/:parentOrderId/razorpay/reconcile` with `{userId}`. Requires recent MFA and `platform.marketplace.route.manage`.
- For ambiguous order creation, it searches by the persisted receipt and requires exact attempt ID, parent order ID and customer ID notes. Zero matches remain retryable; multiple matches are rejected. It never creates a replacement order.
- Existing orders are checked for exact amount, INR currency and receipt. Only one exact captured payment can settle the parent and child orders. Seller transfers are reconciled by linked account, amount and currency; mismatches create an operator-attention event.
- Persisted parent refunds are checked against provider refund records and terminal processed/failed states are applied idempotently. Uncorrelated provider outcomes remain manual-review cases; do not create a new payment/refund with a new idempotency key.


## Customer multi-store storefront
- Open `/marketplace` in the storefront application. Customers can discover public marketplace stores, browse each store's catalogue and add items into one cross-store cart.
- The marketplace cart APIs are authenticated: `POST /api/marketplace/carts`, `POST /api/marketplace/carts/:cartId/lines`, and `POST /api/marketplace/carts/:cartId/lines/:lineId/remove`. The cart belongs to the authenticated customer and each cart is tenant/store scoped.
- Parent checkout: `POST /api/marketplace/orders` accepts 2-10 carts. For online payment, the storefront calls the Razorpay parent-order endpoint and opens Razorpay Checkout. Signed payment.captured and payment.failed webhooks are the source of truth for payment outcome events. A payment.failed event does not terminalize the Razorpay Order; a later payment.captured event for another payment entity on that order can settle it, while a failure delivered after capture cannot downgrade it.


## P290 carrier and driver recovery controls
- Carrier adapter configuration may declare `supportsIdempotencyKey` and `shipmentLookupPath` (a same-origin relative path containing `{reference}`). The carrier shipment reference is the durable carrier idempotency key. For a `creating`/`outcome_unknown` shipment, the adapter first looks up that reference; it retries the POST only when the provider explicitly supports idempotency. Otherwise it stops for operator review.
- Store Admin recovery endpoint: `POST /api/stores/:storeId/carrier-shipments/:shipmentId/reconcile`. A provider lookup must return the exact reference or the expected delivery ID metadata before provider shipment/tracking IDs are persisted.
- Driver background GPS now stores offline location points in SecureStore and replays them when a later location event or foreground refresh has network access. Each point carries a stable client event key; the API enforces a tenant/delivery unique key so network retries do not create duplicate evidence rows. Points older than 24 hours are discarded to match the server timestamp policy; the local queue is capped at 500 points.
- Migration: `202612030006-delivery-gps-idempotency.sql`; rollback: `database/migrations/rollback/202612030006-delivery-gps-idempotency.rollback.sql`.
- These recovery controls are source implementations. Carrier-specific lookup endpoint contracts, idempotency behavior, offline-device behavior and background execution still require sandbox and real-device validation.


## P290 follow-up recovery controls
- Added carrier shipment unknown-outcome recovery. Configure optional `shipmentLookupPath` containing `{reference}` and `supportsIdempotencyKey`; the API checks provider records before a retry and will not blindly rebook when the provider offers neither lookup nor idempotency support.
- Added Store Admin endpoint `POST /api/stores/:storeId/carrier-shipments/:shipmentId/reconcile` with exact provider-reference/delivery correlation before persisting recovered shipment identifiers.
- Driver background GPS now queues offline points in SecureStore, replays on later background events/foreground refresh, and uses a durable per-delivery client event key for server-side duplicate suppression. The queue expires points older than 24 hours and caps storage at 500 points.
- Added `202612030006-delivery-gps-idempotency.sql` and rollback to enforce unique client event keys in immutable GPS evidence.


## P290 carrier and offline GPS remediation (2026-12-03)
- Added provider-reference lookup for carrier shipments in `creating`/`outcome_unknown` state. Retry is permitted only when the carrier adapter explicitly confirms idempotency support; otherwise the operation remains manual-review rather than risking a duplicate booking.
- Added authenticated Store Admin reconciliation endpoint and exact reference/delivery identity checks.
- Added SecureStore-backed offline GPS queue, foreground/background replay, 24-hour expiry, 500-point cap and server-enforced idempotency for immutable GPS location events.
- Remaining source gaps: Razorpay transfer-reversal ambiguity recovery/retry; richer customer parent-order/refund experience; full carrier provider-specific event mapping and acceptance. Local builds, migration/RLS, concurrency, browser/mobile and provider/device sandbox validation remain deferred.


## P288 transfer reversal recovery ledger
- Every parent refund/transfer reversal is now persisted in `marketplace.parent_payment_transfer_reversals`, keyed by refund case + seller transfer, with one stable provider idempotency key and a provider reversal reference/status.
- If a transfer reversal request times out, the refund stays `attention_required`; the Superadmin Razorpay reconciliation endpoint looks up provider reversals by the exact parent refund ID and transfer-row ID, validates the amount, and records the terminal provider outcome. Retrying the same refund reuses the same ledger row and idempotency key rather than creating another reversal.
- Only a confirmed provider reversal increments the aggregate seller transfer `reversed_minor`, and the increment is applied once on the ledger status transition. Parent refund execution resumes only after all required reversals are confirmed; the parent PSP refund is then sent with its stable idempotency key.
- Migration: `202612030007-marketplace-transfer-reversal-ledger.sql`; rollback: `database/migrations/rollback/202612030007-marketplace-transfer-reversal-ledger.rollback.sql`.


## P288 reversal ledger safety and concurrency
- Each reversal row stores `transfer_reversed_before_minor`, the provider-verified transfer balance before that reversal was requested. A reversal is not marked confirmed until the provider reversal is terminal and `GET /v1/transfers/:id` reports cumulative `amount_reversed` at least equal to the stored baseline plus this reversal amount.
- Transfer aggregate reversal totals are set from the provider's cumulative amount, not incremented from a webhook and then incremented a second time by reconciliation. This avoids double-counting when the signed transfer webhook arrives before the reconciliation call.
- Parent refund amount reservation is serialized with a parent-order advisory lock and rechecked inside the reservation transaction. Concurrent partial refunds cannot independently pass against the same remaining parent balance.


## P288 reversal ledger hardening (2026-12-03)
- Added a pre-reversal provider balance snapshot and require the provider's cumulative transfer `amount_reversed` to reach the expected baseline + reversal amount before marking a reversal confirmed.
- Transfer aggregates now reconcile from the provider cumulative amount, avoiding double increments when webhook and polling recovery race.
- Parent refund reservation now serializes by parent order and rechecks the total under lock, preventing concurrent partial refunds from exceeding the parent payment balance.


## Customer order detail and cancellation/refund experience
- Marketplace customers can open a parent order detail view, inspect each seller child order, delivery status/tracking and recent parent events, then submit one idempotent cancellation/refund request across all participating stores.
- The customer request fans out to each seller's normal cancellation/refund workflow. It does not directly refund a payment; seller review/approval and Superadmin parent refund execution remain required. Partial failures are resumable using the same browser-session idempotency key.


## Transfer settlement and mismatch guard
- Payment capture does not make seller transfers immediately refundable. Parent refund execution requires every expected seller transfer to be present and in a settled (`processed`, `partially_reversed` or `reversed`) state.
- Exact-recipient/amount/currency or parent-child identity mismatches and ambiguous/unknown transfer states create unresolved marketplace transfer-reconciliation events and block refunds. A provider-confirmed failed transfer is recorded separately, is not treated as paid to the seller, and is skipped during reversal; a contradictory failure after processed/reversed remains blocked.
- Reconciliation resolves old mismatch events only after a complete exact provider match; repeated webhook delivery is idempotent.


## Scheduled Razorpay reconciliation worker
- Start the worker with `pnpm --dir backend/api run marketplace:razorpay-reconciliation-worker`. It polls due parent payment attempts, unresolved seller-transfer events, unsettled transfers, pending/unknown transfer reversals and parent refunds.
- `MARKETPLACE_RAZORPAY_RECONCILIATION_POLL_MS` defaults to 30000 (5s-300s); `MARKETPLACE_RAZORPAY_RECONCILIATION_BATCH_SIZE` defaults to 25 (1-100); `MARKETPLACE_RAZORPAY_RECONCILIATION_MIN_AGE_SECONDS` defaults to 120 (30-3600). Use `--once` for one batch. Run it under a process supervisor with the same database and Razorpay credentials as the API.
- A reconciliation checkpoint prevents hot-looping the same pending provider record. The worker never creates a replacement payment order; refund retries use persisted idempotency keys. Failed/uncorrelated provider outcomes remain operator-review items.
- Migration: `202612030008-marketplace-reconciliation-checkpoint.sql`; rollback: `database/migrations/rollback/202612030008-marketplace-reconciliation-checkpoint.rollback.sql`.


## Carrier-specific webhook mapping
- `DELIVERY_CARRIER_ADAPTERS_JSON` now supports optional `webhookFieldMap` dotted paths (`eventId`, `trackingCode`, `status`, optional `note`) and `statusMap` entries that normalize provider statuses to `accepted`, `picked_up`, `in_transit`, `delivered`, `failed` or `returned`.
- Example adapter entry: `{"baseUrl":"https://carrier.example/api","apiKey":"<secret>","supportsShipmentCreate":true,"supportsTracking":true,"supportsLabels":true,"supportsIdempotencyKey":true,"shipmentLookupPath":"shipments/by-reference/{reference}","webhookFieldMap":{"eventId":"event.id","trackingCode":"data.tracking_number","status":"data.current_status","note":"data.message"},"statusMap":{"collected":"picked_up","out_for_delivery":"in_transit","delivered":"delivered","rto":"returned"}}`.
- Webhook HMAC is still verified against the raw body using `DELIVERY_CARRIER_WEBHOOK_SECRETS_JSON` before field normalization. Unmapped statuses are safely ignored by the canonical delivery state machine; invalid mappings are rejected at configuration load.
- Carrier-specific field names/status values must be filled from the selected carrier's official API contract and validated in its sandbox before enabling production webhooks.


## Superadmin Route operations UI
- Added the Superadmin `marketplace-route` tab for loading and editing tenant/store Razorpay Linked Account mappings and commission basis points.
- The panel exposes the recent-MFA parent-order reconciliation endpoint and approved parent refund execution endpoint. It requires platform marketplace route read/manage permissions.
- Razorpay seller account onboarding/KYC remains an external Dashboard process; the UI only maps the provider-issued Linked Account ID and does not simulate onboarding.


## Carrier ambiguous-create safety note
- Any timeout, network exception, malformed success response or ambiguous provider response after the carrier create request starts is persisted as `outcome_unknown`, not `failed`. The next attempt must perform provider reference lookup or use the same provider-confirmed idempotency key. It must not issue a new uncorrelated shipment booking.


## Required Razorpay webhook subscriptions
Register all event types consumed by the application:
- `payment.captured`, `payment.failed`
- `refund.processed`
- `refund.failed`
- `transfer.processed`
- `transfer.failed`
- `transfer.reversed`

The endpoint must receive the exact raw request body and Razorpay signature header. Verify each event in sandbox, including duplicate delivery and out-of-order transfer/refund events. Do not mark a transfer or refund settled from a browser callback; signed provider events and provider reconciliation remain authoritative.

See `docs/runbooks/P288-P290-acceptance-matrix.md` for the complete release-blocking acceptance checklist.
