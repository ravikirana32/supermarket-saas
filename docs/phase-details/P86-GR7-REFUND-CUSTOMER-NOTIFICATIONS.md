# P86 — GR-07 Refund Outcome Notifications & Customer Refund History

## Objective

Connect the existing refund lifecycle to the shared email/SMS notification outbox and expose a signed-in customer's own POS refund history in the customer mobile app. This phase does not change refund-provider acceptance or financial confirmation rules.

## Delivered

- Added a transaction-aware refund customer notification enqueue helper.
- Definitive provider callback outcomes (`confirmed`, `failed`) now enqueue a customer notification in the same database transaction as the refund status/journal/retry-job transition.
- Cash refund confirmation and failure also enqueue a customer notification in the same transaction as the cash movement/refund status update.
- Notification rows use the existing shared `identity.notification_outbox`, configured email/SMS delivery worker, bounded retry/lease behavior and provider delivery callback integration.
- Notification idempotency is deterministic per refund intent and terminal status: `pos-refund-status:<refundIntentId>:<status>`. Replayed callbacks and transaction retries cannot create duplicate rows.
- Notifications are only queued for an active, tenant-scoped commerce customer linked to the POS bill's customer reference and an active identity with at least one email/phone destination. Walk-in POS sales without a linked customer identity do not disclose customer details to another recipient.
- Email is preferred when present; SMS is used when email is unavailable. The outbox payload contains refund ID, status, amount in minor units, currency, bill number and update timestamp; raw provider errors and internal journal details are not exposed.
- Added authenticated `GET /commerce/customer/refunds` with ownership derived from the current authenticated identity and tenant context. It returns bounded, paginated refund history and safe status timestamps without provider references, callback payloads or internal failure text.
- Customer mobile Orders screen now displays refund history and requested/confirmed/failed timestamps alongside existing orders.
- Added refund-history indexes and migration 074.
- Added a dependency-free notification identity/channel contract probe and package scripts.

## Delivery contract

- The API transaction queues notification intent; it does not claim inbox/handset delivery.
- Actual delivery remains through the existing `notifications:worker` using `EMAIL_PROVIDER_URL` / `EMAIL_PROVIDER_API_KEY` and/or `SMS_PROVIDER_URL` / `SMS_PROVIDER_API_KEY`.
- The configured provider endpoint must implement the existing generic JSON POST contract. HTTPS is required outside local development.
- Provider acceptance (`sent`) is distinct from final delivery; existing signed email/SMS status webhooks remain authoritative for delivered/bounced/complained outcomes.
- No email/SMS provider credentials are added to source control or the archive.

## Security and correctness boundaries

- Customer refund history is scoped by tenant and authenticated user; a client-supplied customer ID is never accepted.
- Notifications resolve the bill's customer reference using UUID-shape validation before casting and enforce tenant/customer/user joins.
- Notification insert and refund outcome transition share one transaction.
- Idempotency keys are unique in the existing outbox and are stable per refund status.
- Failed status is a definitive provider/cash refund failure event, not a successful refund. A later successful retry/confirmation generates a distinct confirmed notification.
- No provider callback, refund amount, retry dispatch, tender or journal semantics were relaxed.

## Validation performed

- Dependency-free notification identity/channel probe: 8/8 PASS.
- Source contract probe: 23/23 PASS.
- TypeScript syntax/transpilation checks for changed TS/TSX files: PASS.
- Customer mobile TSX syntax/transpilation: PASS.
- Migration static assertions: 4/4 PASS.
- Full dependency-backed typechecks, Vitest, migration execution, PostgreSQL/RLS, outbox-worker/provider delivery, callback and mobile E2E remain deferred to the final local/deployed validation cycle.

## Gap outcome

- GAP-102: remains PARTIAL; customer status notification enqueue and customer mobile refund timeline are implemented, while provider sandbox, deployed worker delivery, PostgreSQL/RLS/concurrency and financial E2E acceptance remain.
- GAP-094 / GAP-095 / GAP-108: remain PARTIAL; P86 adds customer-facing definitive refund status notifications/history but does not complete provider-native automated timeout reconciliation or partial-payment expiry alerts.
- No gap status promotion is claimed.
