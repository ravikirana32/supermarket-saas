
### P288 payment failure and retry webhook closeout
- Added signed Razorpay payment.failed handling. It resolves the exact parent payment attempt by provider order ID and verifies amount, INR currency and payment ID before recording a payment-level failure event. It does not mark the Razorpay Order-level attempt terminal.
- Exact repeated failure callbacks are idempotent. A failure after capture or conflicting payment identity is recorded for operator attention without downgrading the captured attempt; later payment attempts on the same order remain eligible for capture.
- Customers retry against the same Razorpay Order and local idempotency key. A later payment.captured event for a new payment entity on that order remains eligible to settle the parent and child orders.
- Added payment.failed to the supported webhook envelope, focused policy coverage and the Razorpay setup/acceptance checklist. Tests are authored but not executed; provider sandbox acceptance remains pending.

## Consolidated Section D P288–P290 source closeout — 2026-12-03
This addendum supersedes interim source-gap statements earlier in this historical document. P288 marketplace/Razorpay, P289 dispatch and P290 carrier/driver source implementations have been consolidated and reviewed for the Section D source closeout. P289 retains its dispatch board, workload-aware ordering, route preview and manual assignment/reassignment; no new traffic-aware routing or automated shift-calendar capability is claimed.
### P288 final source hardening
- Transfer webhook, capture callback and polling identity are bound to the exact persisted seller transfer allocation: transfer ID, source payment ID, Linked Account recipient, amount in minor units, INR currency and parent order/child order/user/store notes. All three paths persist the provider cumulative reversal total monotonically.
- Transfer event ordering is guarded. Delayed processed/failed events cannot silently downgrade a prior terminal state; reversal totals must be monotonic and bounded by the original transfer amount. Contradictions create an unresolved reconciliation event that blocks parent refund execution. A definitively failed, identity-matched transfer is treated as no seller funds transferred and is skipped during refund reversal while remaining visible in parent events.
- Synchronous reversal execution verifies the provider transfer identity and current cumulative reversal balance before creating a reversal. It records the provider-verified baseline and preserves idempotent replay for already-confirmed reversals.
- Scheduled/operator reversal recovery verifies the same provider transfer identity before reconciling reversal records.
- Refund polling requires an exact provider refund identity, parent refund note, payment ID, amount and INR currency before changing refund/case/parent totals. Mismatches remain attention-required.
- Razorpay payment.failed callbacks are recorded at payment-event level without terminalizing the parent-order attempt; customers retry against the same Razorpay Order and idempotency key. A later payment.captured callback for another payment entity on that order can still settle the parent.
- Added focused transfer policy, payment failure and refund reconciliation identity tests. No additional database migration was needed for payment.failed event handling.
### P289/P290 closeout boundary
- P289 dispatch source remains operator-controlled: route preview, workload-aware stop ordering and manual driver assignment/reassignment. Traffic-aware routing and shift-calendar automation are not represented as delivered.
- P290 source includes OTP/POD completion authority, carrier create/tracking/label, unknown-outcome lookup/reconciliation, raw-body signed webhook validation, normalized carrier status mapping, offline GPS queue/replay and server-side location idempotency.
- The code and documentation changes are source implementation only. The test/build, migration/rollback, PostgreSQL RLS/concurrency, provider sandbox, SMS/carrier configuration, physical device and browser/mobile E2E gates remain unverified. See docs/runbooks/P288-P290-acceptance-matrix.md.
- Section D source closeout does not equal production acceptance. Do not claim acceptance or start P291 until every applicable acceptance gate is evidenced.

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

## P288/P290 remediation — recipient OTP and background driver location (2026-12-03)
- P290 adds server-generated recipient OTP for delivery proof: HMAC-SHA256 digest storage using DELIVERY_OTP_HASH_SECRET, five-minute expiry, five-attempt lockout, one-time consumption, and mandatory verification before the driver POD endpoint can mark a delivery delivered.
- SMS delivery uses DELIVERY_OTP_SMS_ADAPTER_JSON keyed by tenant UUID, with an HTTPS endpoint and bearer API key. Adapter contract: POST JSON {to,template,variables}, 2xx means accepted. The OTP is never returned to the app. Configure a strong random DELIVERY_OTP_HASH_SECRET through the secret manager.
- Driver mobile now uses Expo TaskManager and background location updates, scoped to active deliveries, with explicit foreground/background permission prompts and Android foreground-service notification. OS/device background execution still requires local certification.
- Remaining P288 gaps: parent cancellation still fans out into separate store-owned cancellation/refund workflows; there is no atomic parent-level PSP refund. Payment remains separate child-order sessions, not one aggregated split-settlement charge. These require PSP-specific integration and further orchestration; not marked complete.
- Deferred: typecheck/build, migration/rollback, PostgreSQL RLS, SMS sandbox, OTP expiry/replay/lockout tests, real-device background location, refund concurrency and browser/mobile E2E.


## P288 parent refund correlation addendum (2026-12-03)
- Parent cancellation requests now create an idempotent parent refund case and durable child mapping to each store-owned commerce cancellation request. The API returns the parent refund case ID and child request outcomes.
- Each store remains the authority for approval and refund execution; provider confirmation continues through the existing commerce refund callback lifecycle. A single atomic multi-store refund is not claimed.
- Migration: 202612030004-marketplace-parent-refund-correlation.sql. Rollback removes only the new correlation tables.


## P288/P290 Razorpay Route and delivery closeout implementation — 2026-12-03
- P288 source adds a Razorpay Route marketplace parent-payment path: one INR Razorpay Order for the parent checkout with seller Linked Account transfers embedded in the order, platform commission in basis points, persisted allocation snapshots, parent payment attempts, transfer reconciliation and signed webhook idempotency.
- Superadmin can map tenant/store records to pre-onboarded Razorpay Route Linked Account IDs under recent MFA and dedicated platform permissions. Linked Account KYC/onboarding itself remains a Razorpay Dashboard/provider process; this code does not create or certify seller accounts.
- Marketplace child orders are now created without separate child checkout sessions when the parent payment method is online; they are marked online/pending and are marked paid only after the signed parent payment capture webhook.
- Store-approved cancellation/return refund intents are aggregated into one parent Razorpay refund. Linked Account transfers are reversed first, bounded by remaining transferred amount. Parent refund status is confirmed only by signed Razorpay refund webhook; provider ambiguity/failure is retained for operator attention.
- P290 retains recipient OTP-secured POD, background GPS task and carrier adapter/webhook lifecycle. SMS/carrier credentials, Route activation, linked-account onboarding, sandbox testing and real-device validation remain external acceptance gates.
- Required secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, DELIVERY_OTP_HASH_SECRET, DELIVERY_OTP_SMS_ADAPTER_JSON and DELIVERY_CARRIER_ADAPTERS_JSON. Do not expose secrets to clients.
- New APIs and operational prerequisites are documented in docs/runbooks/P288-P290-razorpay-route.md.
- No global gap counts are recalculated and no gap is marked RESOLVED. Local migrations/rollback, PostgreSQL/RLS, typecheck/build, Razorpay Route sandbox, webhook/refund/reversal concurrency, SMS/carrier sandbox, Android/iOS background GPS and browser/mobile E2E remain deferred and must be executed before production certification.


## P288/P290 follow-up recovery controls
- Added a recent-MFA Superadmin Razorpay reconciliation endpoint for ambiguous order creation, missed capture callbacks and provider refund terminal-state recovery. Exact provider matching prevents replacement-order creation.
- Payment reconciliation validates order amount/currency/receipt, discovers a single captured payment, matches seller transfers by exact transfer ID, source payment, Linked Account, amount, INR currency and parent/child/store/user notes, and persists cumulative reversal totals monotonically.
- The customer-facing multi-store marketplace, customer cancellation/refund history and per-store approval/refund status, carrier unknown-create lookup, offline GPS buffering/replay and provider reversal ambiguity recovery were completed in later P288/P290 source updates below and the consolidated closeout addendum above. Local/provider/device validation and external onboarding remain deferred. Section E stays blocked pending acceptance evidence.


## P288 customer multi-store storefront
- Added the `/marketplace` storefront experience: discovery, product browsing, multi-tenant customer carts, multi-store parent checkout, delivery/pickup, COD/online payment selection, Razorpay Checkout launch and marketplace order history.
- Added customer-scoped marketplace cart endpoints. They provision tenant-scoped commerce customers/carts for an authenticated marketplace shopper without requiring a seller tenant staff membership, while retaining store publication/marketplace visibility and cart ownership checks.
- Checkout and payment idempotency keys are retained across browser-session retries. Later P288/P290 updates add carrier unknown-create lookup, GPS offline queue/replay and provider reversal ambiguity recovery. Customer order detail now exposes per-store fulfilment, cancellation/refund case history, store approval status and payment refund status. Local validation and provider/device certification remain deferred.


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
- Remaining source gaps: provider/device acceptance and local builds, migration/RLS, concurrency, browser/mobile E2E and sandbox validation remain deferred. Local builds, migration/RLS, concurrency, browser/mobile and provider/device sandbox validation remain deferred.


## P288 parent transfer-reversal recovery
- Added durable reversal ledger rows per refund case and seller transfer, with stable idempotency keys, provider reversal IDs, status and response evidence.
- Superadmin payment reconciliation recovers provider reversal outcomes by exact parent refund and transfer identifiers, validates amount, and updates aggregate reversed amounts only once after confirmation. Capture callbacks, transfer webhooks and polling also persist the provider cumulative reversal total monotonically. Existing refund execution resumes the same ledger rows and provider idempotency keys.
- Migration: `202612030007-marketplace-transfer-reversal-ledger.sql`. Remaining work is local/provider/device acceptance; Section E remains blocked.


## P288 reversal ledger safety and concurrency
- Each reversal row stores `transfer_reversed_before_minor`, the provider-verified transfer balance before that reversal was requested. A reversal is not marked confirmed until the provider reversal is terminal and `GET /v1/transfers/:id` reports cumulative `amount_reversed` at least equal to the stored baseline plus this reversal amount.
- Transfer aggregate reversal totals are set from the provider's cumulative amount, not incremented from a webhook and then incremented a second time by reconciliation. This avoids double-counting when the signed transfer webhook arrives before the reconciliation call.
- Parent refund amount reservation is serialized with a parent-order advisory lock and rechecked inside the reservation transaction. Concurrent partial refunds cannot independently pass against the same remaining parent balance.


## P288 reversal ledger hardening (2026-12-03)
- Added a pre-reversal provider balance snapshot and require the provider's cumulative transfer `amount_reversed` to reach the expected baseline + reversal amount before marking a reversal confirmed.
- Transfer aggregates now reconcile from the provider cumulative amount, avoiding double increments when webhook and polling recovery race.
- Parent refund reservation now serializes by parent order and rechecks the total under lock, preventing concurrent partial refunds from exceeding the parent payment balance.


## P288 customer order and seller-transfer guard
- Added parent order details with seller child orders, delivery/tracking status, recent events and idempotent all-store cancellation/refund requests. Seller cancellation/refund approval and Superadmin parent refund execution remain mandatory.
- Webhook and operator reconciliation now require exact seller linked-account + amount + currency matching. Failed/unknown/mismatched transfers create unresolved attention events; parent refunds remain blocked until reconciliation resolves the event and all expected transfers are settled.


## P288 scheduled reconciliation worker
- Added a bounded polling worker for ambiguous parent-order creation, missed capture callbacks, transfer settlement/mismatch, reversal ledger and refund recovery. It uses `reconciliation_checked_at` checkpoints to avoid hot loops and persisted provider idempotency keys to prevent duplicate operations.
- Start with `pnpm --dir backend/api run marketplace:razorpay-reconciliation-worker`; `--once` is available for a single batch. A process supervisor must keep it running in production.
- Added migration `202612030008-marketplace-reconciliation-checkpoint.sql` and rollback.


## P290 carrier webhook normalization
- Added tenant/carrier-specific dotted webhook field mapping and provider status normalization through `DELIVERY_CARRIER_ADAPTERS_JSON`. HMAC validation still precedes normalization; canonical delivery transition and event idempotency rules remain enforced.
- Remaining work is populating/validating each carrier's official field map, status map, lookup and idempotency capabilities in the provider sandbox.


## Superadmin Route operations UI
- Added the Superadmin `marketplace-route` tab for loading and editing tenant/store Razorpay Linked Account mappings and commission basis points.
- The panel exposes the recent-MFA parent-order reconciliation endpoint and approved parent refund execution endpoint. It requires platform marketplace route read/manage permissions.
- Razorpay seller account onboarding/KYC remains an external Dashboard process; the UI only maps the provider-issued Linked Account ID and does not simulate onboarding.


## Carrier ambiguous-create safety note
- Any timeout, network exception, malformed success response or ambiguous provider response after the carrier create request starts is persisted as `outcome_unknown`, not `failed`. The next attempt must perform provider reference lookup or use the same provider-confirmed idempotency key. It must not issue a new uncorrelated shipment booking.


## P288/P290 cumulative transfer-reversal acceptance correction (2026-12-03)
- Code audit found that the operator/scheduled reconciliation path compared Razorpay's cumulative `amount_reversed` with only the current reversal-row amount. That incorrectly rejects valid later partial reversals after an earlier reversal has already been confirmed.
- Both synchronous refund execution and provider reconciliation now share one pure accounting rule: the provider cumulative reversed amount cannot exceed the original transfer amount, and the current reversal is confirmed only when the provider total reaches `transfer_reversed_before_minor + reversal amount`.
- Added focused unit coverage for first and subsequent partial reversals, pending provider totals, transfer-limit overflow and invalid minor-unit values.
- This is a source-level correction. The unit test, TypeScript build, PostgreSQL migrations/RLS, Razorpay sandbox, refund concurrency and end-to-end acceptance have not been executed here and remain deferred.


## Section D source closeout and acceptance boundary (2026-12-03)
The current source status at the top of the phase tracker and master gap register supersedes the interim snapshots in this document. Later commits deliver the Razorpay Route parent payment/refund path, customer multi-store storefront and parent-order experience, provider reversal recovery, carrier unknown-outcome lookup/reconciliation, offline GPS queue/replay and carrier webhook normalization.

The remaining blockers are acceptance evidence, not a reason to start P291: apply and roll back migrations 003–008; execute API/mobile builds and typechecks; run focused unit and integration tests; verify PostgreSQL RLS/tenant isolation/concurrency; activate Razorpay Route and onboard linked accounts; configure and verify all Razorpay payment/refund/transfer webhook events; run Razorpay, SMS and carrier sandboxes; certify Android/iOS background GPS; and complete browser/mobile end-to-end flows. Track each item in `docs/runbooks/P288-P290-acceptance-matrix.md`.


## P288/P290 Razorpay webhook cumulative-total hardening (2026-12-03)
- Source audit found that `transfer.reversed` webhook handling trusted `amount_reversed` without checking it against the transfer amount or the previously stored cumulative total. A malformed or out-of-order event could therefore corrupt the aggregate used by refund safety checks.
- Added a shared snapshot assessment. The webhook now rejects missing/malformed/above-transfer totals into `attention_required` without changing the aggregate, ignores stale lower totals without rolling the aggregate backwards, and updates accepted totals monotonically with `GREATEST`.
- Added regression cases for monotonic acceptance, stale events, over-transfer totals and malformed minor units. Tests are authored only; execution, Razorpay sandbox, PostgreSQL and end-to-end acceptance remain pending.


## P288 Razorpay webhook envelope contract hardening (2026-12-03)
- Reject malformed/missing event IDs and unsupported event types before writing the webhook deduplication ledger. This prevents missing IDs from colliding on a shared empty ledger key.
- Bind payload entity selection to the event family (payment, refund or transfer), return a controlled 400 for malformed JSON and reject missing/non-object entities.
- Added focused pure contract tests. Execution and provider sandbox acceptance remain pending.


## P290 delivery completion proof enforcement (2026-12-03)
- Source audit found carrier webhooks and the generic delivery transition service could mark a delivery delivered without passing through recipient OTP/POD.
- Generic status transitions now reject the terminal delivered state. Carrier delivered events are persisted as awaiting_recipient_proof without changing delivery status or delivered timestamp. The existing OTP-verified POD endpoint remains the only completion path.
- Added focused policy tests; execution, carrier sandbox and real-device acceptance remain pending.


## P290 carrier webhook envelope validation (2026-12-03)
- Added bounded event ID, tracking code and status validation before carrier webhook deduplication/persistence. This prevents empty event IDs from collapsing into the same tenant/carrier ledger key.
- Raw-body signature verification remains the route-level prerequisite; normalized payload validation now runs before database writes.
- Focused contract tests are authored but not executed; carrier sandbox acceptance remains pending.


## P288 payment capture attempt correlation hardening (2026-12-03)
- Signed payment-captured events now correlate to the exact persisted Razorpay order ID while holding a parent-order row lock. The webhook no longer selects an arbitrary payment attempt when a parent has retries.
- Repeated capture for the same payment is idempotent. Late capture after a failed attempt, payment-ID conflict or a competing captured attempt is retained as an operator-attention event and cannot mark child orders paid.
- Added focused pure-policy tests; they are authored but not executed. Provider sandbox and concurrent webhook acceptance remain pending.


## P290 OTP challenge supersession safety (2026-12-03)
- Prevented a delayed SMS provider response from reactivating an OTP challenge that a later resend had already superseded. Prior sent/sending/locked challenges are expired before a new challenge is created; only a challenge still in sending can transition to sent.
- Provider failure updates are conditional and cannot overwrite an expired challenge. Focused policy tests are authored but not executed; delayed SMS and concurrent resend acceptance remain pending.
