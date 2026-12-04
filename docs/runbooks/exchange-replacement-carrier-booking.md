# Exchange replacement carrier booking and tracking runbook

## Carrier booking (P551)
- Store booking endpoint: POST /commerce/stores/:storeId/exchange-quotes/:quoteId/create-replacement-carrier-shipment.
- Requires commerce.order.manage and recent MFA.
- Configure DELIVERY_CARRIER_ADAPTERS_JSON for the tenant/carrier with HTTPS baseUrl, apiKey, supportsShipmentCreate=true, provider idempotency support and shipmentLookupPath for ambiguous outcomes.
- Provider shipment ID, tracking code and optional trusted same-origin label URL are persisted; exchange fulfilment moves to shipped.
- Carrier webhook transitions do not complete delivery without recipient OTP/signature proof.

## Tracking poller (P552)
- Command: npm run commerce:exchange-carrier-tracking-worker.
- Defaults: poll 60000 ms, batch 25; bounded by environment settings.
- Successful tracking polls schedule a five-minute follow-up. Failures use five-minute base exponential backoff capped at six hours. Twelve consecutive failures disable polling for operator review.
- Events flow through the existing immutable carrier webhook transition path.

## Booking recovery worker (P553)
- Optional command: npm run commerce:exchange-carrier-booking-worker.
- Required setting: EXCHANGE_CARRIER_BOOKING_WORKER_USER_ID (dedicated active tenant service user). Poll defaults to 30000 ms, batch defaults to 10; both are bounded.
- Worker processes only exchange carrier shipments in creating/outcome_unknown states. It uses provider lookup before retry and the same idempotency reference.
- Retry backoff is capped at one hour. Eight attempts or a definitive rejection moves the shipment to manual_review and stops automatic retries.
- Operators review the provider dashboard and shipment evidence before manually invoking the store/MFA booking endpoint again.

## Acceptance
Run migrations/rollback in staging, configure a carrier sandbox, verify idempotent booking and lookup recovery, test webhook replay/collision, tracking polling/backoff, manual-review handling and customer proof gating. Obtain carrier/operations sign-off before production enablement.


## Booking recovery worker concurrency (P560)
- Recovery worker claims due exchange carrier bookings with PostgreSQL SKIP LOCKED row claims and a two-minute owner/expiry lease. Expired leases are reclaimable after a worker interruption.
- Completion and failure updates are accepted only from the lease owner. This prevents concurrent worker instances from independently processing the same due shipment; provider idempotency and lookup-before-retry remain additional safeguards.
