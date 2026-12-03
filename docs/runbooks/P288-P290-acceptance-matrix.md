# P288–P290 acceptance matrix

Status: **ACTIVE — NOT ACCEPTANCE VERIFIED**  
Scope: P288 marketplace/Razorpay, P289 dispatch, P290 carrier/driver.  
Rule: Do not start P291 or Section E until every applicable gate below has recorded evidence and an owner/date.

## 1. Source-level delivery

| Area | Source capability | Current evidence/status |
|---|---|---|
| P288 checkout | Razorpay Route parent order, INR settlement, seller Linked Account transfers, commission snapshots and idempotent payment attempt | Source present; provider acceptance pending |
| P288 refunds | Store-approved refund aggregation, seller transfer reversals, parent Razorpay refund, durable reversal ledger and reconciliation | Source present; sandbox/concurrency acceptance pending |
| P288 customer UX | Marketplace store discovery, multi-store carts, checkout, order detail and idempotent cancellation/refund requests | Source present; browser/mobile acceptance pending |
| P289 dispatch | Route preview, workload-aware driver ordering, dispatch board, manual assignment/reassignment | Source present; browser/API acceptance pending |
| P290 OTP/POD | HMAC-digested OTP, five-minute expiry, five-attempt lockout, one-time verification before delivery completion | Source present; SMS and negative-path acceptance pending |
| P290 carrier | Shipment create/tracking/label, stable reference, unknown-outcome lookup/reconcile, signed normalized webhooks | Source present; each configured carrier sandbox pending |
| P290 GPS | Background location, SecureStore offline queue, replay, 24-hour expiry, 500-point cap and server idempotency | Source present; real-device acceptance pending |
| Razorpay reversal fix | Cumulative provider reversal amount checked against original transfer total and pre-reversal baseline; webhook snapshots cannot move the stored total backwards or above the transfer | Source corrections committed; regression tests authored, not executed |

## 2. Required database acceptance

Apply migrations in order using the repository migration runner:
1. `202612030003-delivery-proof-recipient-otp.sql`
2. `202612030004-marketplace-parent-refund-correlation.sql`
3. `202612030005-marketplace-razorpay-route.sql`
4. `202612030006-delivery-gps-idempotency.sql`
5. `202612030007-marketplace-transfer-reversal-ledger.sql`
6. `202612030008-marketplace-reconciliation-checkpoint.sql`

Command: `pnpm --dir backend/api db:migrate`

Verify clean apply, idempotent rerun, rollback in reverse order in a disposable database, forced RLS, tenant/user isolation, FK integrity, unique idempotency constraints and concurrent partial-refund reservation. Never run rollback against production data.

## 3. API build and regression acceptance

Run:
- `pnpm --dir backend/api typecheck`
- `pnpm --dir backend/api build`
- `pnpm --dir backend/api exec vitest run src/marketplace/transfer-reversal-accounting.test.ts`
- `pnpm --dir backend/api exec vitest run src/marketplace/refund-webhook-policy.test.ts src/marketplace/payment-capture-webhook-policy.test.ts src/marketplace/transfer-webhook-policy.test.ts src/marketplace/razorpay-webhook-contract.test.ts`
- `pnpm --dir backend/api test`

Also build Store Admin, Storefront, Superadmin and Driver Mobile using their documented workspace scripts. Record command, environment, exit code and sanitized log artifact. GitHub Actions are manually disabled; an empty commit-status list is not a passing CI result.

## 3.5 Customer marketplace order and refund history
- As the authenticated customer, open a multi-store parent order and verify per-store child order status, delivery/tracking details, cancellation/refund case status and reason, each store's cancellation approval status, and parent payment-refund amount/status.
- Verify the order detail and refund history are scoped to the owning customer under forced user RLS; a different customer cannot retrieve the parent order, refund cases, child requests or payment refund records.
- Submit a cancellation/refund request, refresh the order detail, and verify the persisted case/request status is shown without exposing provider credentials or raw webhook payloads.

## 4. Razorpay Route acceptance

Required server-side secrets: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

Prerequisites: activate Route for the platform merchant; complete seller KYC/onboarding and map real Linked Account IDs; assign `platform.marketplace.route.read` and `platform.marketplace.route.manage` to authorized roles.

Register `/api/marketplace/razorpay/webhook` for:
- `payment.captured`, `payment.failed`
- `refund.processed`
- `refund.failed`
- `transfer.processed`
- `transfer.failed`
- `transfer.reversed`

Verify exact parent amount/currency/receipt and seller transfer allocation; duplicate webhook delivery and event-ID/payload collision; missed capture and ambiguous order recovery without replacement order creation; missing/extra/failed/delayed/mismatched transfers; full and multiple partial refunds; transfer reversal timeout, delayed confirmation, duplicate/out-of-order webhook and prior partial reversal baseline; concurrent refund attempts. Refund must be blocked while any expected transfer is unknown, unsettled or identity-mismatched. A definitively failed transfer with exact provider identity is treated as no seller funds transferred and is skipped for reversal; a contradictory failed event after a processed/reversed state remains blocked for operator review. Parent refund is confirmed only from signed provider terminal event/reconciliation.

## 5. Reconciliation worker

Command: `pnpm --dir backend/api run marketplace:razorpay-reconciliation-worker`

Verify one-shot mode, polling bounds, checkpoint behavior, process restart, multiple-worker contention, stale records, provider timeout and no duplicate payment/reversal/refund creation. Production operation requires a supervised worker using the same database and Razorpay secrets as the API.

## 6. OTP/SMS acceptance

Required: `DELIVERY_OTP_HASH_SECRET`, `DELIVERY_OTP_SMS_ADAPTER_JSON`.

Verify provider delivery, 60-second resend cooldown, maximum five issues per delivery per rolling hour, wrong/expired OTP, five-attempt lockout, replay, duplicate request, unauthorized delivery, OTP not returned in API/mobile responses and delivery completion blocked until successful verification. Run `pnpm --dir backend/api exec vitest run src/delivery/otp-issue-policy.test.ts`.

## 7. Carrier acceptance

Required: `DELIVERY_CARRIER_ADAPTERS_JSON`, `DELIVERY_CARRIER_WEBHOOK_SECRETS_JSON`.

For each actual carrier, populate official API base URL, authentication, shipment create, tracking, label support, idempotency capability, reference lookup path, webhook field map and provider status map. Verify webhook HMAC before normalization, duplicate event handling, unknown status behavior, unknown-create recovery, label origin/content-type/size limits and no duplicate shipment booking. Example field names are not a production carrier contract.

## 8. Driver mobile acceptance

On supported physical Android and iOS devices verify foreground/background permission grant, denial and revocation; Android foreground-service notification; OS background task execution; app termination/restart; offline/online replay; 24-hour expiry; 500-point cap; duplicate suppression; tenant/delivery isolation; timestamp accuracy; tracking only active assigned deliveries; OTP/POD and photo/signature evidence lifecycle.

## 9. End-to-end and security acceptance

Verify customer sign-in and basket across 2–10 eligible stores; server-side price/tax/stock checks; delivery/pickup and Razorpay payment; child orders settle only after signed parent capture; parent/child status, delivery tracking and cancellation/refund lifecycle; store approvals and Superadmin MFA/permissions; cross-tenant denial for APIs/carts/orders/GPS/carrier/refunds; browser/mobile retries, refresh, offline and partial-failure idempotency.

## 10. Evidence and exit criteria

For every gate attach command/provider/device, environment, date, result, sanitized logs/screenshots and responsible operator. Never attach API secrets, OTP values, personal customer data or bank/KYC documents to repository evidence.

Section D exit requires source defects fixed and all applicable local/database/provider/device/E2E acceptance rows verified, with roadmap, phase tracker and master gap register reconciled. Until then, Section D remains active and Section E remains blocked.


## 4.1 Transfer reversal webhook ordering
- `transfer.reversed` must include a valid cumulative `amount_reversed` value. Missing, malformed or above-transfer totals are retained for operator attention without overwriting the stored aggregate.
- A webhook carrying a lower cumulative total than the already accepted aggregate is treated as stale/out-of-order; the stored total is not reduced. A failed event moves a non-terminal transfer to failed; a contradictory failed event after a processed/reversed state is retained as an unresolved operator-attention event without downgrading that state.
- The focused snapshot regression cases are in `src/marketplace/transfer-reversal-accounting.test.ts`. They are authored but not executed; sandbox delivery ordering and database behavior remain acceptance gates.


## 4.2 Razorpay webhook envelope validation
- Reject missing, whitespace-padded, malformed or oversized event IDs before persistence so unrelated events cannot share an empty deduplication key.
- Accept only the seven subscribed event types and select the matching payload entity for that event family.
- Invalid JSON, unsupported event types and missing/wrong-family entities must return a client error without creating a webhook ledger row.
- Focused contract tests are in `src/marketplace/razorpay-webhook-contract.test.ts`. They are authored but not executed.


## 8.1 Delivery completion authority
- Generic delivery status transitions must reject delivered; only the OTP-verified proof-of-delivery workflow may complete a delivery.
- A carrier webhook reporting delivered is recorded as awaiting_recipient_proof and must not change the delivery state or set delivered_at.
- Verify carrier delivered-before-driver-proof, duplicate delivered events, proof submission after carrier delivered status, and that no store/operator transition bypasses recipient OTP.
- Focused policy tests are in src/delivery/delivery-completion-policy.test.ts; authored but not executed.


## 7.1 Carrier webhook envelope validation
- Reject missing, malformed, whitespace-padded or oversized carrier event IDs before using them as tenant/carrier deduplication keys.
- Reject empty, padded or oversized tracking codes/status strings before event persistence.
- The API captures the original request bytes in Express JSON-parser `verify`; the carrier webhook route now fails closed with `RAW_WEBHOOK_BODY_REQUIRED` if those bytes are unavailable. It never reconstructs a signature payload from parsed JSON. Verify the provider HMAC over those exact raw bytes before normalization, then validate the normalized envelope before database writes. Carrier codes are bounded and reject prototype-property names; configured secrets must be non-empty strings.
- Focused tests are in src/delivery/carrier-webhook-contract.test.ts; authored but not executed.


## 4.3 Refund webhook identity and terminal-state integrity
- For every `refund.processed` / `refund.failed` callback, match the provider refund amount in minor units, payment ID and INR currency to the persisted refund record before changing any refund/order ledger.
- Exact repeated terminal events are idempotent. A contradictory terminal event (processed after failed or failed after confirmed) must not rewrite the refund's terminal status or parent refunded totals; flag the refund case for operator attention.
- Mismatched amount/payment/currency must leave the refund out of the confirmed aggregate and flag the case for operator attention.
- Focused policy tests are in `src/marketplace/refund-webhook-policy.test.ts`; authored but not executed. Include provider-sandbox replay/out-of-order/identity mismatch tests in acceptance.


## 4.4 Payment capture attempt correlation
- A signed `payment.captured` or `payment.failed` callback must resolve the exact persisted marketplace attempt by Razorpay order ID; it must not select an arbitrary attempt for the parent order.
- A capture after a failed attempt, a conflicting payment ID, or a capture when another attempt is already captured must be held for operator attention and must not mark child orders paid.
- Duplicate capture callbacks for the same already-captured payment are idempotent. Verify late webhook delivery across retried checkout attempts and concurrent capture callbacks.
- Focused policy tests are in `src/marketplace/payment-capture-webhook-policy.test.ts`; authored but not executed.


## 6.1 OTP challenge supersession race
- When a new OTP issue is permitted, expire prior `sent`, `sending` and `locked` challenges before creating the new challenge.
- An SMS request that completes after its challenge was superseded must not reactivate that challenge. Only a row still in `sending` may transition to `sent`; a superseded response must be rejected and must not overwrite `expired` with `failed`.
- Exercise delayed/out-of-order SMS provider responses and concurrent resend attempts. Focused state-policy coverage is included in `src/delivery/otp-issue-policy.test.ts`; authored but not executed.


## 7.2 Carrier webhook concurrent replay
- Deliver the same tenant/carrier/event ID concurrently from multiple provider workers. The first request must persist one outcome; all subsequent identical deliveries must return that stored outcome without applying a second transition or producing a uniqueness error.
- Reuse the same event ID with a different normalized payload and verify a conflict response with no second state mutation.
- The route serializes event processing with a transaction-scoped advisory lock. Database concurrency/provider retry acceptance remains pending.


## 4.5 Payment failure event and same-order retry
- Subscribe to `payment.failed`. A signed failure callback must match the exact persisted Razorpay order ID, amount, INR currency and payment ID before a payment-level failure event is recorded; it must not terminalize the Razorpay Order-level attempt.
- Exact repeated failure callbacks are idempotent. A payment.failed callback records the failed payment entity but does not terminalize the Razorpay Order-level attempt. A later payment.captured callback for another payment entity on the same order must still be accepted. A failure callback after capture must not downgrade the captured attempt.
- Verify a later capture from a different payment entity on the same still-open Razorpay Order is accepted and settles once. Verify a failure callback delivered after capture is retained for attention without downgrading the captured attempt. Focused policy coverage is in `src/marketplace/payment-capture-webhook-policy.test.ts`; authored but not executed.

## 4.6 Transfer webhook identity and terminal-state integrity
- For every transfer callback, match the Razorpay transfer ID, source payment ID, seller Linked Account, exact minor-unit amount, INR currency, parent order, child order, customer user and store notes to the persisted allocation before updating transfer state.
- A delayed `transfer.processed` must not resurrect a failed/attention-required transfer or downgrade a partial/full reversal. A delayed `transfer.failed` must not overwrite a previously processed/reversed transfer; retain an unresolved reconciliation event for operator review.
- `transfer.reversed` must contain a valid cumulative reversal total. Accept only monotonic totals within the original transfer amount.
- The same exact allocation policy is used by capture reconciliation, reversal recovery and transfer webhooks. Focused tests are in `src/marketplace/transfer-webhook-policy.test.ts`; authored but not executed.
- Capture webhook and polling reconciliation must persist Razorpay's cumulative `amount_reversed` into the transfer ledger monotonically; they must not reset a partial/full reversal to zero. A definitively failed transfer is recorded as a seller-transfer failure event, counts as reconciled with no seller funds to reverse, and must not block a valid parent customer refund when the exact provider identity is confirmed. A failed event contradicting a prior processed/reversed state remains unresolved and blocks refund execution.

## 4.7 Refund reconciliation identity
- Provider polling must match exactly one refund by local parent refund ID and provider refund ID, amount, payment ID and INR currency before changing local refund/case/parent totals.
- Missing, duplicate or mismatched provider records remain `attention_required`; polling must not confirm a refund solely because a matching note or provider ID exists.
- Focused policy tests are in `src/marketplace/refund-webhook-policy.test.ts`; authored but not executed.

## 4.8 Same-order payment retry behavior
- After a payment.failed event, the parent payment attempt remains active because Razorpay Order status remains created/attempted until capture. The customer retries against the same provider order and same idempotency key.
- The local parent order continues to own one provider order; repeated retries must reuse that exact provider order and idempotency key.
- A payment.failed callback must not mark the local parent-order attempt terminal. A later capture for the same Razorpay Order must still be accepted; a failure callback after capture must not downgrade it.
- No additional migration is required for payment.failed event recording; validate repeated payment.failed callbacks, retries on the same Razorpay Order, subsequent capture, and out-of-order failure after capture.

