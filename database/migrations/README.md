# Migration notes
P02 introduces a reviewable SQL migration for identity primitives. The initial Sequelize model mapping currently uses logical table names `users`, `user_sessions`, `roles`, `permissions`, `user_roles`, and `role_permissions`; align these names to the identity schema migration before runtime integration. This mismatch is tracked as GAP-010 and must be resolved before claiming database-backed auth is runnable. Do not run Sequelize `sync()` in production.


## P29 — Integrated Finance

Apply `202611250024-integrated-finance.sql` after P28. It creates tenant-scoped finance accounts/settings, fiscal periods, journal headers/lines, supplier invoices/payments, PSP settlement batches/allocations, inventory valuation snapshots, marketplace commission policies/accruals/payouts and RLS/immutability guards. It also adds delivery service GST configuration and delivery tax component snapshots to commerce orders and delivery records.

Run `POST /api/finance/initialize` once for each tenant before posting journals. Choose the tenant functional currency; changing currency later requires a controlled migration/FX process and is not supported by the initializer. The current fiscal period is seeded April–March. Apply migrations in filename order and verify every constraint/RLS policy in PostgreSQL before production.


- `202611250030-saas-commercialization.sql` (P30): platform plan entitlements, usage events/snapshots, subscription invoices, payment attempts/webhook idempotency, credit notes, tenant domains, feature flags and subscription lifecycle fields. Apply after P29.

- `202611250031-auth-session-hardening.sql` (GR-01): adds a one-way-hash refresh-token history per user session. Rotated token reuse revokes the affected session; old pre-migration current tokens are accepted for one rotation and enrolled into the history table. Apply after P30.

- `202611250032-user-mfa-recovery.sql` (GR-01): encrypted TOTP seed and hashed single-use recovery-code storage.
- `202611250033-gr01-security-completion.sql` (GR-01): MFA login challenges, MFA session assurance, durable security events, shared rate-limit buckets and security/RBAC permissions.
- `202611250034-gr01-audit-immutability.sql` (GR-01): append-only triggers for platform audit and security event records.
- `202611250035-tenant-scoped-session-revocation.sql` (GR-01): per-tenant session access revocation that preserves other tenant sessions.

- `202611250042-gr04-stocktake-cycle-count.sql` (GR-04 / GR4-01): tenant-isolated stocktake headers and count lines, RLS, warehouse scope and stocktake permission. Apply after migration 041.

- `202611250043-gr04-adjustment-governance-idempotency.sql` (GR-04 / GR4-03): adds stock movement request fingerprints, adjustment reasons, tenant adjustment approval policy and auditable adjustment requests. Apply after migration 042.

- `202611250044-gr04-transfer-receiving-reliability.sql` — partial transfer receiving, transit damage/loss event ledger, tenant RLS and immutable transfer event history.
- `202611250045-gr04-batch-quality-traceability.sql` — batch balance damage/quarantine tracking, transfer batch linkage and quality-required receipt inspection ledger.
- `202611250046-gr04-warehouse-outbox-recovery.sql` — durable tenant-scoped warehouse stock-operation outbox, append-only attempt history, retry/dead-letter state and tenant-owner reconciliation permission.

- `202611250047-gr05-batch-operations-valuation.sql` (GR-05 / GR5-01): batch reservation/pick batch linkage, FIFO batch cost layers and append-only consumption, transfer/return cost propagation, recall impacts/actions, scheduled expiry alert events/policies, serial unit lifecycle history, idempotent pick-task request records and tenant RLS. Apply after migration 046.

Run the batch expiry alert worker under a process supervisor with `pnpm inventory:batch-expiry-alert-worker`. It polls active tenants at a bounded interval (`BATCH_EXPIRY_POLL_MS`, default 1 hour) and processes at most `BATCH_EXPIRY_BATCH_SIZE` rows per tenant per pass (default 200). It queues notifications into the existing notification outbox; it does not send directly to email/SMS providers.

Batch cost layers are recorded after GRN receipt when supplier invoice or landed cost is known. `POST /api/finance/inventory-valuations/from-batch-cost-layers` posts a valuation only when cost layers cover every positive stock quantity in the selected warehouse and currency matches the store and finance functional currency. Uncosted stock is rejected rather than silently valued at zero.


- `202611250048-gr06-procurement-replenishment.sql` (GR-06 / GR6-01): supplier price overlap serialization, multi-level PO approval policy and immutable amendments, supplier return financial acknowledgement, credit/debit notes and append-only idempotent settlement ledger, supplier document metadata, sales-demand observations, scheduled replenishment worker state, inter-warehouse proposals and exception review. Adds tenant RLS to every new tenant-owned table. Apply after migration 047.

Run the scheduled replenishment worker with `pnpm replenishment:scheduler-worker`. Configure `REPLENISHMENT_POLL_MS` (default 60 seconds) and `REPLENISHMENT_BATCH_SIZE` (default 50). It refreshes POS/ecommerce demand, creates scheduled replenishment proposals, evaluates exceptions and queues tenant notifications into `identity.notification_outbox`; it does not send messages directly.

- `202611250049-gr07-pos-refund-idempotency-governance.sql` — GR-07 request-fingerprint persistence for checkout bills, adjustments, refund intents and cash movements; refund original-tender allocation lookup index. Historical rows retain NULL fingerprints and fail closed on replay validation.

- `202611250050-gr07-held-sales-history.sql` (GR-07): immutable, tenant-RLS-protected POS held-sale snapshots with idempotent lifecycle metadata. Held carts do not reserve stock or post bills; resumed carts must be repriced before checkout. Apply after migration 049.

- `202611250051-gr07-cash-denomination-handover-deposits.sql` — denomination-level shift counts, append-only drawer handover records and bank deposit matching state, all tenant-isolated with forced RLS.

- `202611250052-gr07-payment-reconciliation-cases.sql` — tenant-isolated late payment capture reconciliation cases and review permission.

- `202611250053-gr07-pos-pending-payment-expiry.sql` — indexed expiry lookup for POS bill stock reservations; billing worker owns atomic bill/tender cancellation and stock release.

- `202611250054-gr07-refund-provider-failure-recovery.sql` — records failed provider refund intent timestamps/reasons and adds a recovery lookup index. Failed attempts remain immutable evidence; retry is represented by a new intent with a fresh idempotency key.
- `202611250056-gr07-safe-custody-dual-control.sql` (GR-07 / GR7-09): links drawer safe-drop movements to a tenant-isolated custody intake record and append-only receiver decision evidence. Acceptance requires a distinct receiver and exact amount reconciliation. Apply after migration 055.
- `202611250057-gr07-atomic-exchange-aggregate.sql` (GR-07 / GR7-10): durable tenant-scoped parent exchange aggregate linking the original bill, return adjustment, replacement bill, quote snapshot and idempotent result. Apply after migration 056.
- `202611250058-gr07-exchange-credit-ledger.sql` (GR-07 / GR7-10): tenant-scoped applied exchange credit on the replacement bill, linked to its return adjustment and parent exchange; includes a guarded one-time parent link and append-only protection. Apply after migration 057.
- `202611250059-gr07-provider-callback-reconciliation.sql` (GR-07 / GR7-10): durable late payment/refund provider callback reconciliation queue, unique tenant/provider/event identity, forced tenant RLS and review permission. Apply after migration 058.
- `202611250061-gr07-provider-payout-finance-bridge.sql` (GR-07 / GR7-10): extends finance settlement batches to separately allocate confirmed provider refunds and calculates net bank payout after refunds, fees and fee tax. Adds an atomic statement-to-finance reconciliation link with bank-account/deposit reference evidence, forced use of existing tenant-scoped statement tables and an immutable reconciled state. Apply after migration 060. Bank deposit reference is operator-attested evidence; no bank-feed connector is included.
- `202611250067-gr07-dispute-evidence-files.sql` (GR-07 / P52): tenant-isolated append-only dispute evidence file metadata with object-key and SHA-256 uniqueness, strict MIME/size constraints and upload permission. Apply after migration 066; binary bytes are stored by the separately configured HTTPS evidence-storage gateway.
- `202611250068-gr07-dispute-poll-cursor.sql` (GR-07 / P52): adds a tenant-scoped poll cursor timestamp and partial index so configured provider polling can rotate fairly across active disputes. Apply after migration 067.
- `202611260072-gr07-evidence-submission-event-history.sql` (GR-07 / P83): extends the append-only evidence-submission event allowlist for controlled retries, pre-dispatch failures and reconciliation lifecycle events, and adds a descending tenant/submission history index. Apply after migration 071.

- `202611260073-gr07-customer-credit-notes.sql` (GR-07 / P85): creates tenant-isolated customer credit notes and append-only issue/redemption history, adds the `store_credit` POS tender method and customer store-credit liability account, and grants customer-credit management permission. Apply after migration 072.

- `202611260074-gr07-customer-refund-notifications-history.sql` (GR-07 / P86): adds tenant/customer and adjustment refund-history indexes to support the authenticated customer refund timeline. Apply after migration 073.

- `202611260074-gr07-customer-refund-notifications-history.sql` (GR-07 / P86): adds tenant/customer-reference and adjustment refund-history indexes for the authenticated customer refund timeline. Apply after migration 073.
- `202611260075-gr07-partial-payment-expiry-alerts.sql` (GR-07 / P88): adds a durable one-time alert timestamp and a bounded lookup index for open partially-paid POS recovery cases. Run `pnpm pos:partial-payment-expiry-alert-worker` under a process supervisor after migration 074; it queues tenant-scoped email/SMS intent into the shared notification outbox and does not send directly.

P88 partial-payment alerts use the active customer identity linked to the bill's tenant-scoped customer reference. Walk-in/unlinked customers are not messaged. The worker uses `SKIP LOCKED` and deterministic outbox idempotency keys. Payment-provider timeout status polling is not enabled by this increment: payment tenders do not yet have a provider-specific, read-only status adapter contract equivalent to the refund adapter. Unknown payment outcomes must remain pending and be handled through the existing reconciliation workflow; do not infer failure or success from age alone.

- `202611260076-gr07-payment-provider-status-reconciliation.sql` — creates tenant-isolated, forced-RLS storage for read-only payment-provider status snapshots, uniquely keyed by tender.

- `202611260077-gr07-payment-reconciliation-audit-history.sql` (GR-07 / P91): adds tenant-isolated, forced-RLS append-only operator-resolution events for provider-capture and partial-payment recovery cases. Resolution history is committed in the same transaction as the case state change. Apply after migration 076.
- `202611260078-gr07-payment-reconciliation-resolution-evidence.sql` (GR-07 / P93): adds an immutable JSON object evidence snapshot to append-only payment reconciliation decision events. P93 resolution guardrails require terminal provider failure evidence with matching provider/event/reference and tender amount/currency, and prevent partial-payment recovery cases closing while bills, tenders or stock holds remain unresolved. Apply after migration 077.

- `202611260079-gr07-late-capture-recovery-obligations.sql` records an authenticated late payment capture as a tenant-scoped refund liability when the bill is closed or stock reservations have expired. It deliberately does not issue stock, confirm the tender, or post a sales journal.

- `202611260080-gr07-late-capture-refund-dispatch.sql` (GR-07 / P96): adds a tenant-isolated, append-only audited provider-dispatch lifecycle for P95 late-capture refund liabilities. A single deterministic idempotency key is created per obligation; provider acceptance is recorded as `submitted`, not confirmed. Unknown outcomes are never automatically resent. Apply after migration 079. Run `pnpm billing:late-capture-refund-dispatch-worker` with `REFUND_PROVIDER_ADAPTERS_JSON` configured; actual refund confirmation still requires a signed provider callback and is not inferred from dispatch acceptance.
- `202611260081-gr07-late-capture-refund-callback-finance.sql` (GR-07 / P97): extends late-capture refund liabilities with terminal confirmed/failed states and a forced-tenant-RLS, append-only provider callback event ledger. Apply after migration 080. Provider callbacks use `/billing/late-capture-refunds/payment-adapter/confirm` or `/fail`, signed with `x-payment-signature` HMAC-SHA256 over the exact raw request body and `PAYMENT_ADAPTER_SECRET`; include tenantId, obligationId, providerCode, providerEventId, providerReference, amountMinor and currencyCode. New obligations recognize the captured-funds/refund-payable liability at obligation creation when finance is initialized; the signed callback path creates a missing recognition journal for legacy obligations, then posts settlement only on confirmation. Failure leaves the payable outstanding. Finance must be initialized in the matching functional currency and have an open fiscal period. Existing obligations created before P97 are not backfilled into finance journals by this migration; reconcile/backfill them before relying on historical finance balances.

- `202611260082-gr07-late-capture-refund-reconciliation.sql` (GR-07 / P98): adds append-only, forced-tenant-RLS provider status lookup evidence for late-capture refund dispatches. Apply after migration 081. Run `pnpm billing:late-capture-refund-reconciliation-worker` with `REFUND_PROVIDER_ADAPTERS_JSON` configured with status lookup capability; it is read-only and never resends a refund or treats lookup acceptance as a signed final confirmation.

P98 also adds `pnpm billing:late-capture-refund-finance-backfill-worker` to create missing, balanced liability-recognition journals for historical P95 obligations. It uses source identity plus an advisory transaction lock to avoid duplicate journals, dates recognition on the original obligation date, and skips tenants whose finance setup, functional currency or fiscal period is not ready. It does not rewrite existing journals or automatically close/settle a liability.

- `202611260083-gr07-late-capture-refund-controlled-retry.sql` (GR-07 / P99): adds immutable tenant-isolated operator retry authorization history and the `billing.late_capture_refund.retry` permission. Apply after migration 082. The operator endpoint requires recent MFA and a reason; only definitively `failed` or `rejected` dispatches can be retried, while `outcome_unknown` and `submitted` remain blocked. The existing dispatch row is reused with a fresh provider idempotency key and an append-only retry/event history; retries are bounded to 10 total dispatch attempts. Run the existing `pnpm billing:late-capture-refund-dispatch-worker` to process the newly queued retry.

### P101 — customer refund notification convergence
P101 requires no new database migration. It reuses the existing `identity.notification_outbox` and its unique idempotency key handling. Operator retry authorization inserts a `retry_queued` customer message in the same tenant transaction; signed provider callbacks enqueue attempt-scoped `confirmed` or `failed` messages in their existing transaction. The shared notification worker remains responsible for delivery. Configure the existing email/SMS notification providers and run `pnpm --dir backend/api test:late-capture-refund-notification-contract` plus `pnpm --dir backend/api verify:p101-late-capture-refund-notifications` before deployment. Notification delivery is not implied by outbox insertion.

P102 adds immutable notification delivery-attempt history and a `dead_letter` terminal state after bounded retries are exhausted. The shared notification worker records claim/success/failure/dead-letter outcomes, retains the stable outbox ID as the provider idempotency key, and writes outcome status plus attempt evidence in one transaction. Superadmins with `platform.notifications.delivery.read` can inspect tenant-scoped aggregate status and recent attempt metadata at `/platform/notifications/delivery?tenantId=...`; destinations and message payloads are deliberately excluded. Apply migration `202611260084-gr07-notification-delivery-operations.sql` before deploying the updated worker or Superadmin screen. Run `pnpm verify:p102-notification-delivery-operations` and `pnpm test:notification-delivery-operations`.

P103 adds operator-controlled notification dead-letter recovery. Apply `202611260085-gr07-notification-dead-letter-operator-recovery.sql` after migration 084 before deploying the P103 API/Superadmin. It grants `platform.notifications.delivery.recover` to roles already holding `platform.roles.manage`, requires recent MFA on `POST /platform/notifications/delivery/:outboxId/recover`, and requires an operator reason. Only `dead_letter` rows can be requeued; the original outbox ID is preserved as the provider idempotency key. Each item is limited to three operator recoveries and twenty total delivery attempts. The immutable, forced-tenant-RLS `identity.notification_delivery_recovery_events` table records actor, reason and attempt budget. Verify with `pnpm --dir backend/api test:notification-dead-letter-recovery` and `pnpm --dir backend/api verify:p103-notification-dead-letter-recovery`.

- `202611260086-gr07-notification-provider-delivery-reconciliation.sql` (GR-07 / P104): adds a separate provider-delivery state to the notification outbox, expands signed provider events to include permanent failure, records provider identity/tenant/resolution evidence, and makes provider events append-only with forced tenant RLS. Apply after migration 085. Configure `EMAIL_WEBHOOK_SECRET` plus `EMAIL_WEBHOOK_PROVIDER_CODE` and/or `SMS_WEBHOOK_SECRET` plus `SMS_WEBHOOK_PROVIDER_CODE`. The callback body must include providerCode, eventId, outboxId, status, timestamp and providerMessageId; sign the compact JSON array `[channel, providerCode, eventId, outboxId, status, timestamp, providerMessageId]` with HMAC-SHA256 using the channel's webhook secret. Provider HTTP acceptance remains `identity.notification_outbox.status='sent'`; callback outcomes are separately stored in `provider_delivery_status`. Contradictory terminal events are retained with `resolution='conflict'` and return HTTP 409.
- `202611260087-gr07-notification-failure-recovery-fallback.sql` (GR-07 / P105): adds transient/permanent failure classification and a one-shot verified alternate-channel fallback reference to notification outbox records. The worker retries transient network/408/409/425/429/5xx failures within the existing bounded budget, dead-letters permanent 4xx failures, and creates a deterministic child outbox only when a trusted workflow has populated `fallback_channel`, `fallback_destination`, and `fallback_verified_at`. Complaints and terminal provider outcomes cannot be retried. The current identity schema has no verified-contact enrollment flow; do not set `fallback_verified_at` from an operator or public request until such a trusted verification flow exists. Apply after migration 086.


- `202611260088-gr07-verified-notification-contacts.sql` (GR-07 / P106): creates tenant-isolated customer notification-contact verification challenges, verified alternate contacts with explicit transactional fallback opt-in, a tenant-scoped fallback policy defaulting disabled, and immutable contact consent/revocation history. Apply after migration 087. Configure `CONTACT_VERIFICATION_PEPPER` with a unique random secret of at least 32 characters. Authenticated customers request a six-digit code through `POST /commerce/customer/notification-contacts/verification`; the code is delivered via the existing notification outbox and is never returned by the API. Confirm at `/commerce/customer/notification-contacts/verification/confirm` with `allowTransactionalFallback: true`; challenges expire after 10 minutes, allow at most five attempts and are rate limited. Customers can list contacts and revoke fallback permission. Superadmins can inspect and update tenant fallback policy at `/platform/notifications/fallback-policy`; changes require recent MFA and `platform.notifications.fallback.manage`. Policy defaults disabled and independently gates email-to-SMS and SMS-to-email. On a terminal bounce/permanent-failure callback, P104/P105 resolves only an active verified alternate contact with explicit opt-in and creates the one-shot fallback outbox when the tenant policy allows the direction. The worker rechecks policy and contact opt-in immediately before dispatch and records `fallback_cancelled` if permission was revoked while queued; messages already handed to a provider cannot be recalled. Fallback child messages cannot trigger another fallback. Apply the migration and deploy the API/webhook/worker together; configure the contact-verification pepper before enabling enrollment.

- `202611260089-gr07-notification-lifecycle-reconciliation.sql` (GR-07 / P107): adds a durable `provider_outcome_unknown_at` marker and bounded partial index for notifications accepted by the channel provider but lacking a signed delivery callback after the configured age. It extends immutable attempt evidence with `outcome_unknown` and adds a tenant-scoped fallback-parent lookup index. Apply after migration 088. Run `pnpm notifications:reconcile-delivery-outcomes` from `backend/api` on a schedule (default age 30 minutes; minimum 10 minutes). The worker marks uncertainty only; it does not resend, infer delivery, or change the outbox's sent state. Signed provider callbacks remain authoritative.

P110 adds tenant-scoped notification alert acknowledgement and resolution workflows. Apply `202611260091-gr07-notification-alert-workflow.sql` after migration 090. It backfills existing SLA alert events and installs an insert trigger for new alerts, adds `platform.notifications.delivery.manage` for platform roles already holding `platform.roles.manage`, and creates append-only workflow event history plus configurable bounded escalation policy. Acknowledge/resolve/escalation-policy mutations require recent MFA. Resolution requires an 8–2000 character note. The escalation worker updates the operator workflow queue only; it never dispatches or retries customer notifications. Run `pnpm test:notification-alert-workflow-contract`, `pnpm verify:p110-notification-alert-workflow` and schedule `pnpm notifications:alert-escalation-worker` after applying the migration.

### Migration 092 — GR-07 notification alert routing and ownership

Apply `202611260092-gr07-notification-alert-routing-ownership.sql` after migration 091. It adds tenant-scoped severity-to-platform-role routing rules, workflow assignment metadata, and append-only assignment/reassignment/handover event types. Routing roles must contain `platform.notifications.delivery.manage`; active operators are selected at escalation time. Rules are disabled rather than deleted to preserve configuration history. PostgreSQL/RLS and concurrent worker acceptance must be run in the final local validation window.


### Migration 093 — GR-07 notification on-call coverage

Apply `202611260093-gr07-notification-oncall-coverage.sql` after migration 092. It adds tenant-RLS protected, time-bounded primary/backup on-call coverage schedules and append-only schedule audit events. Schedules store explicit `timestamptz` start/end instants plus a validated IANA timezone for operator display; overlapping coverage for either operator is rejected. Both primary and backup must be active members of the configured role and hold `platform.notifications.delivery.manage`. The alert escalation worker prefers the active authorized primary, then backup, and falls back to the existing severity routing rule only when no eligible on-call operator is scheduled. Existing owners are never overwritten. Apply before deploying the P112 API, Superadmin UI and updated escalation worker. Run `pnpm test:notification-alert-oncall-contract` and `pnpm verify:p112-notification-oncall-coverage`; PostgreSQL/RLS, DST display, schedule-conflict concurrency and worker acceptance remain in final local validation.


### Migration 095 — GR-07 notification alert automatic on-call handover

Apply `202611260095-gr07-notification-alert-automatic-oncall-handover.sql` after migration 094 and before deploying P114. It extends the immutable notification alert workflow event allowlist with `handover_uncovered` and adds indexes for expired on-call shifts and eligible unresolved workflows. Schedule `pnpm --dir backend/api notifications:oncall-handover-worker` under the deployment process supervisor. The worker uses tenant context, workflow/schedule row locks, deterministic event keys, and only transfers ownership from an outgoing on-call operator (or an unassigned workflow scoped to the same team role) to the next active authorized shift primary/backup. Explicit manual assignments and resolved workflows are preserved. No-coverage cases are retained as immutable events for operator recovery. Verify with `pnpm --dir backend/api test:notification-alert-oncall-handover-contract` and `pnpm --dir backend/api verify:p114-notification-oncall-handover`. PostgreSQL/RLS/concurrency/shift-boundary/DST and full E2E remain in the final local validation window.


### Migration 096 — GR-07 on-call handover acknowledgement and continuity assurance

Apply `202611260096-gr07-notification-oncall-handover-acknowledgement.sql` after migration 095 and before deploying P115. It adds tenant-RLS protected handover receipts with acknowledgement deadlines, accepted/rejected/superseded states, and immutable receipt event history. The tenant escalation policy gains a configurable acknowledgement deadline; controlled re-escalation to an alternate active and authorized operator is disabled by default and bounded by a tenant maximum. Schedule `pnpm --dir backend/api notifications:oncall-handover-ack-worker` under the process supervisor. The worker creates receipts for recent automatic/manual handovers, records overdue receipts idempotently, and only re-escalates when the tenant explicitly enables it; explicit manual workflow ownership is preserved. Incoming operators can accept/reject only their own current handover with a mandatory reason. No customer notification is dispatched or retried. Verify with `pnpm --dir backend/api test:notification-handover-ack-contract` and `pnpm --dir backend/api verify:p115-notification-handover-ack`. PostgreSQL/RLS/concurrency, worker scheduling and operator E2E remain in the final local validation window.

- `202611260097-gr07-notification-oncall-capacity-routing.sql` — tenant-RLS protected per-team open-alert capacity policies for on-call operators; policies are bounded to 1–100 and must be disabled rather than deleted.

### Migration 097 — GR-07 capacity-aware notification on-call routing

Apply `202611260097-gr07-notification-oncall-capacity-routing.sql` after migration 096 and before deploying P117. It creates tenant-RLS protected per-team open-alert capacity policies (1–100; default 5 when no enabled override exists), requires policies to be disabled rather than deleted, and extends immutable handover receipt evidence with `capacity_blocked`. Configure policies through the recent-MFA and `platform.notifications.delivery.manage`-protected Superadmin API. Automatic shift-expiry handover and acknowledgement-timeout re-escalation rank eligible active team-role operators by least workload utilization and exclude operators at capacity. Candidate user rows are locked with `SKIP LOCKED` to reduce concurrent over-assignment. When no eligible capacity remains, an immutable uncovered/capacity-blocked event is recorded; manual ownership is preserved and customer notification dispatch/retry is not performed. Verify with `pnpm --dir backend/api test:notification-oncall-capacity-contract` and `pnpm --dir backend/api verify:p117-oncall-capacity-routing`. PostgreSQL/RLS/concurrency/capacity-boundary acceptance remains in the final local validation window.

### Migration 110 — GR-07 recovery progress escalation effectiveness

Apply `202611260110-gr07-notification-oncall-recovery-progress-analytics.sql` after migration 109 and before deploying P139. It adds partial indexes for bounded immutable progress-escalation event history and overdue-finding severity analytics. It does not alter or delete incident history. The P139 read APIs require `platform.notifications.delivery.read`; effectiveness date ranges must be valid ISO dates and cannot exceed 366 days. The event-history endpoint supports a UUID finding filter and allow-listed event types with bounded pagination. Verify using `pnpm test:notification-oncall-p139-recovery-progress-analytics` and `pnpm verify:p139-oncall-recovery-progress-analytics`. PostgreSQL migration apply/rollback, representative query plans, live API permissions/pagination, full builds and browser E2E remain in final local validation.


## P274 — Platform Finance Ledger and GST
Apply `202611290216-platform-finance-ledger.sql` after P273. It creates platform-level legal/GST configuration, effective-dated SAC rate rules, tenant billing profiles, platform chart of accounts, immutable double-entry journals and balanced-journal deferred constraint enforcement. It snapshots subscription invoice tax treatment, supports credit-note tax allocation, refund attempts/settlement, and IRP/GSP e-invoice submission state. It also adds finance permissions and credit-note idempotency.

Rollback: `database/migrations/rollback/202611290216-platform-finance-ledger.rollback.sql`. Apply migrations in filename order. Configure platform finance/GST settings and each tenant billing profile before issuing subscription invoices. Registered Indian GST configuration must use INR, a valid GSTIN matching the numeric state code, an SAC code, and an effective-dated GST rate with an authoritative source reference. Do not treat a configured rate as statutory/legal advice; validate classification, applicability, threshold, place-of-supply and rate with the organization's GST professional. IRP/GSP callbacks use the configured payment-adapter HMAC secret; live provider connectivity and statutory filing remain external deployment gates.


## P275 — Subscription renewal and dunning
Apply `202611290217-subscription-renewal-dunning.sql` after P274. It creates per-subscription auto-renew/notice/grace preferences, immutable billing event history, scheduler query indexes and platform billing operation permissions. The API queues transactional email messages in the existing `identity.notification_outbox`; it does not send directly.

Rollback: `database/migrations/rollback/202611290217-subscription-renewal-dunning.rollback.sql`. Run the worker with `pnpm platform:subscription-billing:worker`; run one pass with `pnpm --dir backend/api platform:subscription-billing-worker -- --once`. Email delivery still requires the existing `pnpm notifications:worker` process and configured HTTPS email provider credentials. Auto-renew generates renewal invoices, not unattended card/mandate charges. Already-issued renewal invoices remain payable when auto-renew is switched off.


## P276 — Subscription plan proration
Apply `202611290218-subscription-plan-proration.sql` after P275. It adds the `invoice_kind` discriminator and auditable `platform.subscription_plan_changes` records, with one pending/scheduled change per subscription. Proration invoices use the P274 effective-dated GST and balanced platform ledger path.

Rollback: `database/migrations/rollback/202611290218-subscription-plan-proration.rollback.sql`. Upgrades remain pending until the proration invoice payment callback is signed and confirmed. Downgrades issue a proportional credit note against a paid current-period invoice; the resulting refund payable must be settled through the existing refund workflow. Changes are scheduled after any unpaid or already-issued renewal invoice, and the P275 subscription billing worker applies scheduled changes before the next renewal invoice. Hosted checkout initiation is not yet wired to a concrete provider.


## P277 — Subscription refund failure recovery
Apply `202611290219-subscription-refund-recovery.sql` after P276. It stores provider refund failure codes/timestamps, the last refund callback event/hash, and optional entity linkage on provider webhook events. The signed failure callback is `POST /api/platform/subscription-refunds/fail`; successful settlement remains `POST /api/platform/subscription-refunds/confirm`.

Rollback: `database/migrations/rollback/202611290219-subscription-refund-recovery.rollback.sql`. A failed attempt is terminal and does not consume credit-note refund capacity; create a new refund attempt with a new idempotency key after correcting the provider-side issue. A successful attempt cannot be marked failed or retried. Duplicate delivery of the same signed callback is idempotent only when event ID, payload hash and refund attempt match; reusing an event ID with different payload/entity is rejected.


## P278 — Subscription payment failure lifecycle
Apply 202611300220-subscription-payment-failure-lifecycle.sql after P277. It retains payment-attempt failure timestamps and provider callback identity. The signed failure callback is POST /api/platform/subscription-payments/fail. Failed attempts are terminal; retry with a new idempotency key. Rollback: database/migrations/rollback/202611300220-subscription-payment-failure-lifecycle.rollback.sql. Hosted checkout still requires a configured PSP adapter.


### P283 bank reconciliation and FX
- Forward migration: `202612020223-bank-reconciliation-fx.sql`
- Rollback: `rollback/202612020223-bank-reconciliation-fx.rollback.sql`
- Creates effective-dated FX rates, functional-currency carrying values for supplier invoices/payments, bank statement import/line/match tables and tenant RLS policies.


### P284 inventory costing and variance
- Forward migration: `202612020224-inventory-costing-variance.sql`
- Rollback: `rollback/202612020224-inventory-costing-variance.rollback.sql`
- Adds opening cost documents, landed-cost/variance adjustment documents, per-layer adjustments and immutable consumption allocations; adds supplier invoice-to-PO match/variance fields and triggers for proportional landed-cost consumption and returned cost layers.


- P289 adds no database migration. Delivery route planning reads the existing `delivery.deliveries.address_snapshot` GPS coordinates and remains a preview-only operation; apply driver assignments through the existing authorized assignment API after operator review.


- 202612030015-commerce-chargeback-ledger-evidence-retention.sql (P300): adds an idempotent commerce chargeback posting outbox and immutable financial subledger, tenant-configured evidence-retention policy and file lifecycle, dispute-level legal holds, append-only lifecycle audit and MFA-protected retention controls. The configured storage gateway must implement HTTPS POST /objects/delete, accept {objectKey,sha256} with a stable idempotency-key, and return {deleted:true,objectKey,sha256}. No evidence is deleted until an explicit tenant policy exists, the dispute is terminal, no legal hold or ambiguous provider submission exists, and the gateway confirms exact deletion. Finance must be initialized with a matching open fiscal period before chargeback outbox items can post; otherwise they remain pending for reconciliation.


- 202612030016-marketplace-saga-checkpoints-recovery.sql (P301): persists the checkout context and one idempotent checkpoint per child cart, with leased step execution, retry scheduling, child order identity and compensation/manual-review state. The marketplace saga recovery worker resumes stale preparing parents by replaying the same child idempotency key, finalizes complete parents, and retries cancellation compensation for failed parents. The Superadmin Marketplace Route panel can trigger an MFA-protected recovery pass.


- 202612030017-marketplace-operations-console-read.sql (P302): adds a SECURITY DEFINER platform-role permission predicate and SELECT-only RLS policy extensions for marketplace parent orders, child links, lifecycle events and saga context/checkpoints. Adds operational search indexes. Customer write ownership remains unchanged; rollback removes only P302 policies, function and indexes.


- 202612030018-delivery-driver-availability.sql (P304): persists tenant/store-scoped driver availability/leave windows with RLS, a 24-hour bound and lookup index. Store Admin can create/list/change windows; driver assignment checks configured availability for the delivery slot time. Rollback removes the P304 table.


- 202612030019-delivery-polygon-geofences.sql (P305): adds optional Polygon GeoJSON to delivery service zones with a geometry-shape guard and partial lookup index. Checkout zone matching evaluates polygon rings and exclusion holes in addition to city/postal/radius criteria. Rollback removes only the polygon index, constraint and column.


- 202612030020-delivery-disputes.sql (P308): creates tenant/store/order/delivery/customer-scoped delivery issue records with forced RLS, payload-hash idempotency and store/status/order indexes. Rollback removes the P308 delivery dispute table.


- 202612030021-delivery-slot-calendar.sql (P309): adds weekly slot schedule JSON, slot booking cutoff, generation horizon and tenant-scoped holiday/closure dates with forced RLS. Recurring slot generation uses store timezone and skips blackout dates/cutoff; rollback removes the table and profile fields.
