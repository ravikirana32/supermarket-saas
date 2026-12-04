# Exchange accounting orchestration worker runbook

## Purpose
Continuously process eligible settled ecommerce exchange accounting bundles. The worker posts return COGS/disposal journals first, then the replacement-sale journal using the P541–P544 recoverable orchestration path.

## Configuration
Set these environment variables in the backend API worker environment:

- `EXCHANGE_ACCOUNTING_WORKER_USER_ID`: required UUID for a dedicated service user with an active tenant membership in each target tenant and finance journal creation authority.
- `EXCHANGE_ACCOUNTING_POLL_MS`: optional poll interval, default 30000 ms, clamped to 5000–300000 ms.
- `EXCHANGE_ACCOUNTING_BATCH_SIZE`: optional batch size, default 10, clamped to 1–25.

Do not use a personal employee account as the worker identity. Keep credentials and service-user configuration in the deployment secret manager.

## Start
From `backend/api`:

```sh
npm run commerce:exchange-accounting-worker
```

For a single pass:

```sh
npm run commerce:exchange-accounting-worker -- --once
```

## Monitoring
- Worker stdout reports tenant, candidate, completed and failed counts.
- Worker stderr reports startup/tenant-level errors.
- Inspect `GET /finance/commerce-exchange-accounting-orchestrations` for per-quote step state.
- Inspect `GET /finance/commerce-exchange-reconciliation` for settlement, provider confirmation, COGS journal, replacement-sale journal and delivery-proof discrepancies.
- Failed runs can be resumed by the worker after underlying issues are resolved.

## Safety
- The worker only selects settled quotes in inspection-complete/fulfilled states.
- Batch size and polling cadence are bounded.
- The orchestrator uses tenant/quote identity, advisory locking, a processing lease and idempotent journal sources.
- Do not manually edit posted journal entries or orchestration history.
- Pause the worker and escalate finance discrepancies rather than bypassing source checks.

## Acceptance still required
Execute the worker in a staging environment with PostgreSQL/RLS and provider test data, verify graceful shutdown and restart recovery, inspect journal balances, and obtain finance-owner sign-off before production enablement.


## Retry governance (P546)
- Failed orchestration retries are scheduled with capped exponential backoff: 30-second base, maximum one hour.
- After eight failed attempts the orchestration is dead-lettered and the background worker will not automatically retry it.
- Review the orchestration error and lifecycle reconciliation issues before manual retry.
- Manual retry endpoint: `POST /finance/commerce-exchange-quotes/:quoteId/retry-accounting`; requires `finance.journal.manage` and recent MFA.
- Manual retry resets the attempt budget and resumes using existing journal idempotency. Never edit posted journals to force a retry.


## Exchange refund reconciliation worker (P549)
- Optional command: `npm run commerce:exchange-refund-worker`.
- Required settings: `RAZORPAY_REFUNDS_ENABLED=true` and `EXCHANGE_REFUND_WORKER_USER_ID` (dedicated active tenant service user). Optional `EXCHANGE_REFUND_POLL_MS` defaults to 60000 ms and is clamped to 30000–600000 ms; `EXCHANGE_REFUND_BATCH_SIZE` defaults to 10 and is clamped to 1–50.
- Use `npm run commerce:exchange-refund-worker -- --once` for one bounded pass.
- Worker processes `refund_due`/`refund_pending` settlements with no refund record or pending/submitted/unknown refund state. It relies on the existing provider lookup-before-redispatch behavior; failed/manual-review refunds are intentionally not auto-retried.
- Do not enable until Razorpay refund credentials, webhook secret, provider sandbox tests and finance approval are complete.


## Exchange customer-due payment reconciliation worker (P550)
- Optional command: `npm run commerce:exchange-payment-reconciliation-worker`.
- Required setting: `EXCHANGE_PAYMENT_RECONCILIATION_WORKER_USER_ID` (dedicated active tenant service user). Optional poll interval defaults to 30000 ms and is clamped to 10000–300000 ms; batch size defaults to 25 and is clamped to 1–100.
- Use `npm run commerce:exchange-payment-reconciliation-worker -- --once` for one bounded pass.
- Worker selects `payment_pending`/`payment_due` customer-due settlements with a latest `unknown`/`requesting`/`ready` attempt at least 60 seconds old. It delegates to exact-reference P212-governed reconciliation; signed callbacks/webhooks remain authoritative for final confirmation.


## Exchange carrier tracking poller (P552)
- Optional command: `npm run commerce:exchange-carrier-tracking-worker`.
- Optional settings: `EXCHANGE_CARRIER_TRACKING_POLL_MS` (default 60000 ms, clamped 30000–600000 ms) and `EXCHANGE_CARRIER_TRACKING_BATCH_SIZE` (default 25, clamped 1–100).
- Use `npm run commerce:exchange-carrier-tracking-worker -- --once` for a single pass.
- Worker selects only exchange-linked shipments in created/label_ready/tracking states. Successful polls schedule the next check after five minutes.
- Failures use five-minute base exponential backoff capped at six hours. Twelve consecutive failures disable polling for that shipment and require operator review.
- Carrier tracking events are applied through the existing webhook event/idempotency path. Customer delivery OTP/signature proof remains mandatory.


## Finance reconciliation workbench (P561)
- Store Admin Accounting loads GET /finance/commerce-exchange-reconciliation and GET /finance/commerce-exchange-accounting-orchestrations?limit=100.
- Finance users with journal-manage permission and recent MFA can process up to ten due orchestrations or retry an individual dead-lettered quote after reviewing its discrepancy/error evidence.
- Reconciliation is read-only; process/retry actions use the existing idempotent orchestration and journal-source controls. Obtain finance-owner approval and staging acceptance before production use.


## Exchange fulfilment operational integrity diagnostics (P562)
- GET /finance/commerce-exchange-reconciliation now includes carrier shipment status/provider reference/tracking, replacement fulfilment line issue counts, POD verification timestamp and issue codes for incomplete stock issue, missing tracking, carrier booking review, fulfilled-but-not-delivered and delivered-without-proof states.
- The endpoint is read-only. Resolve source workflow issues through their authorized exchange operations; do not manually edit fulfilment, carrier or posted journal rows.
