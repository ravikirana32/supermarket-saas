# GR-07 — POS billing, returns, refunds and cash

## Objective
Complete the POS transaction lifecycle using existing P14-P17 billing, returns and cash foundations. Do not replace existing checkout or cash shift services.

## Increment GR7-01 delivered
- Fingerprint-bound checkout idempotency.
- Fingerprint-bound adjustment idempotency.
- Refunds allocated to a confirmed tender from the original bill, with matching method/currency and independent cumulative caps.
- Fingerprint-bound refund and cash-movement idempotency.
- Migration 049 and contract regression tests.

## Remaining GR-07 work
- Editable quantity/cart, held/resumed sales, split/merge and customer lookup/reprint history.
- Full exchange replacement-sale workflow and original tender allocation.
- Provider-specific refund API adapters, retry/failure reconciliation, disputes/chargebacks and partial payment recovery.
- Cash settlement matching, journal posting, denomination/blind close/handover and Z reports.
- POS session lifecycle and terminal-bound access.
- Live PostgreSQL RLS/concurrency, semantic build, provider callback and desktop E2E validation.

## Gap status policy
Do not promote a gap based only on source assertions. This increment changes no master gap status.


## Consolidated final increment — GR7-02
- Added server-persisted held sales with tenant/store/terminal ownership, request fingerprints, immutable cart snapshots and one-way held → resumed/voided transitions.
- Added POS held-sale list/resume/void APIs, customer search, bill history and receipt lookup/reprint actions.
- Added quantity editing with server-side re-quote and split-cart staging/merge-back in the desktop POS.
- Migration: `202611250050-gr07-held-sales-history.sql`.
- GR-07 remains partially open for exchange replacement-sale atomicity, split checkout, provider-specific refunds/reconciliation, customer credit/accounting posting, pending tender reservation reconciliation, cash denomination/handover/bank deposit workflows and live runtime acceptance.

## Consolidated cash-control extension — GR7-03
- Migration `202611250051-gr07-cash-denomination-handover-deposits.sql` adds tenant-isolated denomination counts, sequential closed-source to open-target same-drawer handover records, and bank deposit record/match lifecycle.
- Added cash APIs for denomination count, drawer handover, bank deposit record/match and structured shift Z-report retrieval.
- GAP-112 advances OPEN → PARTIAL. Blind close, safe custody and full deposit evidence/variance workflow remain.
- GR-07 remains open for exchange replacement-sale atomicity, provider-specific refund/reconciliation, customer credit/accounting journals, pending tender reservation recovery, remaining cash controls and runtime acceptance.


## Increment GR7-04 — refund accounting and late-capture recovery
- Confirmed cash and trusted provider refunds now post a balanced, idempotent POS refund journal in the same database transaction as refund confirmation. Journal source identity is `pos_refund:<refundIntentId>`; revenue and output-tax reversal are allocated proportionally in integer minor units, with the cash/bank clearing account credited.
- Provider captures arriving after a bill/tender has been cancelled or otherwise closed are not silently accepted. They are recorded in `billing.payment_reconciliation_cases`, protected by tenant RLS and unique provider-event identity, and exposed through MFA-protected reconciliation review endpoints.
- GAP-107 and GAP-108 advanced from OPEN to PARTIAL. Customer credit-note balance integration, scheduled pending-payment expiry, full exchange atomicity, provider-specific APIs and release-runtime checks remain.


## Increment GR7-05 — pending POS payment expiry and recovery
- Checkout-created bill stock reservations now use `POS_PENDING_PAYMENT_TTL_MINUTES` (bounded to 1–120 minutes; default 15).
- A dedicated POS expiry worker cancels only fully unpaid pending bills after reservation expiry. It reuses the existing atomic cancellation path to release normal/batch stock and serial holds, mark pending tenders failed and cancel the bill.
- Generic inventory reservation expiry skips `reference_type='bill'`, preventing inventory expiry from releasing POS reservations while leaving the POS bill/tenders pending.
- Expired pending bills with any confirmed partial tender are not auto-cancelled. They are written to a tenant-isolated recovery queue and exposed through list and MFA-protected resolve/reject APIs.
- GAP-095 and GAP-108 remain PARTIAL: provider-side automated timeout/refund settlement and customer alerts remain.


## Increment GR7-06 — provider refund failure callback and retry evidence
- Added a signed provider failure callback at `POST /billing/refunds/payment-adapter/fail`, using the same raw-body HMAC authentication contract as provider refund confirmation.
- Provider failure events are appended to the existing immutable `billing.refund_events` ledger. Exact event replays are idempotent; reusing an event identity with a different refund, event type or payload hash is rejected.
- Failed refund intents now persist a bounded failure reason and failure timestamp, with a partial index for operational recovery queues.
- Retry is deliberately a new refund intent with a fresh idempotency key; the failed attempt remains immutable evidence. This increment does not call a provider SDK or automatically retry money movement.
- Migration: `202611250054-gr07-refund-provider-failure-recovery.sql`.
- GAP-102 remains PARTIAL: generic signed failure callback/recovery evidence is added; provider-specific refund APIs, automated retry/backoff, chargebacks and disputes remain. No gap status is promoted on source-only evidence.


## Increment GR7-07 — blind cash closure evidence
- Cash shift close now supports an explicit `blindClose` mode. A blind close requires a cashier-entered denomination breakdown; its sum must exactly match the independently submitted counted cash amount.
- Denomination lines must belong to the shift owner and a single cashier. Existing supervisor approval requirements for non-zero variance remain unchanged.
- Shift closure and immutable evidence insertion occur in the same tenant transaction. The evidence stores the final count, expected amount, variance, cashier identity, denomination snapshot and approval reference; failed evidence insertion rolls the close back.
- Shift reports expose the persisted closure evidence snapshot. Corrected over-escaped minor-unit regexes in denomination, handover and bank-deposit API/service validation, with positive/negative contract assertions.
- Migration: `202611250055-gr07-cash-blind-close-evidence.sql`.
- This is source-level implementation only; runtime PostgreSQL, RLS and cashier/supervisor E2E acceptance are still required. GAP-112 remains PARTIAL pending safe custody and runtime validation.


## Increment GR7-08 — exchange quote and settlement preview
- Added `POST /billing/exchanges/quote` to validate return quantities against the original bill and all previously posted adjustments before an exchange is accepted for cashier review.
- Replacement items are priced through the existing POS `quoteCheckout` pricing/tax path. Return value is allocated proportionally in integer minor units with half-up rounding; currency mismatch and duplicate lines are rejected.
- Response identifies customer-due, customer-refund or even settlement and returns the replacement tax/discount summary.
- This endpoint is explicitly a preview: it does not create a return adjustment, replacement bill, stock movement, tender, refund or receipt. The legacy return-adjustment endpoint rejects `type: exchange` rather than posting a return-only transaction as a completed exchange. Atomic exchange execution remains the next implementation boundary; GAP-101 remains PARTIAL.
- No gap status changed.

## Increment GR7-09 — safe custody dual-control intake
- A drawer `safe_drop` movement now creates a linked `cash.safe_custody_drops` intake record in the same tenant transaction. Replayed movement requests return the original custody-drop identity.
- Added receiver acknowledgement API `POST /cash/safe-custody-drops/:dropId/acknowledge`. A different user with `cash.variance.approve` must accept or reject the intake; the dropper cannot self-receive. Acceptance requires the received amount to exactly equal the dropped amount. Rejections preserve the amount physically counted and require a reason note.
- Added append-only decision event evidence and exposed safe-custody intake state in the shift Z report.
- Migration `202611250056-gr07-safe-custody-dual-control.sql` adds forced tenant RLS, a pending-intake index and immutable event records.
- Source-level increment only; PostgreSQL migration/RLS, API and cashier/receiver runtime acceptance remain outstanding. GAP-112 remains PARTIAL; no gap status promoted.


## P31 / GR7-10 — atomic exchange execution (in progress)
- The GR7-08 quote remains a preview only; `createAdjustment` intentionally rejects exchange type.
- Source review found that checkout and return adjustment currently create independent Sequelize transactions. Calling the two public functions sequentially is not atomic and is not an acceptable implementation.
- Required next engineering increment: extract transaction-aware internal primitives and execute return, replacement sale, stock/batch/serial movements, settlement and journal linkage in one shared transaction.
- GAP-101 remains PARTIAL. No status promotion until implementation and PostgreSQL runtime acceptance.


## GR7-10 / P32 — shared transaction preparation
- Delivered: `createAdjustment` now accepts an optional caller-owned Sequelize transaction. This allows its return-side approval, adjustment, serial and inventory mutations to join a larger tenant-scoped transaction. Existing route callers preserve their current behavior.
- Safety contract: the caller must pass an active transaction created by `withTenantTransaction` for the same tenant and owns commit/rollback. The adjustment primitive never commits a supplied transaction.
- Not delivered: transaction-aware checkout creation, combined exchange orchestrator, original tender allocation/settlement, exchange journal and receipt linkage, or PostgreSQL atomicity proof. Do not call return and checkout sequentially as a substitute.
- GAP-101 remains PARTIAL; no gap status promotion.

## GR7-10 / P33 — transaction-composable checkout posting
- `createCheckout` now accepts an optional caller-owned Sequelize transaction. All bill, line, tender, promotion redemption and stock issue/reservation writes in its posting block execute on that transaction when supplied.
- The checkout service does not commit or roll back a caller-owned transaction. Existing API callers remain backward-compatible and continue to use the service-owned tenant transaction.
- The preflight price/assortment reads still use their existing tenant-scoped read transactions; the atomic guarantee applies to the posting mutations. A higher-level exchange orchestrator must establish the tenant transaction and pass it to both return and checkout primitives.
- This is a composable posting primitive only. There is still no combined exchange endpoint, settlement tender/refund orchestration, journal, exchange receipt, or PostgreSQL rollback/concurrency/RLS acceptance.
- GAP-101 remains PARTIAL; no gap status promotion.


## GR7-10 / P34 — transaction-composable refund intent
- `createRefundIntent` now accepts a caller-owned tenant transaction. Refund intent insertion, original tender checks, adjustment/tender caps, cash shift checks and idempotency replay validation all use that transaction.
- The existing refund advisory lock is retained. The service does not commit or roll back a supplied transaction; standalone route callers retain the existing transaction behavior.
- This does not post/confirm a refund or make an exchange executable. Atomic exchange orchestration, settlement provider outbox, accounting journal, receipt linkage and runtime proof remain outstanding. GAP-101 remains PARTIAL.


## GR7-10 / P35 — atomic exchange database orchestration
- Added `createAtomicExchange`, composing return adjustment, replacement checkout and optional pending refund intent under one tenant transaction and an exchange advisory lock.
- The outer transaction owns commit/rollback. Existing child idempotency fingerprint checks are retained through derived child keys.
- No endpoint/UI, quote-to-post consistency check, exchange aggregate, confirmed refund settlement, exchange journal/receipt, or live PostgreSQL/RLS/rollback/concurrency proof. GAP-101 remains PARTIAL.


## GR7-10 / P36 — exchange API
- Added validated `POST /billing/exchanges`, with permission checks, same-store validation and authenticated supervisor identity; it invokes the shared-transaction orchestrator.
- Parent-level replay evidence, quote-to-post equivalence, due/refund/even tender reconciliation, exchange receipt and live integration/rollback/concurrency proof remain pending. GAP-101 remains PARTIAL.


## GR7-10 / P38 — net settlement and accounting linkage

- P38 reconciles the actual P37 ZIP baseline and completes the durable exchange aggregate source path using migration 057.
- Exchange credit is calculated as the lesser of returned and replacement values. Replacement bill tenders must equal only the net customer-due amount; even exchanges may have zero tenders. Residual refunds are pending intents allocated against a confirmed original tender.
- Added `billing.exchange_bill_credits` (migration 058), payment-confirmation integration, balanced exchange-return journal, replacement POS sale journal treatment for applied exchange credit, exchange refund liability settlement, and linked exchange receipt endpoint.
- Promotions and zero-value exchanges remain explicitly unsupported. Provider settlement remains asynchronous. GAP-101 remains PARTIAL until migrations 057/058 and PostgreSQL/RLS/rollback/concurrency/provider/E2E acceptance are completed.


### GR7-10 / P39 — provider callback replay integrity
- Payment and refund provider callbacks now verify exact persisted event identity before returning replay success. Identity includes owner record, provider reference, payload hash and event type.
- Reused provider event IDs with changed payload/owner fail closed. A new event ID against an already-confirmed payment/refund is surfaced as reconciliation-required rather than silently reported as a replay.
- Added shared callback identity contract and tests. This does not execute provider settlement or replace reconciliation operations.
- GAP-101 remains PARTIAL. Migrations 057/058 and runtime/provider/RLS/rollback/concurrency/E2E validation remain required before acceptance.


### GR7-10 / P40 — durable provider callback reconciliation

- Persist late payment and refund callback identities in `billing.provider_callback_reconciliation_cases` rather than returning an ephemeral reconciliation flag only.
- Added tenant-scoped queue listing/filtering and recent-MFA-protected resolution with mandatory operator notes and optional provider reference.
- Reconciliation review is deliberately separated from financial mutation: confirmed tender/refund state and existing journals are not silently changed by case resolution.
- Migration 059 adds forced tenant RLS and unique `(tenant_id, provider_code, provider_event_id)` identity.
- GAP-101 remains PARTIAL until migrations 057–059, PostgreSQL/RLS/rollback/concurrency, provider integration and end-to-end tests are executed successfully.

### GR7-10 / P41 — provider settlement statement reconciliation
- Added statement batch import and line-level reconciliation against confirmed provider tenders and refund intents. Exact reference, direction, amount and currency are required for a match.
- Unmatched, ambiguous, amount-mismatch and currency-mismatch lines are persisted as review evidence. Import is idempotent and tenant-RLS protected; it does not mutate financial records.
- Provider-native file/API adapters, payout fee/net settlement treatment, controlled correction journals and runtime database/provider/E2E acceptance remain next steps. GAP-101 remains PARTIAL.


## GR7-10 / P42 — provider statement adapters and net payout preview
- Added a strict normalized CSV adapter and Stripe balance-transaction CSV adapter. Both produce line-level preview evidence and calculate gross credits, refunds/debits, fees, fee tax and net payout in integer minor units. Stripe row net is validated against signed amount and fee; unsupported transaction types fail closed.
- Added a permission-protected preview endpoint. Preview is non-persistent and does not post journals or mutate confirmed tenders/refunds. Provider-native export fixtures, payout-to-bank verification, controlled correction posting and database/provider/E2E acceptance remain outstanding. GAP-101 remains PARTIAL; no gap status or counts promoted.

## GR7-10 / P43 — statement-to-finance payout reconciliation
- Added migration 061 to extend finance settlement batches with confirmed refund allocations and a net formula of gross captures less refunds, provider fees and fee tax. Settlement journals debit the verified bank account and fee/tax expense/credit while clearing only the net PSP receivable after refunds.
- Added a single tenant transaction that revalidates every matched tender/refund against current confirmed source state, allocates statement lines to finance settlement items, checks provider payout and operator-attested bank deposit amount against calculated net, posts the balanced journal and links the provider statement batch to the finance settlement batch.
- Reconciliation requires every statement line to be matched or covered by an immutable MFA-reviewed allocation resolution; the source must have exact amount/currency/provider and the original provider reference (or an evidence-backed resolution), a configured finance functional currency, an active bank asset account distinct from cash/processor clearing, open fiscal period and recent-MFA permission. Exact replay returns the existing finance batch; changed bank/payout evidence fails closed.
- GAP-101 remains PARTIAL pending applying migration 061 and running PostgreSQL/RLS/rollback/concurrency, full semantic typecheck, API/E2E and actual provider/bank-feed integration. Bank deposit reference is operator-attested, not independently fetched from a bank. No gap status/count is promoted.


## GR7-11 / P44 — governed refund retry and dispute recovery
- Failed refund attempts remain immutable. A governed retry creates a fresh pending refund intent against the same confirmed original tender and adjustment, with a unique idempotency key and bounded 15/30/60/120/240-minute backoff (five attempts maximum).
- Added tenant-RLS retry queue and due-job transition primitive; automated provider dispatch is intentionally not claimed.
- Added provider dispute case intake, exact provider dispute identity, source validation, lifecycle transitions and append-only evidence events.
- GAP-102 remains PARTIAL pending provider-specific external refund execution, automated worker dispatch, chargeback/dispute network integration and runtime verification.


## GR7-11 / P45 — provider refund dispatch
- Added configurable HTTPS provider dispatch contract and worker. Due retry jobs are promoted, claimed with skip-locked semantics, leased, and dispatched using a stable provider idempotency key. Provider acceptance is recorded as `submitted`; refund confirmation remains callback-driven.
- Ambiguous timeout/5xx/expired lease outcomes are held for reconciliation and are not automatically retried. Definitive rejection can be requeued with recent MFA and an operator note.
- GAP-102 remains PARTIAL pending native provider adapters, external dispute synchronization and runtime acceptance.


## P46 — register integrity audit
- Current retained master: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).
- Historical GR5-01 snapshot: 235 IDs (39 RESOLVED); GR7-03 records reconciliation to 194/31. The missing eight resolved row definitions are not present in P45, so no IDs are invented or silently restored. The reported 37 count has no supporting row-level snapshot in P45.
- No status change in P46. Recover the earlier 235-row register before attempting an ID-by-ID reconciliation of the historical resolved-count discrepancy.


## GR7-11 / P47 — provider dispute synchronization and evidence
- Added tenant-scoped provider dispute event identity and provider status evidence to the append-only dispute timeline.
- Added MFA-protected provider snapshot synchronization with explicit provider-to-domain status mapping and exact replay checks; transitions are rejected if they violate the dispute lifecycle.
- Added evidence-reference capture and a tenant-scoped dispute event timeline endpoint. This records references and notes only, not evidence files or provider submissions.
- P47 does not claim native provider webhooks, signature verification, provider API polling or live dispute synchronization. GAP-102 remains PARTIAL pending those integrations and database/API/E2E runtime acceptance.


## GR7-11 / P48 — signed provider dispute webhook ingestion
- Added `POST /billing/provider-disputes/webhook`, mounted before authenticated billing routes. It verifies `x-dispute-signature` as HMAC-SHA256 over exact raw request bytes using `REFUND_DISPUTE_WEBHOOK_SECRET`, with constant-time comparison and rate limiting.
- Signed event payload includes tenant ID, provider code, provider dispute ID, provider event ID, provider status and provider occurrence timestamp. Tenant/provider/dispute lookup is constrained and status changes use the existing transition graph.
- Migration 065 adds exact raw payload hash to append-only provider dispute events. Replay of an identical event is idempotent; same event ID with a changed payload/status/reference/time is rejected.
- GAP-102 remains PARTIAL pending provider-specific polling/SDK adapters, evidence storage/submission, deadline automation and runtime database/provider/E2E acceptance. No gap status promotion.


## GR7-11 / P49 — dispute evidence deadline alert queue
- Added migration `202611250066-gr07-refund-dispute-deadline-alerts.sql` for tenant-forced-RLS deadline alerts and threshold uniqueness.
- Added `billing:refund-dispute-deadline-alert-worker`, scanning active tenants and generating idempotent alerts at 72-hour, 24-hour and overdue thresholds for disputes awaiting evidence.
- Added alert inbox and MFA-protected acknowledgement APIs. Acknowledgements are recorded in the append-only dispute event timeline.
- P49 delivers an in-app durable alert queue only; it does not send external notifications or submit evidence to provider APIs. GAP-102 remains PARTIAL pending native provider integrations, evidence storage/submission, external notifications and runtime acceptance.


## P50 — Dispute deadline notification delivery
- Connect generated deadline alerts to the tenant notification outbox with idempotent per-recipient enqueue.
- Delivery/provider configuration and runtime acceptance remain separate release gates; GAP-102 stays PARTIAL.


## GR7-11 / P51 — dispute deadline notification dispatch
- Extended the shared notification worker to deliver configured email and SMS outbox channels using separate provider endpoints and credentials.
- Unconfigured channels remain pending and are not claimed. Provider HTTP acceptance is not treated as final recipient delivery.
- GAP-102 remains PARTIAL pending provider-native dispute polling, binary evidence storage, native evidence submission and runtime acceptance.

## P52 — GAP-102 provider polling and evidence storage
- Add configurable polling adapters for active refund disputes and route snapshots through the existing idempotent tenant-scoped state machine.
- Add secure evidence upload through a separately deployed HTTPS object-storage gateway; persist append-only tenant-scoped evidence metadata only.
- Keep GAP-102 PARTIAL until provider-native integrations, gateway deployment, evidence submission and runtime acceptance are verified.


## P53 — Provider evidence submission orchestration
- Add normalized, configurable provider evidence-submission integration using short-lived storage download URLs, stable idempotency, durable acknowledgement tracking and explicit unknown-outcome handling.
- Keep GAP-102 PARTIAL until each configured provider contract, storage gateway, PostgreSQL/RLS and end-to-end delivery are verified in a deployed environment.


## P54 — Evidence submission reconciliation
- Reconcile ambiguous evidence submissions using provider status lookup, without resending.
- Preserve provider submission identity and append-only event evidence.
- GAP-102 remains PARTIAL pending provider certification and runtime acceptance.


## P55 — GAP-102 delivery callback increment
- Email and SMS delivery callbacks now share a channel-bound HMAC contract with replay-conflict detection and stale-event protection. GAP-102 remains PARTIAL pending provider certification and runtime acceptance.


## P56 — GAP-102 refund dispatch reconciliation
- Added a GET-only provider status lookup for ambiguous retry dispatches. It is bound to the original idempotency key and does not resend or financially confirm a refund. GAP-102 remains PARTIAL pending provider-native certification and runtime acceptance.


## P57 — refund callback and retry-job synchronization
- Synchronize successful and failed provider refund callbacks with their linked retry job atomically in the existing tenant transaction.
- Persist append-only callback outcomes in retry dispatch history, deduplicate exact callback replays, and allow exact replay to repair pre-P57 job state.
- Preserve cancelled retry jobs against late callback reopening; prevent stale worker completion from overwriting callback outcomes; retain financial confirmation/journal authority in the existing refund callback path.
- GAP-102 remains PARTIAL until provider-specific certification and full database/provider/API end-to-end runtime acceptance.


## P58 — GR7-11 refund retry lifecycle consistency
- Requeue is now permitted only for a `dispatch_failed` job with a still-pending child refund intent. The service locks/rechecks the refund intent before locking/mutating the retry job, preserving callback lock ordering.
- The worker cancels ready jobs whose child refund intent is no longer pending, appends a durable cancellation event, and claims only pending intents for provider dispatch.
- GAP-102 remains PARTIAL pending provider-specific certification and live PostgreSQL/RLS/concurrency/API/E2E acceptance.


## P59 — refund recovery reconciliation hardening
- Recheck refund-intent and retry-job state after provider status lookup under the same intent-first lock order used by callbacks.
- Reject stale reconciliation snapshots and preserve conflicting provider-reference evidence for manual review; never apply last-write-wins to provider identity.
- Make authenticated callbacks fail closed when they carry a provider reference inconsistent with the linked retry job.
- GAP-102 remains PARTIAL pending provider-specific certification and live PostgreSQL/RLS/concurrency/API/E2E acceptance.


## P60 — GR-07 closure assessment
- Recounted the master register from unique row IDs and audited every row explicitly assigned to GR-07.
- Nine GR-07 rows remain PARTIAL: GAP-090, GAP-094, GAP-095, GAP-100, GAP-102, GAP-105, GAP-107, GAP-108 and GAP-112.
- GAP-102 source-level refund recovery work from P44–P59 is documented, but native provider certification, deployed evidence-storage/provider acceptance and PostgreSQL/RLS/concurrency/API/E2E runtime validation remain.
- GR-07 is not closed; no gap statuses or counts were promoted in P60.
- Detailed assessment: `docs/phase-details/P60-GR7-CLOSURE-ASSESSMENT.md`.


## P61 — GAP-090 exchange integrity and settlement recovery
- Added a final in-transaction assertion that exactly one applied exchange-credit ledger row is linked to the exchange aggregate with the expected amount and currency. Any mismatch aborts the composed exchange transaction.
- Exchange receipt now projects current replacement tender state, open payment reconciliation cases, linked refund retry status and provider-reference conflict evidence into a read-only settlement recovery status.
- Contract coverage added for even/customer-due/customer-refund outcomes and missing/mismatched credit linkage.
- No provider dispatch or external settlement is claimed. GAP-090 remains PARTIAL pending PostgreSQL transaction/RLS/concurrency and deployed provider/runtime acceptance.
- Detailed record: `docs/phase-details/P61-GR7-EXCHANGE-SETTLEMENT-RECOVERY.md`.


## P62 — GAP-094 partially paid pending-bill recovery
- Added `POST /billing/pending-payment-recovery/:caseId/resume`, protected by recent MFA and `billing.payment.reconcile`.
- The operation verifies the bill remains partially paid and pending, confirmed tenders plus exchange credits match the paid ledger, no provider reconciliation case is open, and every active reservation has expired.
- In one tenant-scoped transaction it releases expired stock, batch and serial reservations, appends release movements, re-reserves all bill lines using the existing FEFO/batch/serial-aware helper with a case-specific idempotency scope, then resolves the recovery case.
- The bill remains pending payment; no payment is fabricated and no stock issue occurs until normal payment confirmation posts the bill.
- GAP-094 remains PARTIAL pending provider-specific refund integrations and PostgreSQL/runtime acceptance.
- Detailed record: `docs/phase-details/P62-GR7-PARTIAL-PAYMENT-RECOVERY.md`.


## P63 — refund callback provider-reference integrity
- Both authenticated refund callback paths now lock and compare the refund intent's existing provider reference before processing a callback. A conflicting non-empty reference is rejected before event/status/journal/retry mutations.
- Callback updates preserve an existing provider reference when the incoming callback omits it (`COALESCE`); existing pending-only transitions, replay identity and atomic retry-job synchronization remain in force.
- GAP-102 remains PARTIAL pending provider-specific certification and deployed PostgreSQL/provider/API E2E acceptance. No status/count promotion.


## P64 — GAP-102 retry-worker reference safety
- Worker completion follows intent-first then retry-job row locking, consistent with callback/reconciliation paths.
- Conflicting non-empty provider references force `outcome_unknown` and append-only manual-review evidence; omitted references cannot erase existing provider evidence.
- GAP-102 remains PARTIAL pending native provider certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance.


## P69 — GR-07 GAP-102 refund retry event history (2026-11-26)
- Add read-only per-job retry event history with tenant permission enforcement and tenant ownership verification.
- Return the latest 200 events in chronological order with safe summaries, event category, timestamp, HTTP status and provider reference. Exclude raw detail and provider payload/error text.
- Preserve existing append-only event storage, RLS and financial confirmation boundaries. GAP-102 remains PARTIAL pending deployed provider/database/API acceptance.


## P70 — Refund retry tenant-operator workspace
- Connect the existing refund retry list and event-history APIs to the Superadmin app as a read-only operations view.
- Expose status, attempts/remaining/exhaustion, recovery guidance, latest event and safe chronological event details.
- Do not create duplicate refund mutation controls; retain API-side tenant authorization and permission checks.
- GAP-102 remains PARTIAL pending provider certification and deployed runtime/API acceptance.


### P72 — Refund retry operator outcome handling
- Improve operator-safe error/result explanations for exhausted, stale, terminal, ambiguous and provider-unavailable retry states.
- Refresh retry list and append-only event history after action attempts while retaining selected job context.
- Preserve provider acceptance vs financial confirmation separation; do not add new mutation endpoints.
- GAP-102 remains PARTIAL until provider certification and deployed runtime acceptance are evidenced.


## P73 — Refund provider adapter configuration hardening
- Parse only plain-object provider configuration; reject reserved prototype-sensitive provider names and unknown fields.
- Require HTTPS for remote dispatch/status URLs, allow HTTP only for explicit loopback development hosts, reject URL credentials/fragments and normalize both endpoints.
- Validate bearer-token shape/length and numeric bounded timeouts; do not silently coerce numeric strings.
- Add secret-safe startup diagnostics and warn when no provider adapter is configured.
- Add configuration contract coverage. GAP-102 remains PARTIAL until provider-native certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance.


## P74 — GR7-11 refund provider adapter conformance
- Normalize and bound dispatch and reconciliation provider JSON responses (8 KiB maximum), require JSON object payloads, and validate provider-reference shape without truncation.
- Validate dispatch request identifiers, positive minor-unit amount and currency before network access; retain non-2xx and ambiguous-outcome safeguards.
- GAP-102 remains PARTIAL pending native provider certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance.


## P75 — Provider capability profiles and normalized status mapping
- Added validated provider capability profiles and explicit aliases for normalized provider outcomes; unknown statuses remain unknown and cannot be inferred as success or rejection.
- Reused the same bounded refund-intent/idempotency identity contract for dispatch and read-only status lookup.
- Added deterministic fixtures for canonical and unknown statuses, malformed profiles and idempotency identity validation.
- GAP-102 remains PARTIAL pending provider-native contract certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance.


## P76 — Provider-specific refund adapter capabilities
- Configure dispatch and status lookup independently for each provider.
- Bind capability profiles and status aliases to the configured provider code.
- Enforce endpoint/capability/provider-code checks before provider network calls.
- Preserve unknown statuses as ambiguous; never infer financial confirmation.
- GAP-102 remains PARTIAL until native provider certification and deployed runtime acceptance.


## P77 — GAP-102 provider outcome classification and closure evidence (2026-11-26)
- Corrected the dispatch outcome contract so generic HTTP 408, 409, 425, 429 and 5xx responses are ambiguous (`outcome_unknown`), not definitive failures. This prevents unsafe operator requeue when the provider may already have accepted the idempotent refund.
- Deterministic 4xx rejections remain `dispatch_failed`; 2xx responses require a valid provider reference and map to `submitted`, never financial confirmation.
- Added strict provider-code and original-provider-reference request validation.
- Added `npm run test:refund-provider-contract`, a dependency-free probe that compiles the actual TypeScript adapter and lifecycle contracts and runs 84 assertions.
- GAP-102 source-level generic adapter/retry safety is further hardened, but the gap cannot be marked RESOLVED until a named provider's native contract/sandbox, deployed PostgreSQL forced-RLS/rollback/concurrency, live worker/API callback flow, and end-to-end financial journal evidence are executed. These are explicit external acceptance gates, not source-only tasks.

## P78 — GAP-102 evidence storage gateway response hardening (2026-11-26)
- Added a shared streamed bounded JSON reader for storage upload and presigned-download responses; enforces JSON object payloads, byte limits, strict UTF-8 and fail-closed parsing.
- Validates exact tenant/dispute object-key prefix, rejects traversal and encoded separators, and requires exact SHA-256/byte-size metadata before evidence metadata is persisted.
- Presigned download URLs must use HTTPS and the exact configured storage origin, with no embedded credentials/fragments and a bounded expiry.
- Dependency-free storage contract probe PASS (15/15); strict standalone TypeScript compile and changed-file syntax checks PASS. Vitest/full build and live PostgreSQL/RLS/storage/provider/E2E acceptance were not run.
- GAP-102 remains PARTIAL; no register status/count promotion.

## P79 — Provider dispute evidence submission hardening (2026-11-26)
- Validate per-provider evidence submission adapter configuration and normalized accepted/rejected/pending/not-found aliases.
- Use bounded streamed JSON-object parsing for provider submission and reconciliation responses; accept submission only with explicit accepted status and a valid provider reference.
- Keep HTTP 408/409/425/429, 5xx, malformed/missing/future statuses and unreadable responses ambiguous; do not permit automatic resend without provider reconciliation.
- Persist pending provider submissions for reconciliation, validate returned submission identity, sanitize provider reason text, and enforce the existing 10-attempt database ceiling.
- Dependency-free evidence-submission probe PASS (22/22), storage probe PASS (15/15), strict pure-contract TypeScript compile PASS. GAP-102 remains PARTIAL pending named provider sandbox/native SDK and deployed PostgreSQL/RLS/concurrency/API/storage/E2E acceptance.

## P80 — Local provider HTTP integration harness
- Exercise the actual refund provider adapter and dispute evidence provider HTTP client against deterministic loopback HTTP fixtures, including accepted, rejected, pending, ambiguous, malformed, oversized and identity-conflict cases.
- Extract evidence provider HTTP transport from the database-backed service so HTTP request/response contracts can be integration-tested independently while preserving transactional tenant-scoped persistence in the service.
- Add repeatable dependency-free test command; keep named provider certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance as separate gates.
- GAP-102 remains PARTIAL until the external acceptance gates pass.


## P81 — PostgreSQL refund/dispute acceptance harness (2026-11-26)
- Added a disposable PostgreSQL 16/PostGIS integration compose profile with separate migration/admin and non-superuser application roles.
- Added `npm run db:migrate` to execute the repository's ordered, advisory-lock/checksum-protected migration runner against the isolated database.
- Added `npm run test:refund-dispute-postgres-integration`, requiring two seeded tenant UUIDs and a `DATABASE_URL` that must not be superuser or `BYPASSRLS`.
- Integration assertions cover forced RLS and tenant policies across refund retry/dispute/evidence tables, cross-tenant visibility and writes, tenant-composite dispute references, append-only evidence submission events, atomic rollback, concurrent same-evidence idempotency and the persisted 10-attempt evidence-submission ceiling.
- The environment used to author P81 has no Docker daemon, PostgreSQL server/client or installed API dependencies. The database-backed suite is implemented but NOT executed here; run it in the isolated compose environment before claiming database acceptance.
- GAP-102 remains PARTIAL pending actual PostgreSQL suite execution, worker/callback concurrency and rollback acceptance, named provider sandbox/native SDK certification, deployed storage gateway and full refund journal/E2E verification.

## P82 — GR-07 GAP-102 dispute operator functionality (2026-11-26)
- Added the Superadmin dispute workspace for tenant-scoped dispute registration/listing, status transitions, verified provider snapshot synchronization, deadline-alert acknowledgement, secure evidence upload/download, provider evidence submission/reconciliation and dispute event history.
- Added tenant/dispute/evidence-scoped evidence metadata and short-lived download URL APIs; raw object keys are not exposed. Download authorization re-resolves the evidence row within the active tenant and dispute before creating the storage URL.
- Fixed incomplete tenant-owner RBAC grants for GR-07 refund retry, dispute management/sync, evidence attachment/upload and deadline permissions. Binary upload now uses its dedicated `billing.refund.dispute.evidence.upload` permission.
- Added dependency-free UI contract tests for evidence size/type validation, reconciliation eligibility and evidence submission eligibility.
- GAP-102 remains PARTIAL only for deferred final local/deployed acceptance: PostgreSQL forced-RLS/rollback/concurrency, live storage gateway, named provider sandbox/native SDK, callback delivery and full refund/dispute financial E2E. Per user's instruction, these local validation items remain low priority until the implementation phases are complete.

## P83 — Evidence submission lifecycle history
- Add tenant/dispute/submission-scoped read-only event history with bounded pagination and safe event projection.
- Record controlled retry starts, pre-dispatch failures, reconciliation starts/failures and provider outcomes in the append-only event ledger.
- Correctly distinguish pre-dispatch preparation failure (safe to retry) from ambiguous post-dispatch outcome (must reconcile).
- Surface per-submission history in Superadmin and refresh it after operator actions.
- GAP-102 remains PARTIAL pending final local/deployed database, storage, provider and financial E2E acceptance; per user instruction these checks remain low priority until implementation phases are complete.


## P114 — Automatic on-call shift handover
- Automatically transfer eligible unresolved alert workflows at shift expiry to the next active and authorized primary/backup operator for the same team role.
- Preserve explicit manual assignments, resolved alerts and workflows assigned to unrelated roles.
- Retain immutable idempotent handover and uncovered-handover events; expose operational history and MFA-protected recovery.
- Do not dispatch or retry customer notifications. PostgreSQL/RLS/concurrency/DST/browser/E2E acceptance remains in the final validation window.

## P119 — Concurrent on-call capacity assignment protection (2026-11-26)
- Both shift handover and acknowledgement-timeout re-escalation acquire the same transaction-scoped PostgreSQL advisory lock keyed by tenant/team before aggregate workload reads and capacity selection.
- Existing row locks, `SKIP LOCKED`, manual-assignment protection, permissions and deterministic capacity selection remain intact.
- Source integration 10/10 PASS. Live PostgreSQL lock probe and multi-worker stress are deferred to final local validation. GAP-108 remains PARTIAL; global gap counts unchanged.


## P120 — Worker recovery and operational resilience
- Implement shared bounded tenant-transaction retries for both on-call workers; rollback failed attempts, release connections and retry only transient PostgreSQL errors on fresh transactions.
- Bound lock/statement/idle transaction waits and keep metrics accurate across retries.
- Final local acceptance: live PostgreSQL fault injection, multi-worker stress, forced-RLS/cross-tenant and supervisor/browser E2E.


## GR7-08 — P121 PostgreSQL fault-injection acceptance harness
- Added an opt-in dedicated-database PostgreSQL advisory-lock fault probe to produce and recover from a real `55P03` lock timeout through the P120 transaction retry wrapper. Source contract and regression verifier added. The live probe is intentionally not run without an explicitly supplied disposable test database. Real deadlock, connection termination, RLS, cross-tenant, seeded worker stress and E2E remain final acceptance gates. No gap status promotion.


## GR7-09 — P122 PostgreSQL deadlock, serialization and connection-loss recovery harness
- Added opt-in real PostgreSQL scenarios for `40P01`, `40001` and worker backend termination, asserting fresh-connection recovery through the P120 shared transaction wrapper. Uses only advisory locks and an isolated temporary schema. Source checks pass; live DB, seeded worker stress, forced-RLS/cross-tenant, process restart and full E2E remain final acceptance gates. No gap status promotion.

## GR7-10 — P123 Multi-worker assignment and tenant-isolation acceptance harness
- Add an explicitly opt-in PostgreSQL harness using a dedicated `P123_TEST_DATABASE_URL`; reject superuser and BYPASSRLS roles.
- Exercise FORCE RLS read/write isolation, production tenant/team advisory-lock serialization, concurrent capacity enforcement, independent tenant lock scopes, worker transaction rollback and manual assignment protection.
- Source contract and regression verifier pass. Execute the harness only against a disposable test database; process-supervisor restart and full operator/browser E2E remain final acceptance gates. No gap status promotion.

## GR7-11 — P124 graceful on-call worker lifecycle
- Added a shared lifecycle coordinator for SIGTERM/SIGINT, idempotent pool shutdown, structured lifecycle events and slow-drain warnings.
- Both automatic handover and acknowledgement-timeout workers now stop claiming new tenant batches after a shutdown signal, finish the active tenant transaction, and close the pool in `finally`.
- Added an executable lifecycle contract, P114–P123 regression verifier and operator runbook. Live process-supervisor restart and deployed scheduler acceptance remain final local validation items. No gap status promotion.


## P125 — on-call worker operational observability
- Added process-local structured telemetry for both handover workers, including run IDs, batch durations, retry/exhaustion events, aggregate counters and a process-local last-successful-run projection.
- Sensitive tenant/operator identifiers, SQL and raw error messages are excluded from telemetry.
- Persistent monitoring history/API/dashboard and deployed log/supervisor acceptance remain follow-up work. No gap status promotion.

## P126 — Persistent on-call worker execution history and Superadmin monitoring
- Persist worker runs, tenant-scoped batches and retry events with forced RLS on tenant detail tables; expose permission-protected history and Superadmin monitoring.
- Live PostgreSQL/RLS, deployed worker writes, full build and browser E2E remain final acceptance.

## P127 — Worker heartbeat and operational health
- Persist start/periodic/final heartbeats and last successful run for both on-call workers.
- Classify health as healthy, delayed, stale, failed or unknown using bounded configurable thresholds.
- Run scheduled monitor reconciliation independently of dashboard visits; persist de-duplicated findings and automatically resolve them after recovery.
- Provide read-protected health API and MFA-protected/audited finding acknowledgement in Superadmin.
- Final acceptance requires migration 099 apply/rollback, live health-state transition and concurrency tests, scheduler operation, API authorization/MFA/audit, dependency-backed builds and browser E2E.

## P129 — GR-07 incident escalation policies, ownership and operational analytics
- Add severity-specific warning/critical acknowledgement SLAs, escalation intervals, escalation caps, repeat-incident cooldown and configurable primary/backup/additional platform responders.
- Persist append-only before/after policy history; protect policy changes with recent MFA, platform permission, active-user validation and platform audit.
- Auto-assign the primary responder when an incident opens; transfer ownership through the configured responder ladder on bounded `FOR UPDATE SKIP LOCKED` escalation. Suppress repeated incidents during cooldown and retain suppression evidence.
- Add incident ageing, acknowledgement/resolution performance analytics, status/severity/worker filters, pagination and Superadmin policy configuration.
- P129 source contract 14/14 and source integration 6/6 PASS. PostgreSQL migration, live escalation concurrency, authorization/audit, full builds and browser E2E remain final local acceptance; GAP-108 remains PARTIAL and global gap counts do not change.

## P144 — Cycle reconciliation policy governance and repair approval
- Version the scheduler policy and retain immutable approval evidence for each apply request.
- Bind approval to a successful dry-run run ID, stable findings fingerprint, expected repair count and policy version; default to distinct requester/approver identities.
- Invalidate approvals on policy change, expiry or findings drift. Scheduler and worker independently verify the approved snapshot before committing repairs.
- Superadmin policy and approval workflow is MFA- and permission-protected. Apply remains disabled by default and the environment gate remains false by default.
- Live PostgreSQL/API/scheduler/build/browser acceptance remains deferred; no global gap promotion.
