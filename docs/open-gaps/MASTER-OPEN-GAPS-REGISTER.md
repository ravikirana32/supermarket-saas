## P774 — Delhivery exchange replacement cancellation and NDR lifecycle
- Implemented exchange-aware cancellation history and safe replay handling for existing Delhivery shipment cancellation operations.
- Completed the Delhivery NDR action and provider-result APIs already referenced by the delivery router: reattempt, edit details, defer delivery, persisted provider action IDs, exact waybill outcome correlation and exchange fulfilment event history. Unknown post-submit outcomes remain manual-review states; no blind retry.
- Store Admin shipment list distinguishes exchange replacement fulfilments. Added focused P774 source-contract coverage and an API package script. Tests are authored, not executed; runtime/build/database/provider/browser/device acceptance remains owner-deferred. No gap status promotion.

## P773 — Delhivery exchange replacement tracking convergence
- Extended the existing Store Admin carrier tracking refresh path to load the exchange replacement fulfilment identity and persist Delhivery scan history directly to the exchange fulfilment event stream. This makes carrier scans visible to the existing replacement-order history consumers instead of sending exchange-only shipments through the delivery-only webhook resolver.
- Scan history writes are tenant/fulfilment/tracking scoped and suppress exact repeated status/note observations. The carrier shipment provider status and tracking code are refreshed while in-flight NDR, pickup and cancellation operation states are protected from stale tracking overwrites.
- Added a focused P773 source-contract suite. Tests are authored but not executed. TypeScript build, API integration, PostgreSQL/RLS, event replay/concurrency and Store Admin/customer mobile browser/device acceptance remain owner-deferred. No GAP status is promoted from source-only evidence.


### P288 payment failure and retry webhook closeout
- Added signed Razorpay payment.failed handling. It resolves the exact parent payment attempt by provider order ID and verifies amount, INR currency and payment ID before recording a payment-level failure event. It does not mark the Razorpay Order-level attempt terminal.
- Exact repeated failure callbacks are idempotent. A failure after capture or conflicting payment identity is recorded for operator attention without downgrading the captured attempt; later payment attempts on the same order remain eligible for capture.
- Customers retry against the same Razorpay Order and local idempotency key. A later payment.captured event for a new payment entity on that order remains eligible to settle the parent and child orders.
- Added payment.failed to the supported webhook envelope, focused policy coverage and the Razorpay setup/acceptance checklist. Tests are authored but not executed; provider sandbox acceptance remains pending.

## Section D P288–P290 consolidated source closeout — 2026-12-03
- P288 source hardening added exact seller-transfer identity correlation across capture, webhook and polling; stale/contradictory transfer terminal-state protection; provider-verified cumulative reversal persistence; exact refund polling identity checks; definitive failed-transfer handling for customer refunds; and safe retry on the same Razorpay Order after failed payment events.
- Payment.failed events are recorded without closing the Razorpay order, so payment retries continue against the same provider order and do not create a second parent payment attempt.
- P289 dispatch and P290 carrier/driver source capabilities are retained; P290 source includes OTP/POD, carrier unknown-outcome recovery, webhook signature/envelope validation, GPS offline replay and duplicate suppression.
- Focused regression tests and acceptance instructions are added. They are authored but not executed. Local build/typecheck, database migration/RLS/concurrency, Razorpay/SMS/carrier sandbox, real-device and browser/mobile E2E remain acceptance gates.
- This is not a global gap-count recalculation. No GAP ID is marked RESOLVED solely from source changes; retain existing OPEN/PARTIAL classifications until their own evidence requirements are satisfied. Section D acceptance remains NOT VERIFIED; P291/Section E remains gated.

## Current Section D acceptance status — 2026-12-03
- **Active scope:** P288–P290 only. P291 and Section E have NOT started and remain blocked until the acceptance matrix in `docs/runbooks/P288-P290-acceptance-matrix.md` is completed with evidence.
- **P288 source:** Razorpay Route parent-order checkout, seller Linked Account allocation snapshots, commission, signed capture/refund/transfer webhook handling, parent refund-case correlation, seller transfer reversal ledger, reconciliation and customer marketplace discovery/cart/order/cancellation flows are present in source. Seller approval remains mandatory before platform refund execution.
- **P289 source:** operator-controlled dispatch board, workload-aware driver ordering, route preview and manual assignment/reassignment are delivered. Traffic-aware routing and shift-calendar automation are future enhancements, not evidence of provider/device acceptance.
- **P290 source:** recipient OTP/POD, carrier booking/tracking/label adapter, unknown-outcome reconciliation, normalized signed carrier webhooks, background/offline GPS buffering and duplicate-event protection are present in source.
- Earlier interim notes below that describe later-delivered capabilities as still-open source gaps are historical snapshots. Later closeout addenda supersede them. Provider, database, runtime and device acceptance remains NOT VERIFIED.
- Razorpay webhook subscriptions must include `payment.captured`, `refund.processed`, `refund.failed`, `transfer.processed`, `transfer.failed` and `transfer.reversed`.
- The cumulative transfer-reversal accounting correction and focused regression tests are committed; the tests have not been executed.
- No P288/P289/P290 phase is production-certified. Do not start P291 or Section E until every applicable acceptance gate has evidence.

## P288/P290 remediation update (2026-12-03)
- Implemented in source: OTP-secured POD with digest-only challenge storage, expiry, attempt lockout, single-use verification; driver background-location task and permission/foreground-service flow.
- External configuration: DELIVERY_OTP_SMS_ADAPTER_JSON and DELIVERY_OTP_HASH_SECRET. Mobile OS/device acceptance and all local build/database/provider tests remain deferred.
- Added durable parent refund case and child cancellation-request correlation. Still OPEN: aggregated/atomic parent refund orchestration and one aggregated PSP charge with provider split settlement. Existing store-owned refund workflows and per-child payment sessions remain in place.

## P277 implementation update — Subscription refund failure recovery (2026-11-29)
- Added signed provider failure callback handling for subscription refunds, machine-readable failure codes, failed timestamps and immutable audit history. Failed attempts release their reserved credit-note amount so an operator can create a subsequent payment attempt on the same Razorpay Order.
- Refund callback replay protection now binds provider event ID + payload hash + refund attempt entity. Exact duplicate delivery is idempotent; payload/entity collisions and conflicting terminal states are rejected. Finance invoice details expose provider, reference, failure code and callback timestamps; Superadmin shows refund status and failure details.
- GAP-225 remains PARTIAL: refund failure recovery is source-implemented, while live provider transport/credentials, statutory filing, e-invoice cancellation and tax/legal sign-off remain. GAP-226 remains OPEN pending local/runtime/DB/browser validation. Register counts unchanged: 197 IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding.
- Typecheck/build, migration/rollback, provider sandbox, concurrent webhook replay and refund retry acceptance were not run. GitHub Actions remain manually disabled.

## P276 implementation update — Mid-cycle subscription plan proration (2026-11-29)
- Added auditable plan-change records and invoice classification for subscription vs proration invoices. Immediate upgrades create a GST-calculated, balanced proration invoice; the plan is applied only after the signed payment callback succeeds.
- Immediate downgrades create proportional GST-aware credit notes against the paid current-period invoice, post refund-payable ledger entries and apply the lower plan. If the period is unpaid or a renewal invoice is already issued, the change is scheduled after that committed period.
- Scheduled plan changes are applied before the next renewal invoice by the P275 billing worker; cancellation intent cancels scheduled changes. Idempotency, per-subscription pending-change exclusion, tenant invoice visibility and history reporting are included. Hosted checkout initiation and actual refund-provider settlement remain pending.
- GAP-221 remains PARTIAL pending runtime/payment-provider and statutory acceptance; GAP-222/227 remain PARTIAL pending scheduler and email-provider validation. Classified register remains 197 IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding.
- Validation not run: typecheck/build, migration/rollback, concurrent plan changes, invoice payment, downgrade credit-note settlement, scheduler application and browser acceptance. GitHub Actions remain manually disabled.

## P275 implementation update — Subscription renewal and dunning automation (2026-11-29)
- Added tenant subscription billing preferences for auto-renew, renewal notice window and grace-period duration. Disabling auto-renew schedules period-end cancellation; already-issued renewal invoices remain payable.
- Added an idempotent scheduler worker that creates renewal invoices for the next monthly/yearly period using P274 server-calculated GST, queues renewal reminders and action-required notices, progresses overdue invoices through past-due/grace/suspension, expires trials, handles period-end cancellation and suspends tenants only when no recoverable subscription remains.
- Confirmed subscription payment now advances the exact subscription period end, preserves an explicitly requested period-end cancellation, and queues a reactivation notice for past-due/suspended tenants. Transactional notices are written to the existing notification outbox for tenant-owner email delivery; immutable billing event history and platform operations dashboard are added.
- P274 carryover hardening: corrected tenant GST state-code validation to numeric Indian state codes and added credit-note idempotency replay/payload conflict protection.
- GAP-227 advances OPEN → PARTIAL. GAP-221 and GAP-222 remain PARTIAL because mid-cycle proration, provider delivery and runtime acceptance remain outstanding. Current classified register: 197 IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding.
- Typecheck/build, migrations/rollback, worker scheduling, notification-provider delivery, payment recovery and browser acceptance were not run; GitHub Actions remain manually disabled.

## P274 implementation update — Platform finance ledger and GST workflow (2026-11-29)
- Added a platform-owned chart of accounts, immutable double-entry journal headers/lines, database-level deferred balance enforcement and source-idempotent invoice, payment, credit-note and refund-settlement postings. These records are separate from tenant/store finance ledgers.
- Subscription invoice creation now requires a platform finance configuration, effective-dated SAC tax rule and tenant billing profile. The transaction snapshots seller/buyer GST identity, numeric place-of-supply state, taxable base, CGST/SGST/IGST split and source rule; GST is calculated server-side; an optional caller tax assertion must match exactly or the invoice transaction fails.
- Credit notes allocate tax components cumulatively to avoid rounding drift. Paid-invoice credits create refund-payable liability; provider-confirmed refund settlement clears that liability through the payment-clearing account. Provider webhook signatures and event idempotency protect payment/refund/e-invoice callbacks.
- Added platform finance configuration and tenant billing profile APIs, ledger/trial-balance and GST/GSTR-1 detail reports, invoice/credit/refund views, and an IRP/GSP e-invoice request queue with signed success/failure callbacks. GST rates are configured with effective dates and authoritative source references; no statutory rate is guessed.
- GAP-225 advances OPEN → PARTIAL. Live IRP/GSP transport/credentials, statutory return filing, e-invoice cancellation and legal/tax review remain external acceptance items. Current classified register: 197 IDs — 66 OPEN, 97 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-226 runtime validation remains OPEN.
- Migration and rollback, source contracts and superadmin UI are committed. Typecheck/build, PostgreSQL migration/rollback and deferred balance trigger, tenant isolation, concurrent idempotency, provider sandbox and browser acceptance were not run; GitHub Actions remain manually disabled.

## P212 implementation update — GR-07 provider runtime gate integration (2026-11-28)
- P212 wires fail-closed P211 governance into refund-dispute evidence provider submission and reconciliation. Gate callbacks are mandatory; denied/missing authorization prevents outbound fetch.
- Provider, emergency-control (including pending approval) and break-glass grant rows remain share-locked for the duration of external provider I/O. Registered endpoint origin is checked and operation result/duration/sanitized error is stored in append-only, forced-RLS history.
- Tests/verifier authored but not executed. PostgreSQL lock/RLS behavior, TypeScript build and real provider sandbox remain runtime acceptance gates. No GAP status promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P211 implementation update — GR-07 provider gate enforcement and governance automation (2026-11-28)
- P211 adds a fail-closed provider operation policy, tenant-scoped authorization API, exact break-glass override and append-only access evidence. A governed evidence-object wrapper authorizes PUT/HEAD/version-delete; production adapter wiring still requires explicit acceptance evidence.
- A scheduled tenant worker evaluates SLA clocks, idempotently queues notices, expires emergency controls and break-glass grants with append-only events, and optionally delivers through HTTPS webhook with bounded retries, durable leases and receipts.
- Tests and source verifier are authored but not executed. Migration/RLS, API build, adapter wiring, worker concurrency/restart, webhook delivery and break-glass consumer E2E remain runtime gates. No GAP status is promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P143 implementation update — GR-07 cycle integrity monitoring and automated reconciliation operations (2026-11-26)
- P143 registers the P142 cycle reconciler as a scheduled worker with PostgreSQL advisory locking, a database-time cadence guard, durable run/health history, stale-run recovery, and append-only operational/policy audit. Safe defaults are dry-run, apply disabled, 15-minute cadence and 60-minute stale threshold. Apply requires policy mode, policy approval and an explicit environment gate.
- Superadmin exposes policy, recent runs, last successful run and an MFA/permission-protected manual dry-run queue. The web process does not execute the database worker; the scheduler consumes queued requests.
- P143 source contract 15/15, source integration 11/11, P114–P142 regression, syntax/transpilation, static preflight and documentation checks pass. PostgreSQL apply/rollback, live scheduler cadence/overlap, stale-run fixtures, manual request middleware, apply gate and production process acceptance remain pending. No global status promotion. GAP-108 remains PARTIAL; totals unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

# Master Open Gaps Register

Status meanings: OPEN = not implemented; PARTIAL = foundation exists but implementation/acceptance is incomplete; DEFERRED = explicitly postponed to a later runtime-validation window and not counted as resolved; RESOLVED = implementation and required evidence recorded. Resolved items remain in history.

## P84 implementation update — POS split-tender checkout (2026-11-26)
- P84 replaces the POS desktop's hard-coded cash-only tender payload with a five-row maximum split-tender editor for cash, UPI, card and external tenders.
- Each tender amount is entered in integer minor units; non-cash tenders require a provider code; client validation requires positive amounts and exact equality with the fresh server quote.
- Per-tender idempotency keys are retained for retries. Cash remains subject to existing cash confirmation rules; non-cash tenders remain pending until provider confirmation.
- Checkout status messaging now reflects the API bill status, paid amount and outstanding balance.
- GAP-100 remains PARTIAL. This closes the source-level POS split-tender UI workflow, not provider certification, richer customer profile maintenance, production terminal/printer qualification or live runtime acceptance. Gap counts are unchanged.

## P88 implementation update — partial-payment expiry customer alerts (2026-11-26)
- P88 adds a bounded tenant-aware worker for open partially-paid POS recovery cases. It queues one customer email/SMS notification intent in the shared outbox, only when an active tenant customer and active user with a usable contact are linked to the bill.
- The worker claims cases with `FOR UPDATE SKIP LOCKED`, uses a deterministic per-case outbox idempotency key, and stamps `alert_queued_at` in the same transaction. It does not directly send messages or claim delivery.
- Migration 075 adds the durable alert timestamp and pending-case index. Walk-in/unlinked customers remain intentionally unnotified.
- Payment-provider timeout polling remains deferred: there is no payment-tender read-only provider status adapter contract yet. Age alone must never be used to infer provider success/failure or settle a tender.
- GAP-095 gains partial-payment customer alert coverage and the P92 POS desktop recovery queue/resume UI; it remains PARTIAL. GAP-108 remains PARTIAL pending verified payment settlement automation and runtime acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P87 implementation update — scheduled read-only refund provider reconciliation (2026-11-26)
- P87 adds a bounded background worker for aged `outcome_unknown` refund retry jobs whose linked refund intent remains pending. It delegates to the existing guarded provider status reconciliation service and uses the original dispatch idempotency identity.
- The worker performs read-only status lookups only; it never repeats a refund request. Accepted provider status moves the retry job to submitted but does not confirm the financial refund. Rejected status is definitive; processing/not-found/unavailable and provider-reference conflicts remain unresolved/manual-review states.
- The worker is single-instance operationally until a durable distributed claim/lease is implemented. Provider-specific certification and deployed runtime validation remain required.
- GAP-094/GAP-102 gain implementation coverage but remain PARTIAL. GAP-095/GAP-108 remain PARTIAL because partial-paid expiry alerts and payment-provider timeout recovery are not completed here. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P86 implementation update — definitive refund customer notifications and customer refund history (2026-11-26)
- P86 queues email/SMS customer notifications transactionally when provider callbacks definitively confirm/fail a refund and when cash refunds are confirmed/failed. Outbox rows use deterministic per-refund/status idempotency and the existing shared notification delivery worker.
- Notification recipient resolution is limited to an active customer identity linked to the POS bill's tenant-scoped customer reference. Walk-in sales without a linked customer identity do not trigger customer messages.
- P86 adds authenticated `GET /commerce/customer/refunds`, deriving ownership from the current user and tenant, and displays the resulting refund history in the customer mobile Orders screen.
- Notification queueing is not a claim of actual inbox/handset delivery; delivery requires configured email/SMS provider credentials and the existing signed delivery callbacks.
- GAP-102 remains PARTIAL pending provider sandbox/deployed delivery, PostgreSQL/RLS/concurrency and full financial E2E acceptance. GAP-094/GAP-095/GAP-108 remain PARTIAL because provider timeout automation and partial-payment expiry alerts are still outstanding. Gap counts unchanged.

## P85 implementation update — customer credit notes and POS store-credit redemption (2026-11-26)
- P85 adds tenant-scoped customer credit notes linked to posted POS return adjustments, append-only issuance/redemption events, forced tenant RLS, and finance liability account 2310.
- MFA-protected issuance is idempotent and caps the amount against the return value after existing non-failed refund intents and prior issued credit notes. Issuance and the balanced credit-note journal commit in one tenant transaction.
- POS checkout now supports `store_credit` tenders. Redemption validates customer, store, currency and available balance in the checkout transaction, records an immutable event, and is journaled by debiting customer store-credit liability against the POS sale.
- Store credit can be combined with cash; mixing it with pending UPI/card/external tenders is rejected to prevent consumed credit from being stranded by a later provider timeout.
- GAP-107 remains PARTIAL pending migration/RLS/concurrency/API financial runtime acceptance and a governed credit-note void/reversal lifecycle. Gap counts are unchanged.

## Current register summary — GR-07 refund accounting and payment recovery (2026-11-26)
- GR-07 was consolidated into one final source increment after GR7-01 hardening.
- Newly delivered: tenant/store/terminal-bound held-sale snapshots with immutable payloads and idempotent create/resume/void lifecycle; bill history and receipt reprint lookup; customer search; POS quantity re-quote/edit and split-cart staging/merge-back UI.
- GAP-090, GAP-100 and GAP-105 moved from OPEN to PARTIAL because their primary workflows now exist at source level. No gap is marked RESOLVED solely from UI/source assertions.
- GR7-03 adds denomination-level shift counts, sequential closed-to-open drawer handover, bank deposit recording/matching and shift Z-report retrieval. GAP-112 advances to PARTIAL. Remaining boundaries include atomic exchange replacement sale (GR7-08 adds a validated quote/settlement preview only and blocks the legacy return-only exchange posting), split-cart checkout, provider-specific refund/settlement adapters and retries, chargebacks/disputes, customer credit/accounting posting, pending tender reservation reconciliation, full safe balance reconciliation/deposit evidence and live PostgreSQL/API/Electron verification. GR7-07 adds blind-close denomination evidence and immutable closure snapshots; GR7-09 adds dual-control safe custody intake and immutable receiver decision evidence. P32 makes the return-adjustment posting primitive transaction-composable through an optional caller-owned tenant transaction; checkout posting is not yet transaction-composable, so atomic exchange is still blocked.
- GR7-04 adds transactional refund journal posting and a tenant-isolated late-payment-capture reconciliation queue with MFA-protected resolution. GAP-107 and GAP-108 advance to PARTIAL.
- GR7-05 adds configurable POS pending-payment reservation expiry, atomic cancellation for fully unpaid bills, late-callback reconciliation after reservation expiry, and a tenant-isolated manual recovery queue for partially-paid bills. GAP-095 and GAP-108 remain PARTIAL.
- **Current reconciled register:** 194 unique gap IDs — 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding. Counts are computed from retained register rows.

## GR-07 implementation progress — consolidated final increment and cash controls (2026-11-25)
- Baseline: P30 + GR6-01 + GR7-01. Existing P14-P17 services were extended, not replaced.
- Checkout, adjustment, refund and cash movement idempotency are fingerprint-bound. Refunds require a confirmed original-bill tender, matching method/currency, and independent tender/adjustment cumulative caps.
- Migration 049 adds request fingerprints; migration 050 adds tenant-RLS-protected held-sale snapshots and immutable lifecycle transitions; migration 051 adds denomination counts, drawer handovers and deposit matching with forced tenant RLS.
- POS now exposes quantity re-quote/edit, held-sale create/list/resume/void, customer lookup, bill history, receipt reprint retrieval and split-cart staging/merge-back.
- GAP-090, GAP-100 and GAP-105 moved OPEN → PARTIAL. Remaining scope and runtime gates are explicitly retained; no gap is marked RESOLVED by this increment.
- GAP-112 moved OPEN → PARTIAL for denomination counts, sequential drawer handover and deposit matching. GR-07 remains open for atomic exchange checkout, provider-specific refund and payment adapters, credit-note/customer balance, scheduled reservation expiry, safe custody/full deposit evidence and release-runtime verification. GR7-07 adds blind-close denomination evidence and immutable closure snapshots.

## Resolved history
- GAP-010 resolved in P03: identity Sequelize models explicitly map to `identity` schema and SQL table names.
- GAP-017 resolved in P05: header-based platform privilege removed; persisted permission check implemented. Secure bootstrap remains GAP-025.

## P07 exit limitations
GR-03 adds effective-dated tax and price governance, server-derived supplier/destination jurisdiction comparison, immutable transaction tax classification snapshots, actor-attributed price history, promotions/coupons across POS and single-store commerce checkout, and outward GST/HSN summaries. It is not a legally certified GST engine; statutory review, input-tax and delivery-fee aggregation, web storefront checkout and runtime/finance test-vector verification remain outstanding.

| GAP-043 | High | RESOLVED | Reservation fulfillment, bounded expiry processing and POS/e-commerce order cancellation/release integration with deterministic stock-ledger fingerprints delivered; runtime verification remains a release gate | GR-04 |
| GAP-044 | High | RESOLVED | Core stock movements, transfers, reservations, fulfilment, release and adjustment requests bind idempotency keys to SHA-256 request fingerprints and reject payload reuse; PostgreSQL/runtime concurrency verification remains a release gate | GR-04 |
| GAP-045 | High | OPEN | Live concurrency tests for issue/transfer/reservation operations not executed | P09 |
| GAP-046 | High | DEFERRED | Tenant-scoped forced RLS and composite tenant foreign keys are implemented; live cross-tenant RLS integration tests remain unexecuted for inventory. Deferred by decision on 2026-11-25; reopen for PostgreSQL release validation. | P09 / runtime release gate |
| GAP-047 | Medium | RESOLVED | Tenant-configurable adjustment approval thresholds, mandatory reason codes, separation-of-duties approval, rejection, automatic approval decisions and append-only decision audit delivered | GR-04 |
| GAP-048 | High | RESOLVED | Goods receipt/GRN, PO linkage, quality inspection, put-away, picking, dispatch, transfer lifecycle, operational dashboard and durable stock-posting recovery delivered at source level | GR-04 |
| GAP-049 | Medium | RESOLVED | Tenant-scoped warehouse stocktake snapshots, count entry, variance review and transactional reconciliation posting are implemented; runtime/RLS/concurrency verification remains a separate release gate | GR-04 |
| GAP-050 | High | RESOLVED | Tenant-scoped batch/lot and expiry controls, FEFO allocation, serial-unit registry/lifecycle, sale/return serial transitions and trace history delivered | GR-05 |
| GAP-051 | High | RESOLVED | Batch FIFO cost layers, append-only cost consumption, transfer/return cost propagation, cost coverage reporting and weighted-average finance valuation journal posting delivered | GR-05 |
| GAP-052 | High | RESOLVED | Reservation fulfillment API, bounded tenant-aware expiry worker, order cancellation/release hooks and deterministic idempotency keys delivered at source level; runtime verification remains a release gate | GR-04 |

## P08 exit notes
The inventory schema and APIs are delivered as a source foundation. Stock movement rows are append-only and mutations are transaction-scoped. Runtime, migration, concurrency and RLS verification remain pending; do not treat P08 as production-certified.

| GAP-053 | High | RESOLVED | Supplier PO/GRN linkage and quality-required receiving with accepted/rejected inspection quantities, idempotent inspection history and stock posting gate delivered at source level | GR-04 |
| GAP-054 | High | RESOLVED | Durable warehouse operation outbox, lease fencing, retry/dead-letter recovery and stock/domain finalization orchestration delivered for receipt, inspection, put-away, pick and transfer workflows; runtime verification is separately tracked by GAP-066 | GR-04 |
| GAP-055 | High | RESOLVED | Partial transfer receipt, explicit in-transit damaged/lost quantity reconciliation, idempotent event ledger and transfer audit APIs delivered at source level | GR-04 |
| GAP-056 | Medium | RESOLVED | Expiry-aware FEFO allocation and automatic batch-specific split pick-task creation delivered | GR-05 |
| GAP-057 | High | DEFERRED | Row-locked warehouse task transitions and idempotent durable outbox recovery are implemented; PostgreSQL concurrency, duplicate-transition and cross-tenant integration tests remain unexecuted. Deferred by decision on 2026-11-25; reopen for PostgreSQL release validation. | GR-04 / runtime release gate |
| GAP-058 | Medium | OPEN | Courier manifests, carrier integrations and shipment tracking missing | P28 |
| GAP-059 | Medium | OPEN | Pick-wave allocation optimization and ecommerce order integration missing | P21 |

## P09 exit notes
P09 provides source foundations for warehouse operations. Physical receipt, put-away, pick and transfer events delegate stock posting to P08 movement services. Runtime, migration, concurrency and failure-recovery verification remain pending.

## P10 — Batch and Expiry gaps (added 2026-11-24)

| ID | Priority | Status | Gap |
|---|---|---|---|
| GAP-060 | High | RESOLVED | Batch-level balances and movement traceability now propagate through put-away and inter-warehouse transfers; FEFO availability excludes damaged and quarantined batch quantities | GR-04 |
| GAP-061 | High | RESOLVED | Added idempotent FEFO batch reservation/release/fulfil APIs and automatic batch-specific FEFO pick tasks with batch-aware stock posting. |
| GAP-062 | High | RESOLVED | Batch IDs flow through damage, quarantine, write-off and governed stock adjustments; batch balances and ledger records remain synchronized. |
| GAP-063 | High | RESOLVED | Batch recall cases identify historical POS/ecommerce issues, create affected-order/customer impacts, queue customer notifications, release outstanding batch reservations and mark serial units recalled. |
| GAP-064 | Medium | RESOLVED | Added a bounded scheduled expiry-alert worker, warehouse thresholds, repeat intervals, deduplicated alert events and notification-outbox delivery. |
| GAP-065 | High | RESOLVED | POS and ecommerce checkout reserve FEFO batches, sale posting consumes the same allocations, POS returns restore original batches, supplier returns and warehouse picks retain batch identity, and trace APIs include movement/cost/serial history. |
| GAP-066 | High | OPEN | Migration, TypeScript build, concurrency, RLS and live API tests have not been executed in a PostgreSQL runtime. |

Historical P01–P09 gaps are retained above; no earlier gap was removed by P10.

## P11 — Supplier Management gaps (added 2026-11-24)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-067 | High | RESOLVED | Advisory-lock serialized effective-date overlap prevention by supplier product/currency/quantity tier, tenant-configurable price approval and effective price-tier supplier quote comparison delivered. | GR-06 |
| GAP-068 | High | RESOLVED | Configurable threshold-based multi-level approval with distinct approvers, revision-scoped decisions and immutable PO amendment snapshots delivered. | GR-06 |
| GAP-069 | High | RESOLVED | PO/GRN receipt metadata, stock posting and purchase-order line finalization are now linked by a transactionally enqueued durable outbox with idempotent replay, bounded retry and dead-letter recovery; runtime concurrency verification remains a release gate | GR-04 |
| GAP-070 | Medium | RESOLVED | Supplier return acknowledgement, credit/debit-note capture and capped partial/full settlement with append-only idempotency ledger delivered; stock issue remains idempotent through existing inventory movement service. | GR-06 |
| GAP-071 | Medium | RESOLVED | Supplier performance report now exposes fill rate, on-time delivery, receipt rejection rate and weighted purchase-price variance against current effective supplier prices. | GR-06 |
| GAP-072 | Medium | PARTIAL | Supplier address/contact update and contact/supplier archive plus document metadata are implemented; binary document upload, expiry automation and supplier self-service portal remain. | GR-06 |
| GAP-073 | High | OPEN | P11/GR-06 migrations, semantic TypeScript build, PO/GRN integration, RLS, supplier price/approval concurrency and supplier return workflows have not been runtime-tested. | CI/release gate |

All earlier P01–P10 gap entries and resolved history are retained.

## P12 — Replenishment gaps (added 2026-11-24)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-074 | High | PARTIAL | POS/ecommerce daily demand history refresh and configurable 28/90-day sales-based demand with seasonal factor are integrated; forecast backtesting, promotion/holiday effects and statistical seasonality remain. | GR-06 |
| GAP-075 | High | RESOLVED | Tenant-scoped replenishment schedules, bounded worker polling, stale-processing recovery, five-minute failure retry and notification-outbox enqueue delivered. | GR-06 |
| GAP-076 | Medium | PARTIAL | Effective supplier price tiers, minimum quantities, pack size, lead time and preferred status are compared; landed-cost components, contract rebates and supplier delivery calendars remain. | GR-06 |
| GAP-077 | Medium | RESOLVED | Replenishment generates tenant-scoped inter-warehouse surplus/shortage proposals, supports review and converts approved proposals into batch-aware draft warehouse transfer orders. | GR-06 |
| GAP-078 | High | PARTIAL | Purchase-order line tax now derives from product tax code, registered supplier state, destination store state and effective tax-rate snapshot; manual supplier submission and further automated procurement workflow remain. | GR-06 |
| GAP-079 | High | OPEN | GR-06 replenishment migration, semantic TypeScript build, POS/ecommerce demand aggregation, scheduled-worker crash recovery, transfer proposal concurrency and tenant RLS have not been runtime-tested. | CI/release gate |
| GAP-080 | Medium | PARTIAL | Replenishment exception review covers missing supplier/price, expiring batch stock and max-order/MOQ overstock cases; supplier outage calendars and advanced policy actions remain. | GR-06 |

All P01–P11 gap entries and resolved history are retained.


## P13 — Inventory Reporting gaps (added 2026-11-24)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-081 | High | PARTIAL | Stock aging and slow/dead classifications use last inventory movement because POS/ecommerce sales history is not yet available; true sell-through, demand velocity and margin aging require sales integration. | P16/P21 |
| GAP-082 | High | PARTIAL | P273 and subsequent finance work deliver tenant-scoped FIFO cost layers, opening-stock cost seeding, landed-cost allocation, supplier invoice price variance and COGS posting from complete cost evidence. Weighted-average reconciliation, supplier return/exchange COGS reversals and runtime acceptance remain. | P29 |
| GAP-083 | Medium | RESOLVED | Stocktake supports zero-stock active variant/location discovery, blind count masking, optional database-enforced movement freeze/cancellation, batch-level counts and variant total reconciliation, and idempotent batch variance posting with snapshot consistency checks. PostgreSQL/RLS/concurrency runtime acceptance remains separately tracked by GAP-086. | P253 |
| GAP-084 | Medium | OPEN | Scheduled report snapshots, alert thresholds, notification delivery and background export jobs are not implemented. | P19/P30 |
| GAP-085 | High | RESOLVED | Supplier analytics now report on-time delivery, rejected receipt quantity/rate and purchase-price variance alongside fill rate. | GR-06 |
| GAP-086 | High | OPEN | P13 migrations, TypeScript build, report query correctness, CSV export, stocktake idempotency/recovery, RLS and API integration have not been executed in a PostgreSQL runtime. | CI/release gate |

All P01–P12 gap entries and resolved history are retained. P13 adds reporting and stocktake foundations but does not claim sales-based velocity or accounting-grade valuation.


## P14 — POS Foundation gaps (added 2026-11-24)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-087 | High | PARTIAL | One-time terminal secret rotation/versioning, suspend/resume, lost-device server-side revocation, remote-wipe request evidence, idle lock/unlock and optional open-shift binding are implemented. Physical remote wipe, managed-device agent integration and deployed lost-device recovery remain. | P254 |
| GAP-088 | High | PARTIAL | POS session UX has staff login and terminal credential storage but lacks refresh/logout lifecycle, idle timeout, shift-bound access and supervisor override. | P15/P17 |
| GAP-089 | Medium | OPEN | POS catalogue lookup is API-backed; local SQLite schema is not wired to a native database driver or cache invalidation/snapshot sync. | P19 |
## P91 — GR-07 payment reconciliation audit history (2026-11-26)
- Added forced-RLS append-only audit events for operator resolution/rejection of provider-capture and partial-payment recovery cases; audit insertion shares the state-transition transaction. Successful reservation-resume actions also append an audit event.
- Added a permission-protected bounded tenant history endpoint.
- GAP-095 and GAP-108 remain PARTIAL pending PostgreSQL/RLS/concurrency, provider certification and full financial E2E acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

| GAP-090 | High | PARTIAL | Server-backed POS checkout, tender confirmation, stock issue, receipt retrieval, cash checkout and request-fingerprint idempotency are implemented; held sales and quantity editing are now added. Full exchange replacement-sale atomicity, provider settlement recovery and runtime acceptance remain. P61 adds an exact applied-exchange-credit linkage assertion and receipt-level settlement recovery projection across replacement tenders, open payment reconciliation cases and refund retry evidence; live provider/database acceptance remains. | GR-07 |
| GAP-091 | Medium | PARTIAL | Keyboard-wedge barcode scanning, OS print dialog, raw ESC/POS network/serial receipt output, drawer pulse and a generic calibrated/stability-checked serial scale adapter are implemented. Vendor barcode protocols, certified scale models and provider-specific payment terminal adapters remain. | P255 |
| GAP-092 | High | OPEN | Electron packaging, macOS/Windows/Linux launch, secureStorage availability, API migration/build and tenant/store/terminal integration tests have not been executed. | CI/release gate |

All P01–P13 gap entries and resolved history are retained. P14 does not claim offline sales or payment completion.


## P15 — Billing Engine gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-093 | High | PARTIAL | Payment integration is a generic HMAC adapter contract; provider-specific Razorpay/UPI/card SDKs, webhook verification formats, settlement and reconciliation are not implemented. | P18/P29 |
| GAP-094 | High | PARTIAL | Adjustment-linked refunds, cash confirmation, generic signed provider confirmation, original-tender allocation, method/currency matching and cumulative tender/adjustment caps are implemented. Provider-specific refund APIs, failed-refund retry/reconciliation, chargebacks, disputes and recovery for partially paid pending bills remain. P86 adds definitive customer refund status notifications and a customer-owned refund history API; provider-specific delivery/runtime acceptance remain. P62 adds a governed resume action for partially paid pending bills after all active stock reservations expire: validates paid-ledger totals and provider reconciliation, releases expired stock/batch/serial holds, renews stock reservations atomically, and resolves the recovery case only after successful renewal. Provider-specific refund APIs and external provider certification remain. | GR-07 |
| GAP-095 | High | PARTIAL | POS stock reservations now receive a configurable 1–120 minute TTL (default 15); a dedicated worker atomically cancels fully unpaid expired bills, releases stock/serial holds and fails pending tenders. Partial-paid expired bills are tracked for operator recovery. P86 adds definitive refund outcome notifications for linked customers. P88 adds one-time customer alerts for expired partial-payment recovery cases; P92 adds the POS desktop operator queue and audited case actions. Runtime delivery and full PostgreSQL/E2E acceptance remain outstanding. | GR-07 |
| GAP-096 | Medium | PARTIAL | P18 adds escaped receipt rendering through the operating-system print dialog. Thermal-width ESC/POS templates, PDF invoices, GST e-invoice and e-way bill integrations remain. | P29 |
| GAP-097 | Medium | PARTIAL | P17 adds cash drawers/shifts, opening float, cash drops, shift reconciliation and cash refund tracking. Settlement matching and accounting journal posting remain. | P29 |
| GAP-098 | High | OPEN | P15 PostgreSQL migration, full TypeScript typecheck/build, API integration, payment callback, RLS and concurrency tests have not been executed. | CI/release gate |
| GAP-099 | Medium | PARTIAL | Fixed/percentage discounts, min/max caps, product restrictions, channel eligibility, usage/customer limits, approval, coupon codes and up to three stackable promotions are implemented; buy-X-get-Y and advanced basket/category rule builder remain | GR-10 |
| GAP-100 | Medium | PARTIAL | POS cart supports server-requoted quantity edits, line removal, held/resumed sales, split-cart staging/merge-back, customer lookup, bill history and receipt reprint. P84 adds a five-tender split-payment editor with minor-unit reconciliation, non-cash provider-code validation, stable per-tender retry keys and accurate pending/paid balance messaging. Richer customer profile maintenance, production terminal/printer qualification and live runtime acceptance remain. | GR-07 |

All P01–P14 gap history is retained. P15 source delivery does not certify live payment processing or production accounting compliance.


## P16 — POS Advanced gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-101 | High | PARTIAL | Returns and void adjustments are append-only and quantity-capped with supervisor approval. GR7-10 adds atomic exchange posting, durable aggregate/idempotency, quote-to-post checks, net exchange credit, linked return/replacement receipts and journal evidence. P39 hardens payment/refund provider-event replay identity; P40 adds durable callback cases; P41 adds statement matching; P42 adds provider CSV adapters and payout preview; P43 atomically links matched payment/refund lines to finance allocations and posts a balanced net payout journal against operator-attested bank evidence. PostgreSQL migration/RLS/rollback/concurrency, live provider/bank integrations and full E2E acceptance remain. | P21 |
| GAP-102 | High | PARTIAL | Refund intents support cash confirmation, shift assignment, generic HMAC provider confirmation/failure callbacks, original-tender allocation and cumulative caps. P44-P45 add bounded retry scheduling and idempotent provider dispatch; P47-P48 add dispute synchronization and signed webhook replay protection; P49-P51 add deadline alerts and email/SMS outbox delivery support; P52 adds configurable provider dispute polling and secure evidence-file storage gateway integration; P53 adds idempotent provider evidence-submission orchestration using short-lived storage download URLs and durable submission acknowledgements; P54 adds safe evidence-submission outcome reconciliation; P55 adds channel-bound signed email/SMS delivery callbacks with exact-event replay validation and stale-event protection; P56 adds read-only provider status reconciliation for ambiguous refund dispatches, bound to the original idempotency key and without resending the refund; P57 synchronizes authenticated refund confirmation/failure callbacks with linked retry-job state and append-only dispatch history, including replay repair, cancelled-job protection and worker/callback race handling; P63 adds callback provider-reference locking/conflict rejection and omission-safe reference preservation; P64 extends this to asynchronous retry-worker results using intent-first locking, outcome_unknown/manual-review evidence on conflict, and COALESCE reference preservation; P65 adds a final intent-first/job-second authorization transaction immediately before provider dispatch, suppressing stale or terminal child intents and cancelling a still-dispatching retry job when its child intent is terminal; P66 centralizes provider reconciliation convergence rules: only accepted maps to submitted and rejected to dispatch_failed, while processing/not_found remain outcome_unknown; snapshots apply only while the retry remains outcome_unknown and its child intent remains pending; P67 enforces the persisted 10-attempt provider dispatch ceiling: exhausted ready jobs are cancelled with append-only evidence, the worker excludes them from claims, and operator requeue is rejected at the ceiling; P68 extends the refund retry list API with attempt/remaining/exhaustion details, child refund state, provider reference, last error and latest append-only event, plus an informational recovery-action projection that directs ambiguous outcomes to reconciliation and exhausted pending refunds to manual recovery without resending or mutating financial state; P69 adds a tenant-scoped, read-only per-job event-history API with chronological dispatch/callback/provider/operator/reconciliation/safety summaries, HTTP status and provider reference; the projection deliberately omits raw event detail and provider payload/error text; P70 adds a Superadmin tenant-operator workspace over the existing list and event-history APIs, showing retry state, dispatch-attempt ceiling/remaining attempts, exhaustion, recovery guidance and safe chronological event history; P71 adds explicit-note and confirmation-gated operator requeue for definitive dispatch failures and read-only provider reconciliation for ambiguous outcomes, reusing existing recent-MFA and billing.refund.retry-protected APIs; P72 adds operator-safe error/result messaging for exhausted, stale, non-pending, unavailable-provider and ambiguous outcomes, retains selected job context, refreshes the retry list after action attempts and refreshes append-only event history after successful actions; P73 hardens refund-provider adapter configuration: rejects prototype-sensitive provider keys and unknown fields, requires HTTPS for remote endpoints (loopback-only HTTP exception), rejects URL credentials/fragments, normalizes dispatch/status URLs, validates strict numeric timeout and bearer-token bounds, and adds secret-safe startup diagnostics plus an explicit empty-configuration warning; P74 adds a shared 8 KiB bounded JSON conformance reader for dispatch and reconciliation, requires JSON object responses and valid bounded provider references, validates positive minor-unit dispatch requests and uppercase three-letter currency codes before network access, and rejects malformed/oversized responses without treating provider acceptance as financial confirmation; P75 adds validated provider capability profiles and explicit status-alias normalization, maps unknown/future statuses to unknown rather than inferring success/rejection, and shares strict refund-intent/idempotency identity validation across dispatch and read-only reconciliation; P76 binds provider-specific dispatch/status-lookup capabilities and aliases to each configured provider code and enforces capability routing before network access; P77 adds a three-way provider HTTP outcome contract: successful 2xx responses are accepted, deterministic non-ambiguous 4xx responses are rejected, and 408/409/425/429 plus all 5xx/other non-classifiable statuses remain outcome_unknown and require read-only reconciliation; the retry worker no longer treats every sub-500 response as a definitive rejection. Original provider references are validated against control characters before dispatch, and a dependency-free 84-assertion conformance probe covers provider capability profiles, request identity, status aliases, callback/retry lifecycle contracts and ambiguous HTTP outcomes; P78 hardens the dispute evidence-storage gateway trust boundary with streamed bounded JSON-object parsing, strict tenant/dispute object-key prefix and traversal/encoded-separator validation, exact SHA-256/byte-size verification, and presigned download URLs constrained to the exact HTTPS storage origin with bounded expiry; P58 prevents requeue/dispatch when the linked child refund intent is no longer pending, with intent-first lock/recheck and durable cancellation evidence; P59 rechecks refund-intent and retry-job state after provider status lookup, follows callback lock ordering, and fails closed on conflicting provider references while preserving manual-review evidence. Provider-specific SDK/contract certification, deployed storage/provider acceptance, refund dispatch execution certification and full PostgreSQL/RLS/concurrency/API/E2E runtime acceptance remain. | GR-07 ; P79 hardens provider-native evidence submission with strict per-provider status aliases/configuration, bounded 16 KiB submission and 8 KiB reconciliation response parsing, explicit accepted/rejected/pending/not-found/unknown outcomes, valid provider submission IDs, ambiguous HTTP handling (including 409), provider-processing reconciliation gating, sanitized provider reasons and a 10-attempt failed-submission ceiling. Provider acceptance is not dispute or financial confirmation; P80 extracts the provider HTTP submission/read-only lookup client from the database service and adds a real loopback HTTP fixture harness exercising the refund adapter, evidence submission/reconciliation client, bounded storage responses, idempotency propagation, ambiguous outcomes and provider identity validation. Local HTTP mocks do not replace named provider sandbox, deployed PostgreSQL/RLS/concurrency, storage gateway or E2E acceptance; P81 adds a disposable PostgreSQL 16 integration compose profile and a non-superuser/BYPASSRLS-refusing test suite for forced RLS across refund retry/dispute/evidence tables, cross-tenant read/write isolation, composite tenant FKs, append-only submission events, transaction rollback, concurrent evidence-fingerprint idempotency and the 10-attempt evidence-submission constraint. The database suite is implemented but was not executed in the authoring environment (no Docker/PostgreSQL/API dependencies); live PostgreSQL acceptance, worker/callback concurrency, named provider sandbox/native SDK, deployed storage and full financial E2E remain. P82 adds the Superadmin dispute operator workspace for dispute registration/listing, transitions, verified provider snapshot synchronization, deadline acknowledgement, secure evidence upload/download, provider submission/reconciliation and event history; adds tenant/dispute/evidence-scoped evidence metadata and short-lived download URL APIs; and grants the existing GR-07 retry/dispute/sync/evidence/deadline permissions to tenant-owner, including the dedicated binary upload permission. Local/deployed validation is intentionally deferred to the final validation cycle as requested; GAP-102 remains PARTIAL pending PostgreSQL/RLS/rollback/concurrency, live storage/provider sandbox, callback and full financial E2E acceptance. P83 adds tenant/dispute/submission-scoped append-only evidence submission event history with bounded chronological pagination and a safe projection; records retry start, pre-dispatch failure, reconciliation start/failure and provider outcomes; distinguishes retry-safe pre-dispatch preparation failures from ambiguous post-dispatch outcomes; and exposes each submission timeline with older-event loading in Superadmin. Migration 072 extends the event-type constraint and adds a history index. P86 adds transactional customer notifications for definitive provider/cash refund outcomes, deterministic outbox idempotency, an authenticated customer refund-history API and customer mobile Orders timeline; provider delivery/runtime acceptance remains. Full dependency-backed builds, migration execution, PostgreSQL/RLS/concurrency, live storage/provider sandbox and financial E2E remain low-priority final local/deployed validation as requested; GAP-102 remains PARTIAL until those acceptance gates pass.|
| GAP-103 | High | PARTIAL | Return-to-stock creates stock balance and movement ledger entries for sellable/damaged/quarantine dispositions. Batch-stock balance restoration, FEFO batch selection, dedicated damaged/quarantine locations and cross-ledger runtime verification remain. | P18/P19 |
| GAP-104 | Medium | PARTIAL | Promotion approval, product-scoped and channel-aware coupons, usage limits, and up to three stackable codes are implemented across POS and single-store commerce checkout; buy-X-get-Y, category/basket predicates and broader combinability policies remain | GR-10 |
| GAP-105 | Medium | PARTIAL | Quantity editing, split-cart staging/merge-back, suspended/resumed sales, customer lookup, receipt history and reprint retrieval are implemented. Separate split checkout, exchange receipt and production printer adapters remain. | GR-07 |
| GAP-106 | High | OPEN | P16 migrations, PostgreSQL RLS, adjustment/refund concurrency, inventory rollback, API authorization and payment callback have not been executed against a live PostgreSQL/API environment. | CI/release gate |
| GAP-107 | Medium | PARTIAL | Confirmed cash/provider refunds post an idempotent, balanced POS refund journal. P85 adds idempotent customer credit-note issuance against posted returns, store-scoped customer balance lookup, append-only issue/redemption history, forced tenant RLS, finance liability account 2310 and POS store-credit tender redemption with balanced sale journal integration. Database/RLS/concurrency/API financial runtime acceptance and governed credit-note void/reversal remain. | GR-07 |
| GAP-108 | High | PARTIAL | Late provider captures against cancelled/closed bills are recorded in a tenant-isolated payment reconciliation queue; expired partially-paid POS bills now create durable recovery cases with MFA-gated review/resolution. P86 adds customer notifications and self-service history for definitive refund outcomes; payment-provider timeout status polling and full partial-tender settlement automation remain. P89 adds provider-native read-only status polling and durable normalized snapshots; P90 gates signed callback settlement against those snapshots; P91 adds tenant-scoped append-only operator decision history for provider capture and partial-payment recovery resolution; P92 adds the POS desktop operator queue, provider snapshot visibility, audited decisions and recovery resume UI; P93 adds terminal-provider-evidence and recovery-state closure guardrails plus immutable decision evidence snapshots. P94 adds in-transaction POS sales-journal posting when the final authenticated provider callback completes a bill, with idempotent source identity and exact tender/exchange-credit/GST/currency reconciliation; finance bootstrap absence remains non-blocking so existing tenants can post the same source later through the established finance endpoint. PostgreSQL/provider certification and full financial runtime acceptance remain outstanding. P95 adds an idempotent, tenant-isolated refund-liability record when an authenticated provider capture arrives after bill closure or stock reservation expiry; the callback does not issue stock, confirm the tender, post the bill or create a sales journal. The POS operator queue now exposes the late-capture liability with exact provider event/reference and amount/currency evidence. Actual refund dispatch and signed refund confirmation remain outstanding. P88 queues one-time customer alerts for expired partial-payment recovery cases; runtime delivery remains unverified. P119 serializes on-call handover and acknowledgement re-escalation capacity decisions using a shared tenant/team transaction advisory lock; live PostgreSQL and multi-worker acceptance remain pending. | GR-07 |


## P17 — Cash Management gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-109 | High | PARTIAL | Cashier shifts, drawers, opening float, cash-in/out, safe drops and counted-versus-expected closure are implemented in source. Multi-currency denomination counting, blind close, drawer handover and cross-terminal shared drawer operations need production validation. | P18 |
| GAP-110 | High | PARTIAL | Cash tenders are assigned to the active cashier/terminal shift and cash refunds require a shift and post a negative cash ledger movement. Refund workflows created before P17, non-cash settlements, tender reversals and legacy unassigned tenders need reconciliation. | P18/P29 |
| GAP-111 | High | OPEN | Cash shift source, migration, RLS, concurrency, closure variance authorization and billing-to-cash ledger have not been executed against PostgreSQL/API runtime. | CI/release gate |
| GAP-112 | Medium | PARTIAL | Denomination-level shift counts, sequential closed-to-open same-drawer cashier handover, bank deposit recording/matching, blind-close denomination reconciliation and immutable closure evidence are implemented at source level; safe custody dual-control intake is now implemented at source level; physical safe balance reconciliation, full deposit evidence/variance workflow, multi-drawer handover and runtime acceptance remain. | GR-07 |
| GAP-113 | Medium | PARTIAL | Shift reports expose sales, refunds and movement history. Exportable Z reports, scheduled reports, receipt/printer integration and accounting journal postings remain. | P18/P29 |


## P18 — Hardware Integration gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-114 | High | PARTIAL | Electron IPC hardware bridge, local device registry and best-effort USB discovery are implemented. Direct serial/USB adapters, device pairing and physical device qualification remain. | P19 |
| GAP-115 | High | PARTIAL | Keyboard-wedge barcode entry and authenticated catalogue lookup are implemented. Vendor SDKs, scanner configuration, continuous scan diagnostics and non-keyboard scanner protocols remain. | P19 |
| GAP-116 | High | PARTIAL | Escaped OS printing plus raw ESC/POS 32/42-column network/serial output and cash drawer pulse through the printer are implemented. Cutter qualification, printer status, paper-out/jam diagnostics and physical device certification remain. | P255 |
| GAP-117 | High | PARTIAL | Generic serial line-decimal scale reading, kg/g conversion, calibration factor, tare offset and stable-sample tolerance checks are implemented. Vendor-specific serial/USB protocols, physical model qualification and automatic weight-to-quote integration remain. | P255 |
| GAP-118 | High | OPEN | Provider-specific payment terminal pairing, transaction initiation, terminal status and reconciliation are not implemented. P15 signed payment confirmation remains the trusted posting authority. | P19/P29 |
| GAP-119 | Medium | OPEN | Hardware configuration is local to each POS device; central fleet configuration, device health telemetry, remote diagnostics and replacement workflows remain. | P19/P30 |
| GAP-120 | High | OPEN | P18 Electron build/package, IPC tests, OS-specific discovery and physical hardware integration tests have not been executed. | CI/release gate |


## P19 — Offline Synchronization gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-121 | High | PARTIAL | Authenticated tenant/store/terminal sync transport, event inbox, replay detection and local JSONL journal exist. Domain handlers do not post uploaded events to billing/cash/inventory ledgers. | P19/P20 |
| GAP-122 | High | PARTIAL | Encrypted cached catalogue/price snapshot, offline cached search and provisional cash-only sale receipt are implemented. P257 now re-quotes server price/tax/currency, verifies the original open cash shift and stock, and posts matching sales through authoritative billing/inventory/cash services on reconnection. No official bill is issued while disconnected; conflicts require supervisor review and card/UPI remains unsupported. | P256/P257 |
| GAP-123 | High | OPEN | Store-edge stock authority, reservations, stale snapshot policy, multi-terminal sequencing and deterministic stock conflict resolution are not implemented. | P19 |
| GAP-124 | High | PARTIAL | A full tenant/store/warehouse/location-scoped catalogue/price/availability snapshot endpoint and encrypted local snapshot download are implemented. Incremental change publishers/downloaders, cursor-based deltas and tax/stock refresh reconciliation remain. | P256 |
| GAP-125 | High | PARTIAL | Local JSONL journal records are OS-encrypted, fsync-backed, bounded by pending-event/byte quotas and atomically compacted with monotonic sequence preservation; legacy plaintext entries are migrated when secure storage is available. SQLite transactional store, process locking and crash/fault qualification remain. | P256 |
| GAP-126 | Medium | PARTIAL | Browser online-event detection and a bounded 30-second automatic retry poll are implemented. Exponential backoff with jitter, persisted retry schedules, restart-resume worker and multi-terminal scheduling remain. | P256 |
| GAP-127 | High | PARTIAL | Offline cash-sale events validate store/snapshot/time/line totals/cash shift, re-quote current price/tax, and post matching bills through the authoritative idempotent billing and stock issue path. Durable conflict visibility and MFA-audited dismissal are implemented. Other offline return/void/refund conflict handlers, richer event-time authorization and automated multi-terminal conflict resolution remain. | P257 |
| GAP-128 | High | OPEN | Migration/API/RLS/Electron offline fault-injection and multi-terminal concurrency tests have not been executed against runtime infrastructure. | CI/release gate |
| GAP-129 | High | OPEN | Offline UPI/card/payment-terminal flow is intentionally unsupported; provider-specific terminal authorization and delayed confirmation reconciliation remain. | P18/P29 |

P19 transport acceptance is not equivalent to business-event application. An event acknowledged by the local UI has only been accepted into the server review inbox, not posted as a sale.


## P20 — Store Ecommerce gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-130 | High | PARTIAL | Storefront configuration and public browse APIs exist; store-admin visual configuration, preview and theme asset management remain. | P20 |
| GAP-131 | High | OPEN | Product media object storage delivery, signed URLs/CDN, responsive image transformations and image moderation are not implemented. | P20 |
| GAP-132 | High | PARTIAL | Authenticated customer profiles/server carts, local guest cart persistence and guest-to-authenticated cart merge at checkout are implemented in the web storefront. Guest server-cart tokens, guest checkout and full cart recovery across devices remain. | P258 |
| GAP-133 | Critical | RESOLVED | P258+ deliver authenticated/guest server-priced checkout, idempotent order creation, stock reservation and order lifecycle. P298 adds direct Razorpay hosted checkout, signed callback/webhook settlement and provider-reference replay protection. Local provider/database/browser acceptance remains deferred. | P21/P258/P298 |
| GAP-134 | High | PARTIAL | Delivery/pickup selection and delivery address snapshots are delivered; serviceability, fee calculation, pickup/delivery slots, capacity and cut-off policies remain. | P21/P28 |
| GAP-135 | Medium | OPEN | Custom domain onboarding, DNS verification, SSL certificate lifecycle and tenant domain routing are not implemented. | P30 |
| GAP-136 | Medium | PARTIAL | SEO title/description metadata exists; SSR/prerendering, canonical URLs, sitemap, robots policy and structured product data remain. | P20/P30 |
| GAP-137 | High | OPEN | Public catalogue price/stock responses need runtime performance, cache invalidation, pagination and concurrent inventory validation. | CI/release gate |
| GAP-138 | High | DEFERRED | Public storefront migration/RLS/responsive-browser acceptance is owner-deferred for local execution. | CI/release gate |

P20 storefront stock is informational and not reserved. The browser cart is transient and its total is an estimate; the server must recalculate price/tax and reserve stock in P21 before accepting an order.


## P21 — Commerce Engine gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-139 | Critical | PARTIAL | Authenticated/guest checkout, OTP identity, stock reservation, cancellation/return and full-refund workflows are delivered. P298 adds named Razorpay Standard hosted Payment Links; P299 adds direct idempotent Razorpay full/partial refund dispatch, signed processed/failed webhooks and unknown-outcome reconciliation. P300 adds the commerce chargeback reserve/release/write-off journal and source-level evidence retention/legal-hold lifecycle. P310 adds MFA-protected item-level return inspection, quantity controls, idempotent restock into inventory or disposal without saleable-stock increase. Provider chargeback automation, broader return/exchange finance reconciliation, provider sandbox certification and runtime acceptance remain. | P258/P261/P262/P264/P266/P267/P298/P299/P300/P310 |
| GAP-140 | Critical | PARTIAL | Online payment attempts support direct Razorpay hosted Payment Links, signed browser callback/payment_link.paid webhook, provider re-fetch and duplicate-payment replay protection. P299 adds idempotent refund initiation, signed refund.processed/refund.failed webhooks and reconciliation/retry. P300 adds the commerce chargeback financial ledger and evidence retention/legal-hold source workflow. P311 adds scheduled, governed Payment Link/payment re-fetch with identity/amount/currency verification and idempotent late-capture convergence. Automated provider chargeback actions, seller settlement reconciliation and sandbox/runtime acceptance remain. | P21/P29/P298/P299/P300/P311 |
| GAP-141 | High | PARTIAL | Shared server-side promotion calculation and coupon application are integrated into POS and mobile single-store ecommerce/marketplace checkout APIs; web storefront checkout UI and multi-store parent-order coupon allocation remain | GR-09 / GR-10 |
| GAP-142 | High | PARTIAL | P189 establishes delivery fee/serviceability/slot-capacity source workflows; P303 adds Store Admin service zones and slot management; P305/P316/P317 add validated Polygon/MultiPolygon geofences and map editing; P309 adds recurring slots and closures. Authoritative address/postal verification, cross-store serviceability, capacity/cutoff/holiday edge cases and runtime acceptance remain. | P21/P28 |
| GAP-143 | High | PARTIAL | Reservation expiry worker and automatic stock/loyalty release with payment_failed order transition already exist. P360 adds direct Razorpay payment-link status reconciliation and cancellation before expiry: captured payments are confirmed, still-pending links are deferred/retried, expired links permit release/cancellation. Non-Razorpay adapter reconciliation and production worker/provider acceptance remain. | P21 |
| GAP-144 | High | PARTIAL | Checkout selects one fulfilment location able to satisfy all lines; split-location allocation, partial fulfilment and substitutions remain. | P21/P27 |
| GAP-145 | High | PARTIAL | P94/P214 and subsequent finance work add commerce order/refund source journals and durable posting outbox/reconciliation. Full POS-commerce invoice unification, consolidated tax exports and complete financial acceptance remain. | P29 |
| GAP-146 | Medium | PARTIAL | Tenant-scoped authenticated customer address CRUD, selection, default management and storefront checkout integration are implemented. P260 adds customer order-update preferences and transactional outbox notifications to verified email/SMS contacts. Address geocoding/verification, push messaging and privacy lifecycle remain. | P259/P260 |
| GAP-147 | High | PARTIAL | Web and Expo customer apps support guest OTP checkout, guest order tracking/cancellation, identity linking and tenant/store-scoped sessions. Authenticated and guest clients can open hosted payment sessions, verify server status and request cancellation/return with a reason. Store review and refund evidence are exposed; P300 adds chargeback journal posting and source-level dispute evidence retention/legal holds. Named PSP/device certification, partial refunds, return restocking, automated provider chargeback actions and runtime acceptance remain. | P258/P261/P262/P263/P264/P266 |
| GAP-148 | High | DEFERRED | Commerce migration/RLS/concurrency/payment/order automated acceptance is owner-deferred for local execution. | CI/release gate |

P21 orders reserve inventory at checkout. Stock is issued only when the store marks the order completed; payment success alone does not issue stock. Delivery fees are zero until a trusted fee engine exists. A recorded payment attempt is not a provider checkout session and must not be presented to customers as a completed payment.

## P22 — Customer Mobile App gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-149 | Medium | PARTIAL | Invite-only customer registration and password-reset APIs are available; self-serve public registration is intentionally disabled and email/SMS delivery is not yet operational | P24 |
| GAP-150 | High | PARTIAL | Common Expo customer app source is delivered; dependency install, Expo builds, device validation and end-to-end verification remain | CI / P24 |
| GAP-151 | High | PARTIAL | Public cross-tenant marketplace store search, city/state/postal filters, optional radius sorting, store detail, hours summary and mobile store selection are implemented; geo enrichment, scalable search indexing/caching and full serviceability qualification remain | P25 / P28 |
| GAP-152 | High | PARTIAL | Persistent cart and checkout are integrated in mobile source; runtime concurrency, stock-race and server checkout integration tests remain | P24 |
| GAP-153 | High | PARTIAL | P261 adds provider-neutral signed hosted-checkout sessions and an HTTPS-origin allowlist. P263/P264 add authenticated and guest web/Expo launch and server-status continuity. P265 adds audited session renewal/expiry. P266 adds full-order refund dispatch and signed refund confirmation. P267 adds signed dispute webhook, provider event idempotency, evidence deadline/hash controls and customer/store dispute views. Provider alone sets won/lost; P300 adds the chargeback reserve/release/write-off ledger and source-level evidence blob retention/legal holds. Named PSP certification, partial refunds, automated provider chargeback actions and late-capture refund execution remain. | P26/P29/P261/P262/P263/P264/P265/P266/P267 |
| GAP-154 | Medium | PARTIAL | Customer profile and saved-address CRUD APIs/UI exist; web checkout now accepts delivery address and slot. Address verification/geocoding, saved-address selection, authoritative serviceability UX and address validation remain. | P258 |
| GAP-155 | Medium | PARTIAL | P260 exposes customer order-update and promotional email preferences and queues idempotent lifecycle messages to verified active contacts. P262 verifies guest email/SMS before creating a customer contact; alternate-channel transactional fallback requires a separate explicit opt-in. Existing worker/provider configuration remains deployment-dependent; push token registration, Expo push, delivery UX and live provider acceptance remain. | P24/P260/P262 |
| GAP-156 | Medium | PARTIAL | Shared Expo source now supports tenant build profiles, dynamic app IDs, build-time themes and deep-link route handling; production tenant assets, signing and platform qualification remain | P23 / CI |


## P23 — Branded Tenant Mobile gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-157 | High | OPEN | Tenant branding profile is supplied as JSON; superadmin branding editor, asset upload, review/approval and tenant-specific build job management APIs are not implemented | P30 |
| GAP-158 | High | PARTIAL | Dynamic Expo app identifiers and optional app-link declarations are implemented; EAS project ownership, signing credentials, App Store/Play listing, submission and release automation remain | P30 |
| GAP-159 | High | PARTIAL | Custom scheme/HTTPS route parsing and native association templates exist; per-domain assetlinks/AASA hosting, real signing fingerprints and physical-device verified-link qualification remain | P30 / CI |
| GAP-160 | High | DEFERRED | Native iOS/Android builds, signing, installation and store submission acceptance are owner-deferred. | CI / release gate |
| GAP-161 | Medium | PARTIAL | Tenant name, colour and tenant slug are build-time configurable; production tenant logo/splash asset library, localization/legal content and accessibility qualification remain | P30 |
| GAP-162 | Medium | OPEN | Automated multi-tenant branded build matrix, app identifier collision checks across all tenants and release artifact inventory are not connected to CI | P30 |


## P24 — Customer Experience gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-163 | High | PARTIAL | Customer invite acceptance, tenant membership, least-privilege customer role and authenticated existing-account linking are implemented; admin invitation UX and invitation delivery remain | P24 / P30 |
| GAP-164 | High | PARTIAL | Password reset token issue/consume and session revocation are implemented; secure notification worker, email/SMS provider, abuse monitoring and recovery verification remain | P24 / P30 |
| GAP-165 | Medium | PARTIAL | Profile and address CRUD APIs/UI are implemented; address geocoding, serviceability validation, multiple address selection at checkout and default-address UX polish remain | P24 / P25 |
| GAP-166 | Medium | RESOLVED | P297 completes customer export tracking, deletion approval/rejection, legal/financial/operational holds, tenant-scoped PII pseudonymization, append-only request audit and scheduled notification payload/destination redaction. Legal policy sign-off and owner-run validation remain external acceptance gates. | P24 / P297 |
| GAP-167 | Medium | OPEN | Push device-token registration, Expo push provider, delivery worker, retries and order lifecycle notifications are not implemented | P24 / P30 |
| GAP-168 | High | DEFERRED | Invitation/reset/address ownership, tenant RLS and mobile end-to-end acceptance are owner-deferred. | CI / release gate |


## P25 — Store Discovery gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-169 | High | RESOLVED | P292 adds a Store Admin discovery profile workspace for marketplace visibility, accepting-orders state, featured placement, categories, service cities/postal codes, radius and customer-facing fulfilment instructions using tenant/store-scoped APIs. Runtime acceptance remains separately tracked by GAP-174. | P25 / P292 |
| GAP-170 | High | RESOLVED | Authoritative delivery serviceability is enforced by the server for both cart quote and final checkout: tenant/store delivery profile and enabled service zones are loaded, address city/state/postal/coordinates are validated (P785), zone/radius/polygon matching and maximum-distance checks run server-side, COD/slot/fee/GST policies are recomputed, and final order creation atomically reserves slot capacity with a conditional `reserved_count<capacity` update inside the order transaction. Client quote amounts are not trusted. Runtime/PostgreSQL/RLS/browser acceptance remains separately owner-deferred | P25 / P28 / P785 / P786 |
| GAP-171 | Medium | PARTIAL | Published store operating-hour summaries and current-open calculation are exposed; store-hours CRUD, holiday overrides, special closures and overnight-hour semantics remain incomplete | P25 / P30 |
| GAP-172 | High | OPEN | Store address geocoding, coordinate validation, customer location permission flow and verified distance accuracy have not been implemented or tested | P25 / P28 |
| GAP-173 | Medium | RESOLVED | P295 replaces sequential tenant scans with a shared denormalized full-text/filter projection, source-table synchronization, daily impressions/clicks and click-through ranking. Load/query-plan validation remains deferred under GAP-174. | P25 / P295 |
| GAP-174 | High | DEFERRED | P295 source implementation is delivered. User has deferred migration/rollback, PostgreSQL/RLS, geo-filter/query-plan/load and browser/mobile E2E acceptance to the local validation window. This is not a source implementation gap. | Owner validation / release gate |


## P26 — Marketplace Ordering gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-175 | High | PARTIAL | Authenticated existing-account invitation linking is implemented with contact match and transactional membership/profile writes; database concurrency, RLS isolation, invitation replay and production identity verification tests remain | P26 / CI |
| GAP-176 | High | PARTIAL | Common customer app now connects marketplace discovery to the existing single-store catalogue/cart/COD checkout/order tracking flow; web storefront checkout continuity and complete cross-client runtime verification remain | P26 |
| GAP-177 | Critical | PARTIAL | P298 adds direct Razorpay Standard Payment Link sessions for authenticated and guest checkout, hosted redirect, signed callback/webhook confirmation, provider fetch verification, local payment-status polling and retry recovery. P299 adds provider refund initiation/status webhooks and unknown-outcome reconciliation. P300 adds chargeback accounting for commerce disputes and evidence retention/legal holds. P311 adds a durable governed scheduled Payment Link/payment reconciliation worker with retry checkpoints and safe late-capture convergence. Automated refund/chargeback orchestration, settlement reconciliation and provider/runtime acceptance remain. | P26/P29/P298/P299/P300/P311 |
| GAP-178 | High | PARTIAL | P189/P303 add authoritative delivery profile, fee, service-zone and slot-capacity foundations; P305/P316/P317 add validated polygon/multipolygon zone matching and Store Admin map editing; P309 adds recurring slots and closure dates. Address verification, cross-store fulfilment qualification and advanced holiday/cutoff acceptance remain. | P28 |
| GAP-179 | High | DEFERRED | Marketplace checkout, tenant isolation, Expo build/device and end-to-end acceptance are owner-deferred. | CI / release gate |

P26 does not enable online payment without a real PSP session integration and does not represent discovery service-area hints as guaranteed delivery serviceability.


## P27 — Multi-store Ordering gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-180 | Critical | PARTIAL | Parent/child marketplace order saga and best-effort compensating cancellations are implemented; durable retry, outbox-driven recovery, stuck-preparing detection and operator reconciliation for failed compensation remain | P27 / P28 |
| GAP-181 | High | DEFERRED | Customer cross-store saved carts, consolidated COD delivery checkout and parent/child tracking are source-implemented. Native build, accessibility, app-restart and full device E2E validation are owner-deferred for local execution; no device acceptance is claimed | Owner local validation |
| GAP-182 | Critical | PARTIAL | P288 implements multi-store parent/child allocations, seller Linked Account transfers, payment state, refund correlation and reconciliation. P312 adds sequential partial captures. P392 correlates child disputes and FX impact. P394/P395 implement lost-dispute seller-transfer recovery and future-payout receivable netting. P396 adds Superadmin recovery monitoring; P397 adds safe release for provider orders absent after repeated verification. P398 adds a platform reserve policy and immutable reserve ledger. P399 adds matured reserve maker-checker approval and idempotent Razorpay transfer release. P400 automates approved/ambiguous release reconciliation. P402 nets matured reserves against unreserved seller-dispute receivables before transferring residual cash; P406 resolves the receivable status when the full shortfall is offset. P483 adds cumulative partial reserve releases and Superadmin controls. Accounting journal mapping, provider sandbox, finance sign-off and runtime acceptance remain | P27/P29/P288/P312/P392/P394/P395/P396/P397/P398/P399/P400/P402/P406 |
| GAP-183 | High | RESOLVED | P342 implements per-store delivery serviceability, fee/tax and slot preflight; P345 validates overlapping store windows; P379 persists multi-origin fee/GST aggregation; P355 provides one idempotent multi-pickup carrier dispatch; P357/P358 provide signed tracking sync; P380 optimizes the road route and ETA; P384 converges native recipient proof; P386 verifies every store slot reservation and atomically claims all child deliveries for the same carrier run before dispatch. Runtime acceptance remains separately owner-deferred. | P28 / P386 |
| GAP-184 | Medium | PARTIAL | P373 adds freshness-validated FX quotes and immutable parent snapshots; P392 correlates dispute/transfer FX; P403 records local/settlement commission values; P407 adds per-child reconciliation of local gross to settlement gross, parent payment totals, commission/recovery/reserve arithmetic and actual seller-transfer identity/status with a Superadmin exception report. P434 adds date-effective FX conversion and balanced functional-currency journal posting for foreign-currency PSP settlement statements with immutable rate snapshots and explicit realized FX gain/loss; P435 adds best-effort quote success/failure telemetry, latency/freshness observations and a permission-gated Superadmin FX provider health view; finance sign-off remains | P27/P29/P373/P392/P403/P407 |
| GAP-185 | Medium | RESOLVED | P365–P370 implement multi-store pickup planning, store hand-off, dated slots, atomic capacity reservation, mobile workflows and road-aware stop sequencing; P375 adds optional validated customer origin; P393 adds fresh signed carrier location ingestion, Google Routes TRAFFIC_AWARE path recalculation, traffic-vs-static duration, per-store ETA updates, throttled refresh and immutable route revision history. Provider API enablement and local runtime acceptance remain owner-deferred. | P27 / P28 / P393 |
| GAP-186 | Critical | DEFERRED | Marketplace parent/child migration, RLS, concurrency and compensation failure-injection acceptance are owner-deferred. | CI / release gate |
| GAP-187 | High | PARTIAL | P301 adds persisted checkout context and per-child saga checkpoints, leased idempotent child replay, stale `preparing` parent recovery, retry scheduling, compensation retries and Superadmin recovery. P313 adds an RLS-protected legacy review queue and MFA-protected evidence-based disposition for missing-context parents; recorded child activity is never auto-closed and must be compensated or escalated. Runtime/RLS/concurrency and operator acceptance remain deferred | P27 / P301 / P313 |
| GAP-188 | Medium | RESOLVED | P302 adds a read-only Superadmin cross-store parent-order console with child-store/order references, saga checkpoints, recent parent events, bounded search and SELECT-only platform-permission-gated RLS visibility. Local RLS/API/browser acceptance remains owner-deferred. | P27 / P30 / P302 |

P27 explicitly rejects mixed currencies and restricts multi-store checkout to COD delivery. It does not claim atomic distributed transactions: child orders commit in tenant transactions and compensation is best-effort. Any failed compensation is persisted as `compensation_required=true` for follow-up.


## P28 — Delivery Platform gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-189 | Critical | DEFERRED | Delivery schema, serviceability, fee calculation, slot capacity reservation and lifecycle source are implemented. PostgreSQL migration/RLS, checkout transaction, concurrency and failure-injection acceptance are owner-deferred for local execution | Owner local validation |
| GAP-190 | High | DEFERRED | Customer mobile source supports optional GPS, slot selection, fee preview and tracking. Expo dependency installation, native permission/device GPS accuracy and checkout E2E acceptance are owner-deferred for local execution | Owner local validation |
| GAP-191 | High | RESOLVED | P303 delivery profile/service-zone and dispatch workspace; P304 driver availability; P305 polygon geofences; P314 onboarding; P315 weekly shift templates and timezone-aware generation; P430 idempotent leave/unavailability exceptions with assignment enforcement; P431 durable 24-hour/2-hour shift reminders and email outbox delivery. Runtime/provider/mobile operational acceptance remains owner-deferred. | P28/P30/P303/P304/P305/P314/P315/P430/P431 |
| GAP-192 | High | PARTIAL | P290 provides the dedicated Expo driver mobile app with secure token storage, job lifecycle, offline GPS queue/replay, background tracking and OTP/photo/signature POD. P304 adds store-managed availability/leave windows and assignment-time enforcement. P314 adds hashed driver invitations, authenticated acceptance, store membership activation and profiles. P315 adds weekly local-time shift templates with timezone-aware availability generation, overlap handling and idempotent occurrence keys. P415 queues an idempotent driver invitation email to the active tenant member with the single-use token, store and expiry details. SMS delivery, DST/device acceptance and operational mobile validation remain | P28 / P30 / P290 / P304 / P314 / P315 |
| GAP-193 | Medium | DEFERRED | Polygon/MultiPolygon service-zone validation, checkout matching and Store Admin map editing are source-implemented. Map-provider configuration, browser map behaviour and local acceptance are owner-deferred | Owner local validation / map provider configuration |
| GAP-194 | High | PARTIAL | P306 adds workload-balanced multi-driver dispatch and atomic assignment. P318 adds configurable OSRM road-duration/distance matrix routing for route previews and per-driver stop sequencing, with explicit straight-line fallback when unavailable. Live traffic, continuous dynamic reassignment monitoring and advanced shift-calendar automation remain | P28 / P30 / P306 / P318 |
| GAP-195 | High | PARTIAL | P290 provides OTP-verified photo/signature proof and immutable delivery completion evidence; P308 exposes proof metadata and issue review. P319 adds idempotent delivery assignment/status/cancellation notifications to verified contacts and active push devices through the notification outbox. Provider delivery, carrier/device acceptance and operational runtime remain deferred | P28 / P290 / P308 / P319 |
| GAP-196 | High | PARTIAL | Generic configurable HTTPS carrier shipment creation, lookup, tracking, label download and signed webhook ingestion are implemented; P333 adds bounded response parsing and safe label streaming. P769 adds native Shiprocket order/AWB/pickup/label/tracking/cancellation/NDR, serviceability/rate selection, tenant-encrypted credentials with key rotation, x-api-key webhook auth, channel-order recovery for ambiguous creates, Store Admin/Superadmin monitoring and account-statement settlement import with maker-checker journal posting. P771 working branch adds native Delhivery B2C credentials, serviceability, manifestation, tracking, labels, pickup, cancellation, supported NDR actions, scan-push webhook auth and admin workflows; multiple HSN codes are mapped one per order unit and require provider staging acceptance. P771 is not merged or certified. Additional named direct-carrier connectors, provider sandbox certification and runtime acceptance remain. | P28 / P30 / P769 / P771 |
| GAP-197 | Medium | RESOLVED | P309 weekly recurring schedules and booking cutoff; P319 durable slot reminders; P409 idempotent bulk holiday import; P422 partial-day blackout windows; P424 date-specific special-hours overrides; P425 annual fixed-date/nth-weekday closure templates; P427 bounded configured HTTPS ICS holiday-feed import with all-day parsing and idempotent full-day import. Runtime provider configuration and local acceptance remain owner-deferred. | P28/P30/P309/P319/P409/P422/P424/P425/P427 |
| GAP-198 | High | PARTIAL | P354 adds tenant-safe consolidated parent runs and route preview; P355 adds idempotent multi-pickup dispatch; P356 adds provider lookup reconciliation; P357 adds signed carrier webhooks/per-leg state; P358 mirrors external carrier state into each child tenant; P376 adds MFA-protected store confirmation into native picked_up/in_transit lifecycle; P380 persists optimized per-leg ETA/travel metrics and sends route plan to carrier dispatch; P384 atomically converges native OTP/signature/photo proof into parent delivered state; P386 coordinates slot reservation/dispatch claims; P387 adds idempotent provider cancellation and lookup recovery; P769 adds native Shiprocket cancellation, tracking recovery and provider operations monitoring. P770 adds a two-person, recent-MFA exceptional release workflow with fresh cross-tenant no-active-provider proof and immutable audit events. Named carrier certification, provider sandbox acceptance and deferred local concurrency/runtime acceptance remain | P28 / P387 / P769 |

P28 delivery checkout requires an enabled store delivery profile and an active matching service zone. It does not treat P25 discovery hints as authoritative. Slot capacity is reserved transactionally where a slot is selected, and can be made mandatory per store. GPS coordinates are required for radius, maximum-distance and per-kilometre fee policies; city/postal zones can work without GPS.

| GAP-199 | High | RESOLVED | Checkout persists delivery taxable value and GST component snapshots separately on the order; customer order detail now exposes a printable delivery tax summary; finance posting separates delivery service revenue (4010) and posts delivery CGST/SGST/IGST/cess to output tax liabilities. Statutory GST/legal certification remains owner-deferred. | P29 / P307 |


## P29 — Integrated Finance gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-200 | Critical | DEFERRED | Tenant-scoped chart of accounts, fiscal periods, double-entry journals, source posting, GST ledgers, supplier AP, settlement and commission journals are implemented in source. Migration/RLS/trigger, live ledger and finance integration verification are owner-deferred for local execution | Owner local validation |
| GAP-201 | High | PARTIAL | P214 adds durable tenant-scoped finance posting outbox, leased retries/dead letters and missing-source reconciliation for supported POS/commerce source types. Automatic event enqueue coverage for every lifecycle transition, full source convergence and runtime worker acceptance remain. | P29 / P30 |
| GAP-202 | High | RESOLVED | P405 adds a tenant-scoped Finance Control Tower aggregating AP/overdue invoices, maker-checker approvals, settlements, draft journals, unmatched bank lines, posting outbox, inventory cost coverage, trial balance, financial statement and GST summary, with prioritized next actions above existing detailed workbenches | P29/P202/P405 |
| GAP-203 | High | PARTIAL | GST output/input ledgers, rate-wise and HSN/SAC summaries, classification coverage/backfill, input-tax exception review, RCM applicability/assessment/accrual/payment evidence, ITC review/reversal journals, return adjustments, preparation pack and GSTR-1/GSTR-3B source-readiness matrices are implemented. P473 adds encrypted tenant GSP connector configuration, independent MFA approval and readiness-gated immutable return snapshots with SHA-256/idempotency/review.  P475 adds a tenant-maintained source-referenced effective-dated HSN/SAC/UQC catalogue and POS/ecommerce matching report, not official government certification.  P476 integrates the tenant catalogue match into GSTR-1 readiness blockers and audited pack; still not official government certification.  P477 adds supplier invoice UQC capture, purchase catalogue matching and audited-pack review warnings; supplier-entered values remain unverified.  P478 adds immutable independently reviewed GSTR-3B ITC utilization previews to the audited preparation pack; opening credit ledger remains user-entered and calculation preliminary.  P479 adds reviewed opening electronic cash ledger and tax-liability evidence to the GST pack; portal values remain manually transcribed and unverified.  P480 adds component-level preliminary cash coverage/shortfall reconciliation in the audited pack.  P481 adds credit/debit direction and prior-period chronology guards plus output/input adjustment reconciliation.  P482 adds blocker-gated source-snapshot sign-off and binds submission preparation to the approved review ID. Still outstanding: official statutory code/UQC validation, complete statutory rules/adjustments, manual unverified provider receipt evidence lifecycle (P474) is source-implemented; provider-specific GSP protocol, callback signature verification, authoritative GSTN acknowledgement, challan/CIN verification, actual filing, e-invoice/e-waybill and external acceptance. | P29 / P30 |
| GAP-204 | High | PARTIAL | Supplier invoice/payment maker-checker approval; effective-dated TDS rules; verified lower/nil certificates; supplier-portal submission/listing, dedicated supplier portal UI and P377/P378 certificate calculation corrections are implemented. P382 adds encrypted PAN capture and MFA maker-checker manual finance review; P383 adds masked-PAN TDS register export; P388/P390 add PAN-aware rule selection and server-authoritative withholding calculation; P389 exposes policy configuration and audited CSV download in Store Admin. P436 adds encrypted foreign TIN identity capture, supplier-portal submission and MFA maker-checker finance review. P438 adds encrypted PDF/PNG/JPEG evidence upload, tenant-isolated storage, finance MFA review and document-required certificate verification. P440 adds PO/GRN match exception review, historical backfill, maker-checker decisions and payment/cost-variance gates. Government issuer verification, official eTDS/FVU filing and statutory return acceptance remain | P29 / P390 |
| GAP-205 | High | PARTIAL | PSP settlement batches reconcile confirmed payment/refund allocations; bank statement import and auto/manual matching exist. P329 adds partial source allocations across batches and P330 fixes exact replay handling. Live bank feeds, broader statement automation, chargeback/dispute settlement and runtime provider acceptance remain. | P29 / P30 |
| GAP-206 | Critical | PARTIAL | P29/P273 implement FIFO cost layers, movement consumption and automatic COGS; P284 adds opening-cost seeding, landed-cost and supplier-invoice variance allocation; P389 adds perpetual moving-average valuation; P404 refreshes it after layer/adjustment mutations; P408 supports governed partial opening-cost backfill for uncosted current on-hand. Historical uncosted movement reconstruction and evidence-backed legacy cost reconciliation remain | P29/P273/P284/P389/P404/P408 |
| GAP-207 | High | RESOLVED | P403 adds an idempotent platform-side marketplace commission subledger for every captured and transfer-reconciled child allocation, preserving local/settlement currency commission amounts, FX source/rate, recovery offset, reserve and seller transfer; Superadmin has consolidated cross-tenant commission summaries and store-level detail | P288/P373/P403 |
| GAP-208 | High | PARTIAL | P283+ add effective-dated tenant FX rates, functional-currency conversion, supplier invoice/payment FX snapshots and realized FX journals. Multi-currency marketplace settlement/consolidation, unrealized FX revaluation and external rate-source governance remain. | P29 / P30 |
| GAP-209 | High | PARTIAL | Delivery profiles now support service tax codes and destination-state GST snapshots in checkout and finance postings; existing-store configuration, migration/runtime tests, tax code governance and refunds/credit-note adjustment remain | P29 / CI |
| GAP-210 | High | PARTIAL | Fiscal period close blocks draft journals and P416 adds hard gates for unmatched bank statement lines, unreconciled PSP batches, open cash shifts, unmatched cash movement-to-GL records, pending safe-custody drops and unmatched cash deposits; P420 also blocks cash POS bills/refunds whose posted journals do not exactly match cash-on-hand debits/credits. P417 adds MFA maker-checker period reopen requests; annual-close periods require reversal of the closing journal before reopening. Runtime acceptance remains owner-deferred | P29 |
| GAP-211 | High | PARTIAL | POS return/exchange COGS and exchange-return journals exist. P364 adds ecommerce restocked-return COGS reversal; P507 adds disposed-return cost reclassification. P541/P542 add recoverable exchange return COGS/disposal and replacement-sale journal orchestration; P543 adds lifecycle financial reconciliation; P544-P546 add backlog processing, worker and retry governance. P547/P548 add guest payment/POD and settlement/refund visibility. P549/P550 add exchange refund/payment reconciliation workers. P551-P553 add carrier booking, tracking polling and ambiguous-booking recovery. P554/P556 add lease-safe tracking worker recovery/source integrity. P555 adds Store Admin exchange inspection, restock/disposal, replacement fulfilment, inventory issue and carrier booking UI. P557 completes carrier/tracking/dispatched metadata consumed by that UI. Remaining work: provider/finance exception remediation, end-to-end guest/POD/settlement acceptance and runtime certification. | P29 / P30 / P272 / P320 |
| GAP-212 | Medium | RESOLVED | P391 adds an idempotent tenant-scoped journal reversal request, distinct MFA-protected maker-checker approval, controlled reason codes, open-fiscal-period enforcement at posting, append-only review evidence and reversal-of-reversal prevention. Original posted entries remain immutable and the reversal is posted as a separate linked journal. Local migration/RLS/build and accounting acceptance remain owner-deferred | P29/P391 |
| GAP-213 | High | PARTIAL | P361 adds audited trial-balance, posted journal, Tally XML, Zoho CSV, GST purchase, TDS and provider-settlement exports. P363 adds a line-level GST outward sales register covering posted POS invoices, completed paid/refunded ecommerce invoices and separately identified delivery-service tax lines. GST return/credit-note adjustment packs, HSN/SAC statutory classification, e-invoice/e-way bill integrations, filing-provider submissions and certified import-template acceptance remain. | P29 / P30 / P363 |
| GAP-214 | Critical | PARTIAL | Durable tenant-scoped finance posting outbox, idempotent source events, SKIP LOCKED leased worker, append-only attempt history, bounded retries/dead letters, MFA operator requeue and missing-source reconciliation are implemented. PostgreSQL/RLS, multi-worker/restart, production alerting and runtime acceptance remain. | P29 / P30 / P272 |
| GAP-215 | Medium | PARTIAL | Outward POS and ecommerce GST summary now includes HSN/SAC, effective tax component rates, reverse-charge/treatment flags and supplier/place-of-supply states; input tax, statutory GSTR reconciliation and delivery-fee aggregation remain | GR-12 |
| GAP-216 | High | PARTIAL | Tenant-scoped bank statement import, line history, auto-match and manual match APIs/UI are implemented; P410 adds an age-bucketed unmatched-item work queue with debit/credit totals, statement/account references and oldest-first review. P413 adds MFA-protected cash movement-to-GL journal matching; P419 adds per-shift POS cash tender/refund source-to-GL amount and journal matching summaries. Automated bank feeds and runtime reconciliation acceptance remain. | P29 / P30 |
| GAP-217 | High | PARTIAL | P29/P273 provide cost-layer issue, transfer and COGS posting; P284 adds opening-cost seeding, landed-cost and supplier-invoice variance allocation; P364 adds ecommerce return COGS reversal; P389 adds the perpetual moving-average read model; P404 refreshes positions after layer/adjustment mutations; P408 seeds only the exact uncosted remainder while preserving existing same-currency layers. Historical uncosted issue reconstruction and legacy movement cost evidence remain | P29/P273/P284/P364/P389/P404/P408 |
| GAP-218 | High | DEFERRED | Section F source finance functionality is implemented; backend semantic typecheck, PostgreSQL migration/RLS/trigger tests, journal/source-posting concurrency, supplier/settlement/valuation/commission API integration and finance E2E are owner-deferred for local validation. No runtime acceptance is claimed | Owner local validation |

P29 enforces one tenant functional currency. Stores and source transactions in another currency cannot be posted until FX support is implemented. Non-zero delivery fees now require a service tax code and effective destination-state service GST rate; existing stores must configure this before fee-bearing delivery checkout is used. P29 source posting is explicit/API initiated and does not claim automatic posting or live statutory compliance.


## P30 — SaaS Commercialization gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-219 | High | PARTIAL | Plan catalogue, normalized entitlements and usage-event enforcement are implemented; comprehensive middleware coverage for every feature/API and concurrent quota reservation remain | P30 / release |
| GAP-220 | High | PARTIAL | Subscription invoice and payment-attempt records plus signed callback confirmation are implemented; provider checkout/session creation, retries, refunds and automated reconciliation remain | P30 |
| GAP-221 | High | PARTIAL | P274/P275 add GST-calculated subscription invoices, renewal/dunning automation and credit-note/refund ledger settlement. P276 adds immediate upgrade proration invoices, downgrade credit notes and period-end plan changes. Hosted checkout, refund-provider, runtime and statutory acceptance remain | P30 / P274 / P275 / P276 |
| GAP-222 | High | PARTIAL | P275 adds a scheduled lifecycle worker for renewal invoices, overdue/grace transitions, trial expiry, period-end cancellation, tenant suspension and payment-triggered reactivation; provider/runtime and recovery acceptance remain pending. Tenant suspension/closure revokes only affected tenant-session access through GR-01 | P30 / GR-01 / P275 |
| GAP-223 | Medium | PARTIAL | P411 adds actual DNS TXT challenge verification for tenant domains and returns the exact record name/value during registration. Automated TLS issuance, edge routing and final custom-domain activation remain | P30 |
| GAP-224 | High | RESOLVED | P293 completes the Superadmin SaaS administration workspace with tenant listing and lifecycle controls, subscription plan changes, tenant usage/entitlement visibility, platform invoice/finance and billing operations, and notification/on-call operational panels. Local browser/API/database acceptance remains separately deferred. | P30 / P293 |
| GAP-225 | Critical | PARTIAL | P274 adds a platform-owned immutable GL, invoice/payment/credit-note/refund settlement journals, effective-dated SAC GST snapshots, place-of-supply CGST/SGST/IGST, GSTR-1 detail exports and an IRP/GSP submission queue with signed-result callbacks. P277 adds signed refund failure callbacks, failure audit and provider event/payload/entity replay protection. Live IRP/GSP/refund-provider connectivity, statutory filing/acceptance, e-invoice cancellation and final tax/legal sign-off remain | P274 / P277 / Finance / compliance |
| GAP-226 | High | DEFERRED | Subscription lifecycle, webhook, invoice, quota concurrency, PostgreSQL migration and Superadmin browser runtime acceptance are owner-deferred for local validation. Source delivery is tracked separately; no runtime acceptance is claimed | Owner local validation |
| GAP-227 | Medium | PARTIAL | P275 queues idempotent transactional email notices for renewal invoices, due reminders, overdue/grace/suspension, trial expiry and reactivation through the existing notification outbox. Live email-provider delivery, template localization and runtime acceptance remain pending | P275 / notifications |


## Post-P30 runtime hardening findings (RH-01)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-228 | High | DEFERRED | Committed pnpm lockfile generation is blocked on owner-approved dependency resolution, pinned registry/provenance and frozen-install evidence under the existing GR-07 governance. Do not fabricate a lockfile; owner-authorized local generation and verification are deferred | Owner approval / local dependency workflow |

The RH-01 source review corrected the P30 platform plan permission inheritance, repaired the payment-adapter secret example formatting, and aligned CI with pnpm 10 while adding API tests, documentation and static release-preflight steps. Runtime migration/API verification remains blocked until a PostgreSQL/Redis environment and dependencies are available.


## Post-P30 runtime hardening findings (RH-02)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-229 | High | DEFERRED | CI source-check workflows are defined, but frozen dependency installation is blocked by GAP-228's owner-approved lockfile/provenance workflow. CI execution and service-backed checks are owner-deferred; no reproducible-install claim is made | Owner approval / local dependency workflow |

RH-02 deliberately did not fabricate a pnpm lockfile. Corepack could not download pnpm 10.0.0 because registry DNS resolution failed (`EAI_AGAIN`). The dependency preflight now fails with an actionable message before install; after a maintainer commits the generated lockfile, CI must be rerun and failures remediated.


## Post-P30 runtime hardening findings (RH-03)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-230 | Critical | DEFERRED | Ordered migration runner, checksum ledger and PostgreSQL/PostGIS + Redis CI service job are implemented. Actual CI execution, SQL remediation, tenant RLS/immutability/rollback/concurrency tests and existing-database baseline validation are owner-deferred for local execution | Owner local validation |

RH-03 adds a clean-database migration runner that atomically records each migration checksum and rejects historical migration drift. The current execution environment lacks PostgreSQL/psql, Docker and Redis, so no live database result is claimed. Existing databases must not be run through the clean-database runner until a reviewed baseline procedure is provided.


## GR-04 remediation history
- GR4-01 delivered stocktake/cycle-count APIs, tenant-isolated schema, count snapshots, variance posting and transactional finalization. GAP-049 moved to RESOLVED (source).
- GR4-02 delivered reservation fulfillment and bounded expiry processing worker; GAP-043 and GAP-052 remain PARTIAL because commerce/order cancellation integration and runtime verification are outstanding.
- GR4-03 delivered adjustment reason codes, configurable approval thresholds, distinct approver workflow, append-only decision audit and request fingerprint enforcement across core stock movements, transfers and reservations. GAP-044 and GAP-047 moved to RESOLVED at source level.
- GR4-02 delivered reservation fulfillment and bounded expiry processing worker; GAP-043 and GAP-052 remain PARTIAL because commerce/order cancellation integration and runtime verification are outstanding.
- GR-04 remains IN PROGRESS; other inventory and warehouse gaps remain open/partial.

## Supplemental gap register entries

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-234 | High | RESOLVED | Invitation delivery is queued in the transactional notification outbox; generic provider worker supports leases, idempotency, exponential retry and terminal failure; signed, replay-protected delivered/bounced/complaint callbacks update delivery status. Provider credentials and live delivery validation are deferred | GR-02 |
| GAP-235 | High | RESOLVED | Tenant administration UI supports organization/store onboarding and lifecycle, invitation management, catalogue lifecycle, product CSV preview/commit, bounded product/category/variant bulk imports and CSV exports; activation checks require active tax code, effective tax rate and active price-list coverage for every active variant | GR-02 |
| GAP-236 | Medium | RESOLVED | P371 adds organization-level configurable invitation approval, tenant-owner approver permission, MFA-protected approve/reject, requester self-approval prevention, email delivery only after approval and acceptance blocked until approval. | GR-12 / P371 |

## Gap remediation history — GR-01

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-231 | High | RESOLVED | Refresh-token generation history, transactional rotation and replay-triggered session revocation implemented; runtime integration verification remains deferred | GR-01 |

GR-01 implementation is COMPLETE at source level. MFA login enforcement and step-up, tenant/platform/store RBAC administration and enforcement, one-time platform administrator bootstrap, shared distributed request throttling, append-only security events, refresh-token replay protection, and tenant-scoped session revocation have been delivered. Runtime database execution, semantic typecheck/build, integration tests, RLS tests and E2E remain deliberately deferred to the user's later local validation window; the related verification gaps remain OPEN/PARTIAL and are not counted as functionally resolved.


| GAP-232 | Medium | RESOLVED | Tenant-scoped session access revocation is implemented in tenant.revoked_session_access; suspension blocks existing sessions only for that tenant, preserves other tenant sessions, and requires a fresh login after reactivation. | GR-01 |



| GAP-233 | High | RESOLVED | MFA is enforced during password login through a five-minute one-time challenge, recovery codes are single-use, MFA assurance survives refresh, and sensitive RBAC mutations require MFA step-up; trusted-device bypass is deliberately not offered. | GR-01 |

### GR-01 final implementation closeout

- MFA login: password login returns a five-minute signed challenge for MFA-enabled users; challenge IDs are persisted and consumed once; successful MFA creates an MFA-assured session. Refresh preserves MFA assurance.
- MFA step-up: sensitive tenant, store and platform role mutations require an MFA-assured access token. Trusted-device remembering is intentionally not offered.
- RBAC: tenant role create/list, permission catalogue, tenant member role assignment, store member role assignment, platform role create/list and platform user role assignment are implemented with persisted database checks and audit events.
- Bootstrap: `pnpm security:bootstrap-admin` requires an active user UUID and refuses to run after a platform role exists; transaction advisory lock serializes concurrent bootstrap attempts.
- Rate limiting: authentication endpoints use an atomic PostgreSQL shared bucket store so multiple API instances share counters. This replaces the process-local limiter; Redis is not required for correctness.
- Security audit: security events are persisted separately and append-only; audit/security records reject update/delete operations. Retention/export controls remain a broader operational limitation tracked outside GR-01.
- Tenant sessions: tenant suspension/closure revokes only the affected tenant's existing session access; other tenant sessions for the same user remain valid. Reactivation requires a new login for the affected tenant.
- Migrations added: `202611250033-gr01-security-completion.sql`, `202611250034-gr01-audit-immutability.sql`, `202611250035-tenant-scoped-session-revocation.sql`.



## Gap remediation history — GR-02 (initial delivery)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR2-001 | High | RESOLVED | Organization status/archive lifecycle and tenant-scoped organization member management APIs delivered; external tenant invitation workflow remains GAP-020/GAP-029 | GR-02 |
| GR2-002 | High | RESOLVED | Store profile, address and seven-day operating-hours APIs delivered with transactional writes and audit events | GR-02 |
| GR2-003 | High | RESOLVED | Product activation guard validates tax code, active variant, active category/brand and active base UOM | GR-02 |
| GR2-004 | Medium | PARTIAL | Product/category/brand lifecycle APIs delivered; bulk category/product import/export, variant lifecycle and full UI workflows remain | GR-02 |

GR-02 is IN PROGRESS. This increment is a source implementation delivery. PostgreSQL migration execution, semantic typecheck/build, API integration, RLS isolation and browser E2E remain deferred by user request and are not represented as passed.


## Gap remediation history — GR-02 increment 2

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR2-005 | High | RESOLVED | Organization invitation creation, hashed one-time token, expiry, authenticated email-matched acceptance, revocation and tenant RLS delivered; outbound email delivery remains GAP-234 | GR-02 |
| GR2-006 | High | RESOLVED | Product variant create/read/update/archive and multiple typed barcode lifecycle delivered with tenant uniqueness and last-active-variant protection | GR-02 |
| GR2-007 | High | RESOLVED | Store suspension/inactivation/closure now refuses transitions with open cash shifts or active commerce orders; reopening requires active organization | GR-02 |


## Gap remediation history — GR-02 increment 3

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR2-008 | High | PARTIAL | Superadmin administration workspace adds tenant-authenticated organization, store, product, category and brand listing/lifecycle controls; full store onboarding and invitation administration UX remain GAP-235 | GR-02 |
| GR2-009 | High | PARTIAL | Bounded product JSON bulk import (up to 500 records with per-row outcomes) and CSV export delivered; bulk category/variant import/export and richer mapping/preview remain GAP-235 | GR-02 |

GR-02 final status: COMPLETE (source implementation). Bulk operations use independent row transactions and return per-row outcomes; they are not all-or-nothing batches. CSV exports are bounded to 10,000 rows. Runtime/database/provider/E2E validation remains deferred. GAP-236 is an optional invitation approval policy workflow assigned to GR-12.


| Status | Current count |
|---|---:|
| OPEN | 96 |
| PARTIAL | 98 |
| RESOLVED | 39 |
| DEFERRED | 2 |
| Outstanding | 196 |
| Total register rows | 235 |


## GR-07 — Increment GR7-05 progress
- POS checkout stock reservations now expire after configurable TTL; dedicated worker cancels fully unpaid pending bills transactionally, releases stock and serial holds, and marks pending tenders failed.
- Generic inventory expiry deliberately skips bill reservations so it cannot orphan a pending POS bill. Expired partially-paid bills are recorded in a tenant-isolated recovery queue with list and MFA-protected resolve/reject APIs.
- GAP-095 and GAP-108 remain PARTIAL because provider-side automated settlement/refund recovery and customer alerts are not yet complete.

## GR-07 — Increment GR7-04 progress
- Refund confirmations automatically post a balanced POS refund journal in the same transaction; the journal is idempotent by refund-intent source identity.
- Late payment captures after cancellation/closure are retained in a tenant-isolated reconciliation queue, with list and MFA-protected resolution APIs.
- GAP-107 and GAP-108 advanced OPEN → PARTIAL. No other gap status changed.


### GR7-06 progress note (2026-11-25)
- Added signed provider refund failure callback, immutable provider failure event evidence, exact-event replay protection, persisted failure reason/time and failed-intent recovery index.
- Failed refund attempts are not silently reset: an operator/provider retry must create a new refund intent with a fresh idempotency key. Provider-specific SDK execution and automatic retry/backoff are still not implemented.
- GAP-102 remains PARTIAL. No status-count changes in this increment; source-level tests and static checks do not constitute PostgreSQL/provider runtime acceptance.


### GR7-07 progress note (2026-11-25)
- Added optional blind-close mode requiring a denomination breakdown entered by the shift owner and exact reconciliation to the separately submitted counted-cash amount.
- Shift closure now persists an immutable, tenant-isolated evidence snapshot in the same transaction, including counted/expected cash, variance, denomination lines, cashier and supervisor approval reference. Shift reports expose the evidence. GR7-07 also corrected over-escaped cash minor-unit validators for denomination, handover and deposit endpoints.
- Migration `202611250055-gr07-cash-blind-close-evidence.sql`; GAP-112 remains PARTIAL. No status-count changes; safe custody and runtime acceptance remain.


### GR7-08 progress note (2026-11-25)
- Added `POST /billing/exchanges/quote`: validates the original bill, return quantities net of prior posted adjustments, duplicate line constraints and store/currency ownership; replacement lines use the existing POS pricing and tax quote engine.
- Return value is prorated using integer minor-unit arithmetic. The preview classifies the net as customer due, customer refund or even and explicitly states that no return, bill, stock, tender or refund is posted.
- GAP-101 remains PARTIAL because this is a preview/preflight only; atomic exchange posting, original-tender settlement and exchange receipt are still outstanding. No gap status changed.
- Register counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding).

### GR7-09 implementation note (2026-11-25)
- Safe-drop movements now create linked custody intake records; a separate authorized receiver must accept/reject with amount evidence. Accepted amounts must match the safe-drop amount. Immutable decision events and Z-report visibility are added by migration 056.
- GAP-112 remains PARTIAL pending live PostgreSQL/RLS and cashier-to-receiver acceptance, full bank deposit evidence/variance and multi-drawer handover. No gap status changes; current counts remain 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED.


### GR7-10 / P34 — transaction-composable refund intent creation
- `createRefundIntent` accepts an optional caller-owned Sequelize transaction, allowing refund-intent persistence and validation to join a future exchange transaction. Tenant advisory-lock idempotency replay checks are retained.
- Caller-owned transaction lifecycle remains with the orchestrator; standalone callers remain compatible. This creates a composable pending-refund primitive only, not a completed refund or atomic exchange.
- GAP-101 remains PARTIAL. No status-count changes: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding of 194).


### GR7-10 / P35 — atomic exchange database orchestrator
- Added a service-level orchestrator using one tenant-scoped transaction for the return adjustment, replacement checkout and optional pending refund intent. Exchange-scoped advisory locking and derived child idempotency keys are used.
- This is database posting orchestration only. There is no HTTP/UI wiring, durable exchange aggregate, quote-to-post validation, completed refund/provider settlement, exchange journal/receipt or runtime atomicity proof. GAP-101 remains PARTIAL.
- Counts unchanged: 194 unique gaps; 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding.


### GR7-10 / P36 — exchange API route
- Added a validated `POST /billing/exchanges` endpoint using the atomic service orchestrator; same-store validation and authenticated supervisor identity are enforced.
- No parent-level durable exchange record, quote-to-post equivalence, settlement reconciliation, exchange receipt or runtime proof yet. GAP-101 remains PARTIAL.
- Counts unchanged: 194 unique gaps; 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding.


## GR-07 — P38 exchange settlement and accounting progress (2026-11-25)
- Atomic exchange parent persistence and quote-to-post checks now use the existing migration 057 aggregate table; return and replacement operations are composed under one tenant transaction.
- Net settlement is represented by a tenant-scoped exchange-credit row. Customer tenders cover only the net due; even exchanges can complete without collecting a tender; customer refunds are only the residual amount and remain tied to a confirmed original tender.
- Exchange return and replacement accounting use the customer-refunds-payable control account; confirmed residual refunds settle that liability. Linked exchange receipt exposes both bill receipts and audit/journal evidence.
- Migration 058 adds `billing.exchange_bill_credits` with forced tenant RLS. GAP-101 remains PARTIAL until database/provider/runtime acceptance. No gap count change is claimed.


## GR7-10 / P39 — provider callback replay integrity (2026-11-25)
- Payment confirmation now checks the persisted provider event identity before treating a callback as a replay. A matching event must have the same tender, provider reference, payload hash and event type.
- Refund confirmation applies the same exact-event rule against refund intent, provider reference, payload hash and event type. Reusing an event ID with changed content fails closed.
- A distinct new provider event for an already-confirmed tender/refund is surfaced as reconciliation-required instead of being silently accepted as a replay. Provider mismatches are rejected.
- Added shared provider-event identity contract and contract tests. This is callback idempotency hardening, not proof of external payment/refund settlement. GAP-101 remains PARTIAL; counts unchanged.


## GR7-10 / P40 — durable provider callback reconciliation (2026-11-25)

- Added tenant-scoped durable reconciliation cases for payment/refund provider callbacks received under a new event ID after the underlying tender/refund is already confirmed.
- Added list/filter and recent-MFA-protected resolve/reject APIs. Review decisions are audit metadata only; they do not reverse or re-post confirmed money movements.
- Migration 059 adds forced tenant RLS and a unique provider event identity. GAP-101 remains PARTIAL pending database/runtime/provider/E2E acceptance. No gap counts are promoted.

### GR7-10 / P41 — provider settlement statement reconciliation
- Added provider settlement batch ingestion and line-level matching against confirmed payment tenders and refund intents, keyed by provider code/reference and validated by direction, exact amount and currency.
- Mismatch outcomes are explicit (`amount_mismatch`, `currency_mismatch`, `unmatched`, `ambiguous`) and retained for review. Statement imports are tenant-isolated, MFA-gated, permission-gated and idempotent.
- The workflow is deliberately read-only against financial records; automatic corrections, provider file/API ingestion, fee/net payout reconciliation and database/provider/E2E acceptance are not delivered. GAP-101 remains PARTIAL.


## GR7-10 / P42 — provider statement adapters and net payout preview
- Added a strict normalized CSV adapter and Stripe balance-transaction CSV adapter. Both produce line-level preview evidence and calculate gross credits, refunds/debits, fees, fee tax and net payout in integer minor units. Stripe row net is validated against signed amount and fee; unsupported transaction types fail closed.
- Added a permission-protected preview endpoint. Preview is non-persistent and does not post journals or mutate confirmed tenders/refunds. Provider-native export fixtures, payout-to-bank verification, controlled correction posting and database/provider/E2E acceptance remain outstanding. GAP-101 remains PARTIAL; no gap status or counts promoted.

### GR7-10 / P43 implementation update (2026-11-25)
- Provider statement reconciliation now atomically bridges matched confirmed payment/refund lines into finance settlement allocations, validates gross/refunds/fees/tax/net and operator-attested bank payout, posts a balanced PSP clearing/bank/fee journal, and links both batch records under one tenant transaction. Unmatched/ambiguous lines have a recent-MFA, evidence-backed immutable allocation resolution path to an exact confirmed source; amount/currency mismatches remain blocked. Migration 061 adds refund allocation accounting and reconciliation evidence fields.
- GAP-101 remains PARTIAL pending PostgreSQL migration/RLS/rollback/concurrency and end-to-end verification plus provider-native and bank-feed integrations. No gap status or summary count is promoted.


## P44 / GR-07 — governed refund retry scheduling and dispute lifecycle
- Added migration 062 with tenant-forced RLS retry jobs, provider dispute cases and append-only dispute events. Unique provider dispute identity prevents duplicate case creation.
- A retry can be scheduled only from a failed refund intent, with recent MFA, dedicated permission, operator note and an idempotency key. The original failed intent and provider event evidence remain unchanged. A new pending refund intent is created against the same original tender/adjustment with fresh idempotency identity; bounded backoff is 15, 30, 60, 120 and 240 minutes, with a five-attempt cap.
- Added retry queue listing and a due-job transition primitive. This phase does not execute provider network calls; dispatch remains a worker/provider-adapter integration task. New pending intents reserve the amount under existing tender/adjustment caps.
- Added provider dispute intake, source validation, unique provider dispute ID, tenant-scoped listing, constrained lifecycle transitions and append-only operator/evidence events. Dispute lifecycle does not mutate refund settlement or post journals.
- GAP-102 remains PARTIAL: provider-specific refund API execution, automated worker dispatch, external chargeback/dispute synchronization, PostgreSQL/RLS/rollback/concurrency and E2E acceptance remain.
- Register status counts are unchanged: 194 unique gaps — 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding.


### P47 register checkpoint (2026-11-25)
No gap status changes in P47. Row-level recount remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. Outstanding including deferred: 163 (active OPEN + PARTIAL: 161). GAP-102 remains PARTIAL; provider snapshot synchronization and evidence-reference APIs are source-level additions only. The historical resolved-count discrepancy (37/39 versus 31) remains open pending recovery of the earlier 235-row register and exact IDs.


## GR7-11 / P48 — signed provider dispute webhook ingestion
- Added a public, rate-limited provider dispute webhook endpoint with HMAC-SHA256 verification over raw request bytes and a dedicated secret. The tenant/provider/dispute identity in the signed body is used to resolve the matching dispute; updates still pass through the dispute lifecycle transition graph.
- Provider event replay now compares event ID, dispute ID, provider status, provider occurrence timestamp, provider dispute reference and exact raw payload hash. A reused event ID with changed content is rejected. Migration 065 persists the payload hash on append-only dispute events.
- GAP-102 remains PARTIAL: provider polling/native SDK integrations, evidence binary storage and native submission, deadline notifications, and PostgreSQL/RLS/concurrency/API/E2E runtime acceptance are not complete. No status/count promotion.


## GR7-11 / P49 — dispute evidence deadline alert queue
- Migration 066 adds tenant-forced-RLS deadline alerts with unique dispute/threshold identities. The scheduled worker creates 72-hour, 24-hour and overdue alerts idempotently for active disputes.
- Added tenant-scoped alert inbox and MFA-protected acknowledgement with append-only dispute event evidence. This provides an in-app operational queue; it does not send email/SMS or submit evidence to a provider.
- GAP-102 remains PARTIAL. No gap status or summary count is promoted. Current register counts remain 194 unique: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163.


### GR7-11 / P50 — dispute deadline notification outbox
- Newly created deadline alerts now enqueue per-recipient email/SMS notification records in `identity.notification_outbox`, with tenant scoping and stable idempotency keys. Alert creation and enqueue share one transaction.
- The notification outbox still requires configured provider delivery and runtime verification. Provider-native dispute polling and evidence upload/submission remain outstanding.
- GAP-102 remains PARTIAL. No gap status or count is promoted. Current row-level register snapshot remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


### GR7-11 / P51 — email and SMS deadline notification dispatch
- Extended the shared notification outbox worker to claim and dispatch both email and SMS rows, using independent provider URLs/API keys and the existing lease, retry/backoff, max-attempt and idempotency behavior.
- The worker only claims channels whose provider configuration is present. A 2xx response means provider acceptance, not proof of final recipient delivery.
- Deadline alert service now returns the actual number of newly inserted outbox rows, rather than assuming every alert created a notification.
- GAP-102 remains PARTIAL: native dispute polling, secure binary evidence storage, provider-native evidence submission, SMS/email delivery callback lifecycle and database/provider/E2E acceptance remain outstanding.
- No gap status is promoted. Current row-level register remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

### GR7-11 / P52 — provider polling and evidence storage
- Added configurable dispute polling adapter worker and an MFA-protected evidence upload endpoint backed by an HTTPS object-storage gateway contract. Evidence metadata is append-only and tenant-RLS protected.
- Provider-specific compatibility, deployed storage gateway, provider-native evidence submission and runtime acceptance remain outstanding. GAP-102 remains PARTIAL. No GAP status is promoted; current register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


### P53 / GR7-11 — provider evidence submission orchestration
- Added a configurable provider evidence-submission adapter contract. Stored evidence is shared with the provider only through short-lived HTTPS download URLs issued by the configured evidence storage gateway.
- Added durable submission records with evidence-set fingerprint, stable provider idempotency key, provider acknowledgement ID, attempt count and explicit submitted/failed/outcome_unknown states. Ambiguous provider outcomes are not automatically retried.
- A confirmed provider acceptance transitions an open dispute to evidence_submitted and appends dispute/submission audit events. Added tenant-forced RLS for submission records and append-only submission events.
- GAP-102 remains PARTIAL: this normalized adapter is not a certification of each provider's native SDK/API contract; deployed storage/provider credentials and full runtime acceptance remain outstanding. No status/count promotion.


### GR7-11 / P54 — evidence submission outcome reconciliation
- Added a controlled provider status lookup for evidence submissions with ambiguous/in-progress outcomes. Statuses are persisted with append-only evidence and provider submission identity validation.
- No blind resend or financial mutation is performed by reconciliation.
- GAP-102 remains PARTIAL pending provider certification and runtime acceptance. No GAP row status changed. Current register snapshot remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P60 — GR-07 closure assessment snapshot (2026-11-25)

- Row-level recount: 194 unique gap IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
- Explicit GR-07 assignment: 9 rows, all PARTIAL — GAP-090, GAP-094, GAP-095, GAP-100, GAP-102, GAP-105, GAP-107, GAP-108, GAP-112.
- GAP-102 remains PARTIAL; provider-specific certification, deployed storage/provider acceptance and PostgreSQL/RLS/concurrency/API/E2E runtime evidence remain.
- No status changes in P60. See `docs/phase-details/P60-GR7-CLOSURE-ASSESSMENT.md`.


## P63 — GR-07 GAP-102 refund callback reference integrity (2026-11-25)
- Both authenticated refund callback handlers now lock the refund intent's provider reference and fail closed on conflicting non-empty callback references before any state or financial mutation.
- Callback updates preserve previously recorded references when the incoming callback omits one. Existing pending-only state transitions and retry-job callback synchronization remain transactional.
- GAP-102 remains PARTIAL pending provider-specific certification and deployed PostgreSQL/provider/API E2E acceptance. No gap status promotion.
- Row-level register recount remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163.


## P69 — GR-07 GAP-102 refund retry event history (2026-11-26)
- Added `GET /billing/refund-retries/:jobId/events` under the existing `billing.refund.retry` tenant permission. The service verifies the job belongs to the active tenant and returns the latest bounded event window in chronological order.
- Exposes event ID/type, safe event category and summary, timestamp, HTTP status and provider reference. Raw `detail` is intentionally excluded because existing worker/provider errors and operator notes may contain sensitive or untrusted content.
- Added safe summaries for dispatch, provider outcomes, operator requeue, reconciliation and safety events. Unknown event types receive a generic summary. Provider acceptance is explicitly distinguished from financial refund confirmation.
- Reuses the existing append-only `refund_retry_dispatch_events` table and forced tenant RLS policy; no schema migration or mutation endpoint was added.
- GAP-102 remains PARTIAL pending provider certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance. Register counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P72 — GR-07 GAP-102 refund retry operator outcome handling (2026-11-26)
- Added explicit Superadmin operator messages for attempt-limit exhaustion, stale eligibility, terminal/non-pending refund intents, reconciliation races, missing jobs and provider reconciliation unavailability. Unknown errors fail to a safe refresh-and-inspect instruction.
- Action result messaging differentiates provider acceptance from financial confirmation, keeps ambiguous outcomes out of requeue, and identifies provider-reference conflicts as manual-review cases.
- After successful actions, the UI refreshes the filtered retry list and fetches the latest append-only event history while retaining the selected job. After failed actions it refreshes current job state without hiding the original error.
- No backend mutation, API route, schema change or migration. GAP-102 remains PARTIAL pending provider certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163. No status promotion.


## P76 — GR-07 GAP-102 provider-specific capability routing (2026-11-26)
- Added per-provider dispatch and status-lookup capability flags plus provider-specific normalized status aliases in `REFUND_PROVIDER_ADAPTERS_JSON`.
- Capability profiles are bound to configured provider codes. Dispatch and reconciliation fail closed on unsupported capabilities or provider-code mismatch before making a network request.
- Dispatch-enabled entries require a dispatch endpoint; status-lookup-enabled entries require a status endpoint. Status-only providers can omit dispatch endpoints.
- Reconciliation now uses the persisted provider code and provider-specific status mapping; unknown/future statuses remain unknown.
- GAP-102 remains PARTIAL pending native provider SDK/API certification and deployed PostgreSQL/RLS/concurrency/API/E2E acceptance. Register counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P87 — GR-07 automated refund-provider timeout reconciliation (2026-11-26)
- Added a bounded, aged-candidate worker for ambiguous refund retry dispatches. It delegates to the existing read-only provider status lookup and state-rechecked reconciliation service.
- No blind resend or financial confirmation is possible through this worker. Provider acceptance remains `submitted` until the existing authenticated financial callback confirms the refund.
- GAP-094/GAP-102 remain PARTIAL pending provider-specific certification and deployed runtime acceptance. GAP-095/GAP-108 remain PARTIAL; partial-payment expiry customer alerts and payment-provider timeout reconciliation remain outstanding.
- No status promotion. Register snapshot: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P89 — GR-07 payment-provider status reconciliation (2026-11-26)
- Added provider-code-bound, HTTPS-only (loopback HTTP for development) read-only payment status adapter configuration and bounded GET lookups for aged pending POS tenders.
- Added forced-tenant-RLS `billing.payment_provider_status_checks` snapshots with normalized status, provider reference/event identity, retry timing and sanitized errors. Conflicting provider references/event IDs fail closed to `unknown`.
- The worker never mutates tender, bill, stock or finance state. Even a provider `confirmed` snapshot is evidence only; authenticated callback/financial convergence remains required.
- GAP-095 and GAP-108 remain PARTIAL. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P90 — GR-07 payment provider status/callback convergence (2026-11-26)
- The authenticated payment callback now locks and compares the P89 tenant/tender provider-status snapshot before financial mutation. Failed snapshots or provider-reference/event-ID conflicts are recorded as idempotent payment reconciliation cases and do not confirm the tender, post the bill or issue stock.
- Compatible snapshots proceed only through the existing signed callback transaction, which retains provider event idempotency, amount/currency checks, late-capture/reservation handling, partial-tender aggregation and stock/bill posting atomicity. Read-only provider polling itself never posts financial state.
- GAP-095 and GAP-108 remain PARTIAL pending PostgreSQL/RLS/concurrency, provider certification and signed callback/financial E2E acceptance. No gap status promotion; counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P92 — GR-07 payment reconciliation operations UI (2026-11-26)
- Added POS desktop operator views for provider-capture conflicts and expired partial-payment recovery, with status filtering, provider snapshot evidence, bill/tender context, audited resolve/reject/resume actions and audit-history views.
- Existing backend permission and recent-MFA gates remain authoritative; no payment, stock or finance posting is performed directly by the UI.
- GAP-095 and GAP-108 remain PARTIAL pending PostgreSQL/RLS, provider certification and full financial E2E acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P93 — GR-07 payment reconciliation decision guardrails (2026-11-26)
- Provider-capture operator closure now requires a locked, terminal failed/not-found provider snapshot with matching provider identity and matching tender/case amount and currency; confirmed tenders, unresolved provider states and reference/event conflicts are blocked.
- Partial-payment recovery closure is blocked while the bill remains pending payment, pending tenders remain or active stock reservations remain. Eligible pending bills must use the existing audited reservation-resume flow.
- Accepted decisions append a sanitized structured evidence snapshot to the immutable tenant-scoped audit event in the same transaction. The POS audit-history view displays this evidence.
- GAP-095 and GAP-108 remain PARTIAL pending migration execution, RLS/concurrency/runtime acceptance, provider certification and full financial E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P94 — GR-07 partial-tender settlement finance convergence (2026-11-26)
- When the final authenticated provider callback completes a POS bill, the same tenant transaction now issues stock, posts the bill and (when tenant finance is initialized) creates the balanced POS sales journal. The journal source is `pos_bill` plus bill ID, so callback replay and the existing manual finance source-posting endpoint converge on one journal.
- A pure minor-unit guard validates bill total = taxable + tax, confirmed tender totals + exchange credits = bill total, GST components = bill tax and bill currency = finance functional currency before journal creation. The helper uses the same advisory-lock namespace as manual source posting to serialize concurrent attempts.
- If finance has not yet been initialized for a legacy tenant, payment settlement remains available and the existing finance source-posting endpoint can post the bill after bootstrap. If finance is initialized but its accounts/period/amounts are inconsistent, the enclosing settlement transaction fails closed rather than creating a partial journal.
- GAP-108 remains PARTIAL pending PostgreSQL/RLS/concurrency execution, finance runtime integration, provider sandbox certification and complete POS/stock/finance E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P95 — GR-07 late provider capture refund liability (2026-11-26)
- Authenticated late captures for a still-pending tender with exact amount/currency and no valid reservation now create an idempotent `payment_capture_recovery_obligations` record linked to the reconciliation case. Closed/cancelled bills and expired reservations are both covered; provider snapshot conflicts, unsigned callbacks, already-confirmed tenders and valid reservations are excluded.
- Added forced-tenant-RLS storage, a permission-protected read API and POS desktop visibility. The liability path deliberately does not confirm the tender, issue stock, post the bill or create a sales journal.
- GAP-108 remains PARTIAL because actual refund dispatch/confirmation, PostgreSQL/RLS/concurrency execution, provider certification and full POS/stock/finance E2E remain outstanding. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P96 — GR-07 late-capture refund dispatch (2026-11-26)
- P96 adds one deterministic, tenant-isolated provider refund dispatch per P95 late-capture liability, with append-only dispatch events, bounded worker leases and provider outcome normalization. Accepted requests remain `submitted`; ambiguous outcomes become `outcome_unknown` and are never auto-resent.
- GAP-108 remains PARTIAL pending signed provider refund confirmation/failure callbacks, refund-liability finance accounting, PostgreSQL/RLS/concurrency execution, provider certification and full POS/stock/finance E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P97 — GR-07 signed late-capture refund confirmation and finance accounting (2026-11-26)
- Dedicated HMAC-authenticated confirm/fail callbacks now validate tenant/provider/event/reference/amount/currency, persist append-only event evidence, and reject duplicate-event payload changes and contradictory terminal outcomes.
- Confirmation posts balanced liability-recognition and settlement journals in the callback transaction; failure posts liability recognition and keeps the refund payable. Customer notifications are idempotently queued.
- P95/P96 migration composite foreign-key uniqueness and P96 dynamic RLS policy SQL were corrected during source review.
- GAP-108 remains PARTIAL: pre-P97 obligations need controlled finance journal backfill, and PostgreSQL/RLS, provider certification and complete runtime E2E are deferred. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P98 — GR-07 late-capture refund recovery and historical finance reconciliation (2026-11-26)
- Added a controlled historical liability-recognition journal backfill for pre-P97 obligations. It preserves the original obligation date, checks source identity under a per-obligation advisory lock, and skips safely when finance is not initialized, required accounts are absent, currency differs or the historical fiscal period is not open. Existing posted journals are not rewritten.
- Added read-only provider status polling for submitted/unknown refund dispatches and immutable tenant-isolated lookup evidence. A provider status lookup never resends a refund or settles a liability; only the existing signed callback path can produce terminal confirmed/failed outcomes.
- GAP-108 remains PARTIAL pending execution of the backfill against real tenant finance periods, PostgreSQL/RLS/concurrency validation, provider sandbox reconciliation and complete POS/customer/finance E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P99 — GR-07 controlled late-capture refund retry (2026-11-26)
- Added recent-MFA/permission-gated operator retry for definitively failed or rejected refund dispatches, with mandatory reason, idempotency key, immutable retry history and fresh provider request idempotency identity.
- Unknown/submitted outcomes remain blocked. The dispatch worker increments a bounded attempt counter (maximum 10); signed provider callbacks remain the only confirmation authority.
- GAP-108 remains PARTIAL pending PostgreSQL/RLS/concurrency, MFA runtime, provider sandbox, customer notification and full POS/finance E2E acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P100 customer refund status convergence (2026-11-26)
- Authenticated customer refund history now unifies standard POS refunds and late-capture refund obligations using tenant/customer ownership derived from the signed-in identity. Late-capture records include provider reference, dispatch attempts and chronological append-only dispatch/operator retry events.
- Customer mobile Orders screen displays the late-capture refund timeline and distinguishes it from standard return refunds. This is read-only customer visibility; provider dispatch and retry remain operator/server controlled.
- GAP-108 remains PARTIAL pending PostgreSQL/RLS execution, customer/mobile runtime acceptance, provider sandbox and complete finance E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P101 — GR-07 customer refund notification convergence (2026-11-26)
- Operator-authorized retry now queues a customer notification transactionally with an attempt-scoped deterministic idempotency key. Signed terminal callbacks use the same attempt identity so a later failed retry does not get suppressed by an earlier failed notification.
- Notification payloads carry attempt number and customer-facing recovery guidance. Customer mobile shows concise recovery guidance and a clear retry-queued timeline label.
- No global gap status promotion. GAP-108 remains PARTIAL pending outbox delivery provider acceptance, PostgreSQL/RLS execution, provider sandbox callbacks and full customer/operator/finance E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


### P102 implementation note — notification delivery operations
P102 adds immutable notification attempt history, dead-letter lifecycle, bounded retry audit and permission-gated Superadmin delivery visibility. Runtime database/RLS/concurrency and real email/SMS provider delivery remain deferred; this does not promote GAP-108 or change global gap counts.

### P103 phase history — notification dead-letter operator recovery
- Implemented an MFA/permission-gated operator requeue action for dead-letter notification outbox records, requiring an auditable reason. Delivered, cancelled and non-dead-letter records cannot be requeued.
- Recovery retains the original outbox ID for provider idempotency, allows at most three operator recoveries and bounds the total attempt budget at 20. Actor/reason/attempt-budget history is append-only and tenant-RLS protected.
- Source/contract checks passed. Runtime PostgreSQL/RLS, concurrent recovery and real provider acceptance remain deferred. No gap status promotion; global counts remain 194 (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P104 notification provider delivery reconciliation
- Implemented signed provider-identity-bound email/SMS delivery callbacks, distinct provider delivery states, immutable tenant-scoped event evidence, replay protection and contradictory outcome rejection.
- No gap status promotion: actual database/RLS execution, provider sandbox and delivered/bounced/permanent-failure provider acceptance remain part of final runtime validation. Global totals unchanged: 194 (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P105 — GR-07 notification failure recovery & fallback (2026-11-26)
- Transient/permanent provider failure classification, bounded retry behavior, terminal-outcome retry guards, and deterministic one-shot verified cross-channel fallback dispatch are implemented. Superadmin now displays failure class and fallback state without exposing destinations.
- Fallback is deliberately fail-closed: the current identity schema has no verified-contact enrollment flow, so only trusted server-side verification can populate fallback destination fields. Tenant/operator self-attestation is not supported; fallback remains disabled until that verification workflow exists.
- GAP-108 remains PARTIAL pending verified-contact enrollment, PostgreSQL/RLS/concurrency, provider sandbox and end-to-end delivery acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P106 — GR-07 verified notification contacts (2026-11-26)

Implemented the previously missing trusted customer contact enrollment needed by P105 fallback. Customers can verify an alternate email/phone using an expiring OTP delivered through the notification outbox, explicitly opt into transactional fallback, view their verified contacts and revoke fallback. Verification challenges are HMAC hashed, tenant scoped, rate limited and attempt bounded. Contact opt-in/replacement/revocation history is append-only. Provider callbacks now resolve only active verified opted-in alternate contacts. Static checks do not close runtime acceptance: migration/RLS, concurrent challenge/verification, real email/SMS OTP delivery, provider callbacks and mobile E2E remain for final local validation. No global gap status promotion; GAP-108 remains PARTIAL and counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P107 implementation update — GR-07 notification lifecycle convergence (2026-11-26)
- Added authenticated customer-safe notification activity across primary and fallback channels, with destination/payload/provider-reference redaction; customer mobile Orders displays the activity.
- Superadmin delivery operations now include parent/fallback lifecycle tracing and explicit unconfirmed/unknown/cancelled/dead-letter distinctions.
- Added a bounded reconciliation worker that marks stale provider-accepted notifications without signed callbacks as `outcome_unknown`; it does not resend or infer delivery. Callback replay protection, deterministic child idempotency and pre-send current-consent checks remain in force.
- Migration 089 adds durable unknown-outcome evidence and lookup indexes. Source probes pass; PostgreSQL/RLS/concurrency/provider sandbox/mobile E2E remain deferred. GAP-108 remains PARTIAL. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P108 history — notification lifecycle aggregation (2026-11-26)
- Added read-only parent/fallback lifecycle aggregation and Superadmin operator-attention summary. Primary/fallback delivered, provider failure, cancellation, unknown outcome, pending and sent-unconfirmed states remain distinct.
- Aggregation does not mutate outbox records or trigger retries; provider callbacks remain the source of delivery confirmation. GAP-108 remains PARTIAL pending database/RLS, provider certification and full runtime E2E. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P111 implementation history — GR-07 notification alert routing and ownership
- Added tenant-scoped severity-to-role routing rules, active authorized operator selection, manual assignment/reassignment/handover, and immutable assignment event history. Escalation routes unowned alerts only when an eligible role member exists; current owners are preserved.
- Superadmin provides severity routing configuration and manual handover controls. Routing affects the operator queue only; it does not dispatch or retry customer notifications.
- P111 source contract 16/16 and source integration 17/17 PASS. PostgreSQL/RLS, concurrent role/worker races and full operator E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


### P112 implementation history — GR-07 notification alert on-call coverage
- Added tenant-RLS protected on-call schedules with primary/backup operators, explicit time windows, IANA timezone validation, overlap rejection and append-only schedule events. Escalation prefers eligible primary then backup, falling back to P111 severity routing without overwriting existing owners.
- P112 contract 11/11, source integration 16/16 and changed-source transpilation 3/3 PASS. PostgreSQL/RLS, concurrency, DST/browser and scheduled-worker acceptance remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P113 implementation history — GR-07 notification on-call coverage health
- Added tenant-RLS protected coverage finding records and append-only events, with detection for upcoming schedule gaps, uncovered open alerts, post-shift alert owners and overlapping operator assignments. Added idempotent refresh/resolution reconciliation, summary API and Superadmin coverage/workload view.
- Source contract 9/9 and integration 14/14 PASS. PostgreSQL migration/RLS, concurrency, DST/browser, live worker and full E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P114 implementation history — GR-07 automatic on-call shift handover
- Added automatic next-shift ownership handover for unresolved notification alerts, using active and authorized primary/backup operators for the same team role. Manual assignments and resolved alerts are preserved.
- Added immutable deterministic handover and uncovered-handover workflow events, tenant-scoped Superadmin monitoring and manual recovery through the existing MFA-gated handover API.
- GAP-108 remains PARTIAL pending database/provider and complete runtime acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


### P115 implementation update — on-call handover acknowledgement
- Source implementation adds tenant-RLS receipts, append-only acknowledgement history, incoming-operator accept/reject actions, overdue tracking and optional bounded re-escalation.
- This is implementation progress only; GAP-108 remains PARTIAL until PostgreSQL/RLS/concurrency, scheduled worker and complete operator acceptance are validated. No global gap status/count promotion.

## P116 implementation history — GR-07 handover analytics
- Implemented read-only tenant-scoped handover SLA and continuity reporting, including response/SLA rates, average/P95 acknowledgement duration, daily trend, operator/team performance, pending ageing and event distribution.
- Superadmin includes reporting filters and aggregate CSV export. No global gap status is promoted by this reporting phase; GAP-108 remains PARTIAL.

## P117 implementation history — GR-07 capacity-aware on-call routing
- Added tenant/team-scoped workload capacity policy and least-loaded eligible operator selection for automatic shift handovers and acknowledgement re-escalations. Full operators are excluded; uncovered conditions are recorded idempotently. Superadmin exposes capacity settings and workload utilization.
- Source-level contract and integration checks passed. PostgreSQL migration/RLS, cross-tenant isolation, concurrency/capacity-boundary testing, full builds and operator E2E remain deferred. GAP-108 remains PARTIAL; no global status promotion.

## P118 implementation update — GR-07 on-call capacity selection hardening (2026-11-26)
- P118 hardens the deterministic capacity-selection helper so its ranking uses the same normalized workload/capacity values as its eligibility gate. This prevents malformed zero/negative/non-finite capacity inputs from producing inconsistent utilization ordering and excludes blank operator identifiers.
- Added 16 contract cases and source integration checks. This does not change worker transaction behavior or establish live PostgreSQL concurrency safety. GAP-108 remains PARTIAL; no gap status promotion. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P120 implementation update — GR-07 worker recovery and operational resilience (2026-11-26)
- P120 adds bounded tenant-transaction retries to both automatic on-call workers for transient PostgreSQL serialization, deadlock, lock-timeout and connection failures. Each attempt uses a fresh connection, rolls back before retry, bounds transaction waits and restores in-memory counters after failed attempts. P119 advisory locking and prior protections remain intact.
- Source/contract checks pass, but live PostgreSQL fault injection, multi-worker stress, forced-RLS/cross-tenant and complete operator E2E remain outstanding. GAP-108 remains PARTIAL; no global status promotion. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P121 remediation history (2026-11-26)
- GR-07 P121 adds an opt-in PostgreSQL fault-injection harness for real advisory-lock contention and `55P03` retry recovery using a dedicated test database URL. Source checks pass; live database execution remains pending. GAP-108 remains PARTIAL. No gap status or count changes: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P122 remediation history (2026-11-26)
- GR-07 P122 adds an opt-in PostgreSQL recovery harness for real deadlock, serializable conflict and connection termination scenarios. Source checks pass; live database execution remains pending without a dedicated disposable `P122_TEST_DATABASE_URL`. GAP-108 remains PARTIAL. No gap status/count changes: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P123 implementation update — GR-07 multi-worker and tenant-isolation acceptance harness (2026-11-26)
- Added a dedicated-database-only PostgreSQL harness for forced-RLS cross-tenant read/write checks, concurrent tenant/team capacity serialization, independent tenant lock scopes, interrupted-transaction rollback and manual-assignment preservation.
- The harness refuses superuser and BYPASSRLS database roles and uses a uniquely named disposable schema removed in `finally`. It never falls back to the application `DATABASE_URL` and does not mutate application tables.
- Source contract 9/9 and source integration 8/8 PASS. Live database execution and process-supervisor/browser/operator E2E remain pending. GAP-108 remains PARTIAL. Register unchanged: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 not RESOLVED, including deferred items).

## P124 implementation checkpoint (2026-11-26)
- GR-07 worker lifecycle now has graceful SIGTERM/SIGINT handling, stop-claiming behavior, active-tenant drain, idempotent pool shutdown and structured slow-drain/completion logs.
- Source contract and regression checks pass. Live process-supervisor, PostgreSQL interruption and deployed scheduler acceptance remain pending.
- No gap status promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED. GAP-108 remains PARTIAL.


## P125 implementation checkpoint (2026-11-26)
- P125 adds privacy-safe, process-local operational telemetry for both GR-07 on-call workers: unique run IDs, batch lifecycle/duration events, retry/exhaustion classification, aggregate counters and in-memory last-successful-run state.
- Durable historical run storage, monitoring APIs/Superadmin dashboard, deployed log collector and production alerting remain outstanding; source probes do not establish deployed operational acceptance.
- No gap status promotion. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P126 implementation checkpoint (2026-11-26)
- Durable on-call worker run history, tenant-scoped batch/retry history, forced RLS, permission-protected monitoring API and Superadmin history views are implemented at source level. P126 telemetry persistence is best-effort and does not block alert workflow processing when history storage is unavailable.
- PostgreSQL migration execution, forced-RLS/cross-tenant tests, live worker/API integration, stale-run crash recovery and browser E2E remain final local validation tasks. GAP-108 remains PARTIAL.
- No status promotion: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

### P127 delivery note (2026-11-26)
P127 adds persistent on-call worker heartbeats, health classification, scheduled operational finding reconciliation and audited Superadmin acknowledgement. This is operational monitoring implementation only; it does not change any master gap status. GAP-108 remains PARTIAL. Register totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED.


### P128 delivery note (2026-11-26)
P128 adds an auditable worker-health incident lifecycle with acknowledgement SLA, operator assignment, SLA escalation, explicit/automatic resolution and Superadmin timeline visibility. The escalation worker performs internal incident-state changes only and does not send customer notifications. Source verification is complete; PostgreSQL apply/rollback, live scheduling/concurrency, API MFA/audit and browser E2E remain final acceptance. GAP-108 remains PARTIAL. Register totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED.

### P129 implementation progress (2026-11-26)
P129 adds configurable severity-based worker-health incident escalation policies, active primary/backup/additional responder assignment, cooldown suppression, policy audit history, incident ageing/analytics and Superadmin policy controls. Source verification passed; PostgreSQL migration/runtime, scheduler concurrency, authorization/audit and browser acceptance remain pending. No global gap status promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED. GAP-108 remains PARTIAL.

### P133 GR-07 delivery checkpoint (2026-11-26)
Recovery ownership transfer, severity-specific claim warning/stale thresholds, explicit database-clock stale reclaim and recovery SLA/operator analytics are implemented. P133 source contract 20/20, source integration 9/9 and P114–P132 historical source verifiers 19/19 suites pass. PostgreSQL/runtime, live authorization/concurrency, full builds and browser E2E remain final local validation items. No status promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.

### P135 delivery checkpoint (2026-11-26)
GR-07 recovery breach escalation is implemented at source level: severity-specific two-level policy, independent operator ownership, idempotent worker, owner-only acknowledge/reject, MFA/audit and Superadmin queue. Live database, scheduler, authorization and browser acceptance remain pending. No status promotion; 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED. GAP-108 remains PARTIAL.

### P141 implementation update — GR-07 recovery progress cycle outcomes (2026-11-26)
- Added a durable cycle outcome ledger for in-progress, recovered, verified, exhausted and reopened remediation cycles; recovery completion is now explicitly associated with the current P140 cycle identity. A later progress cycle marks the latest prior completed-but-unverified cycle as reopened.
- Added bounded outcome analytics with severity recovery/verified-closure rates, P50/P95 recovery and verified-closure durations, operator activity, cycle drill-down outcomes and Superadmin reporting. Source contract 13/13 and source integration 14/14 PASS; P114–P140 regression checks PASS. PostgreSQL migration/backfill, concurrent trigger/idempotency, full build and browser acceptance remain deferred. GAP-108 remains PARTIAL. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P144 delivery checkpoint (2026-11-26)
GR-07 reconciliation apply is now gated by a durable approval tied to a successful dry-run findings fingerprint, expected repair count and policy version. Default two-person approval, expiry, policy-change invalidation and in-transaction fingerprint recheck are implemented. Live PostgreSQL/API/scheduler/full-build/browser acceptance remains pending. No status promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.

### P145 delivery checkpoint (2026-11-26)
GR-07 approved repair execution now runs a separate read-only post-apply reconciliation and persists immutable verified/partial/failed outcomes, including exact approved-versus-repaired counts and residual discrepancy classes. MFA/permission-protected operator review can acknowledge, queue a follow-up dry-run or flag manual repair; it cannot trigger an apply. Live PostgreSQL, scheduler, API authorization, full-build and browser acceptance remain pending. No status promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.


### P146 delivery checkpoint (2026-11-27)
GR-07 follow-up repair lifecycle is implemented at source level: durable deduplicated dry-run queue linked to originating apply outcome/operator review/scheduler run, scheduler consumption and execution audit, residual discrepancy case creation, MFA/permission-protected evidence-based closure with append-only closure history, and Superadmin queue/case monitoring. Follow-up requests remain dry-run only and cannot bypass P144 two-person apply approval. PostgreSQL migration 117, live scheduler queue consumption/restart recovery, API authorization/audit integration, full builds and browser acceptance remain pending. No global status promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.


### P147 delivery checkpoint (2026-11-27)
GR-07 post-apply verification hardening is implemented at source level: durable attempt ledger linked to apply/approval/scheduler runs, append-only attempt event history, non-negative safe-integer metric validation, findings fingerprints and SHA-256 evidence digest, stale scheduler interruption detection, MFA/permission-protected operator retry request, scheduler-driven new read-only dry-run attempts, and Superadmin attempt monitoring. Retries create new attempt records and never invoke apply; existing immutable repair outcomes are not overwritten. PostgreSQL migration 118, live interruption/retry/concurrency, API authorization/audit runtime, full builds and browser acceptance remain pending. No global gap promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.


### P148 delivery checkpoint (2026-11-27)
GR-07 manual repair governance adds a deduplicated discrepancy-linked repair queue, assignment and SLA fields, append-only evidence/event records, MFA/permission-protected queue/create/assign/transition/evidence APIs, evidence-gated submission and independent reviewer separation. The P147 audit event types and verifier remain preserved. Superadmin visual dashboard, PostgreSQL apply/rollback and concurrency tests, live authorization tests, server-side evidence storage/hash validation, automated overdue notifications and browser acceptance remain pending. No global gap promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.


### P149 delivery checkpoint (2026-11-27)
GR-07 Superadmin manual repair governance dashboard adds queue filtering, owner assignment, SLA overdue visibility, evidence/event history and workflow controls. Discrepancy closure is now blocked when a linked manual repair task is not independently verified. Browser E2E, PostgreSQL concurrency, live MFA/RBAC, operator directory eligibility and server-side evidence storage/hash verification remain pending. No global gap promotion: 194 unique gap IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.


## P150 implementation update — GR-07 manual repair SLA and evidence integrity (2026-11-27)
- P150 adds an append-only SLA escalation ledger and a PostgreSQL function that selects active overdue repair tasks with `FOR UPDATE SKIP LOCKED`. A unique task/due-date-snapshot/escalation-type key makes repeated and concurrent scheduler runs idempotent. Scheduler records are escalation governance events only; no email/SMS/push delivery is claimed.
- Assignment now requires an active identity user with `platform.notifications.delivery.manage`.
- Evidence upload accepts PDF/JPEG/PNG up to 640 KiB, validates base64 and file signatures, computes SHA-256 server-side, and requires the configured approved storage gateway to return a matching object key, digest and size. Verified object metadata is persisted; reference-only evidence is not called verified binary evidence.
- Queue API includes escalation history. Discrepancy closure locks the case row before checking latest linked repair verification, serializing closure against repair creation which already locks the same row.
- PostgreSQL apply/rollback and concurrency, live gateway upload/retrieval, MFA/RBAC and browser acceptance remain pending. No gap status is promoted based on source-only validation. GAP-108 remains PARTIAL. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P151 implementation update — GR-07 SLA notification delivery and evidence lifecycle (2026-11-27)
- P151 maps each overdue escalation to one append-only dispatch record and an idempotent email/SMS notification outbox item. Active assignee email is preferred; SMS is used when email is absent. Missing/inactive assignee or contact produces a durable `no_recipient` state.
- The scheduler now enqueues alerts; the existing notification worker performs provider delivery and automatic transient retries. Queue UI shows outbox state, attempt history, provider status and errors. `sent` means provider accepted the message; only provider-reported `delivered` means delivery confirmed.
- Dead-letter platform alerts can be recovered under recent MFA and `platform.notifications.delivery.recover`, with permanent-failure checks and a maximum of three operator requeues.
- Evidence retention, legal holds and metadata-integrity checks are append-only lifecycle events. Metadata checks do not re-fetch/re-hash object bytes. P151 does not physically delete evidence or claim retention expiry enforcement.
- PostgreSQL migration/concurrency, live provider/webhook, retry, storage retrieval/lifecycle, MFA/RBAC and browser acceptance remain pending. No gap status is promoted. GAP-108 remains PARTIAL; totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P152 implementation update — GR-07 evidence retrieval and governed retention (2026-11-27)
- Added durable verification attempt, retention policy, deletion request and append-only deletion event schemas. Provider-neutral contract independently hashes retrieved bytes and requires size/digest equality. Legal hold, retention expiry and two distinct approvers gate deletion; missing provider support remains `awaiting_provider`.
- Current gateway source supports upload only; no retrieval/delete API contract exists in baseline. No provider endpoint was invented and no object deletion/retrieval is claimed. PostgreSQL apply/rollback, provider runtime, MFA/RBAC and browser acceptance remain pending. No gap status promotion; totals remain 194 IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.


## P153 implementation update — GR-07 evidence lifecycle API and Superadmin operations (2026-11-27)
- Added lifecycle inventory and retention policy APIs, explicit not-configured retrieval verification attempt, legal-hold/expiry-gated deletion requests, two-person approval and awaiting-provider execution. Superadmin lifecycle tab added. Provider read/delete remain unconfigured; no object retrieval/deletion is claimed. Runtime and browser validation pending. No status promotion; totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); GAP-108 remains PARTIAL.


## P154 implementation update — GR-07 evidence provider integration readiness (2026-11-27)
- Added provider configuration metadata and adapter readiness contract; HTTPS-only endpoints and external secret references; append-only health history; Superadmin provider panel. No provider adapter is registered and health check does not make a network request. Retrieval/deletion remain disabled. PostgreSQL/secret-manager/live provider validation pending. No status promotion; totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); GAP-108 remains PARTIAL.


## P155 implementation update — GR-07 provider-neutral evidence runtime (2026-11-27)
- Added an injectable provider runtime requiring an external secret resolver and explicit adapter factory. Health/retrieval/deletion calls use bounded timeout/retry controls and normalized failure classifications. Retrieval is independently SHA-256/size checked by the P152 contract; deletion remains behind retention, legal-hold and two-distinct-approver gates.
- Fake adapter is test-only. No approved production provider/API or secret-manager connector was available, so production registration remains disabled and no live storage operation/deletion is claimed. No gap status promotion; totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.


## P156 implementation update — GR-07 provider sandbox certification (2026-11-27)
- Added a sandbox-only provider certification harness with explicit sandbox mode, isolated object-key namespace, fixture confirmation, health validation, remote byte retrieval, SHA-256/size checks and repeated deletion confirmation under one idempotency key. Tampered bytes fail certification.
- Current tests use an in-memory fake adapter only; no provider API, network, real storage operation or production deletion is claimed. No gap status promotion; totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.


## P157 implementation update — GR-07 evidence provider onboarding and certification readiness (2026-11-27)
- Added provider-neutral dossier validation. HTTPS documentation/API/sandbox URLs, external secret references, documented authentication, health/upload/retrieve/delete operations, delete idempotency and sandbox isolation evidence are required. Complete dossier status is `ready_for_security_review`; production eligibility is always false.
- No provider has been selected and no provider-specific API or secret-manager integration was invented. No gap status promotion; totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.


## P158 implementation update — GR-07 evidence provider upload and complete sandbox lifecycle (2026-11-27)
- Added provider-neutral runtime upload with bounded timeout/retry, non-empty payload and 25 MiB cap, content-type validation, exact object-key and size confirmation. Added isolated fake-adapter health/upload/retrieve/digest/size/repeated-delete certification.
- No real provider SDK/API, secret manager or network object operation is included. No gap status promotion; totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.


## P159 implementation update — GR-07 provider approval and credential lifecycle governance (2026-11-27)
- Added provider governance reference state machine: P157 dossier gate, all P158 lifecycle checks, distinct platform security and operations approvals, rejection, credential-reference rotation with approval invalidation, and revocation. Production enablement remains false.
- State/audit are in-memory only. Durable DB persistence, authenticated routes, Superadmin UI, secret-manager rotation and production activation remain open. No gap status promotion; totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.

## P160 update
Durable provider governance schema and repository adapter added. Do not close existing provider integration gaps: migration apply, authenticated API, UI, real provider and secret-manager validation remain outstanding.

## P161 update
Authenticated governance routes, persisted permission checks, recent-MFA mutation controls, credential rotation fingerprint history and Superadmin operations UI are implemented at source level. Live DB migration, role provisioning, runtime API/MFA, browser E2E and actual provider certification remain outstanding; do not close those gaps.

## P162 update
Corrected source-level dual-control transition and canonical audit hashing; added opt-in PostgreSQL concurrency/append-only integration tests and dedicated platform role provisioning migration. These changes do not close live database, runtime MFA/RBAC, browser E2E or real provider certification gaps. Preserve their existing statuses pending target-environment evidence.

## P163 update — target-environment validation readiness
A read-only source readiness verifier and safe execution runbook now cover the P124–P126 migration chain, dedicated platform role provisioning, persisted authorization, recent-MFA gates and the P162 PostgreSQL integration suite. No disposable PostgreSQL target, dependency installation, API runtime or browser environment was available in this delivery session. Therefore this work does not resolve runtime/provider gaps or change any existing status. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding); GAP-108 remains PARTIAL.

## P164 update — GR-07 PostgreSQL runtime validation guardrails
P164 adds a test-database-only read-only PostgreSQL probe for the P124–P126 migration ledger, governance schema, append-only trigger, rotation index, dedicated role provisioning and required permission grants. The generic DB verifier now compares all repository migrations against the persisted filename/checksum ledger instead of a stale fixed count of 25. Contract tests pass. No PostgreSQL target, psql, dependencies or package manager was available, so live migration, database integration, API/MFA/RBAC and browser validation remain outstanding. No gap status promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED (163 outstanding); GAP-108 remains PARTIAL.

## P165 status reconciliation — 2026-11-27
- No gap status changes in P165. The phase adds source-level acceptance coverage for the GR-07 authenticated governance API and Superadmin panel, plus a disposable-environment runtime test matrix.
- Live PostgreSQL, HTTP authentication, recent-MFA expiry, RBAC denial, browser workflows and provider integration remain unexecuted because the required disposable target, dependencies and test identities are unavailable.
- Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-108 remains PARTIAL.

## P166 status reconciliation — 2026-11-27
- P166 closes a source-level correctness defect in the provider revocation endpoint: nonexistent provider codes are now rejected with explicit 404 before state mutation, approval deletion or audit append.
- Existing provider revocation remains transactional and protected by recent MFA, persisted revoke permission and dedicated platform actor-role checks.
- No master gap status is promoted because live database/API/MFA/RBAC/browser execution remains unavailable. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.

## P167 implementation update — GR-07 governance negative-path and dual-control (2026-11-27)
- Durable repository revoke now fails closed when the locked provider row is absent, before any update, approval deletion or audit event insert. Existing provider revocation remains transactional.
- Added deterministic adapter-backed negative-path and dual-role approval contract checks (17/17) and source verifier (12/12). PostgreSQL lock scheduling, live HTTP/MFA/RBAC and Superadmin browser acceptance remain pending.
- No gap status promoted. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL; production activation disabled.


## P168 status reconciliation — 2026-11-27
- Added a disposable-target-only PostgreSQL acceptance suite for the GR-07 evidence-provider governance invariants, with explicit no-mutation and concurrent dual-control assertions.
- Integration suite authored but not executed: no disposable PostgreSQL target or credentials were available. Authenticated HTTP/MFA/RBAC and Superadmin browser workflows remain pending.
- No gap status promoted. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding); GAP-108 remains PARTIAL. Production provider activation remains disabled.


## P169 status reconciliation — 2026-11-27
- Added middleware unit coverage and an opt-in disposable-target HTTP acceptance harness for authentication, session validity, recent MFA and persisted RBAC.
- No live HTTP/MFA/RBAC execution occurred because no disposable API endpoint or provisioned test identities/tokens were available. PostgreSQL and Superadmin browser runtime acceptance remain pending.
- No gap status promoted. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding); GAP-108 remains PARTIAL. Production provider activation remains disabled.


## P170 status reconciliation — 2026-11-27
- Superadmin Provider Governance UI contract suite passed 9/9; source verifier passed 15/15. The panel exposes the expected registry, audit, dossier, certification, approval, rotation and revocation paths with explicit confirmations and no raw secret entry.
- Actual browser, Vite build, P168 PostgreSQL and P169 HTTP execution remain pending. No runtime gaps promoted.
- Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding); GAP-108 remains PARTIAL. Production activation remains disabled.


## P171 status reconciliation — 2026-11-27
P171 delivers an integrated disposable-runtime runner and strict target guards. The runner has not been executed against live disposable PostgreSQL/API services; therefore no runtime gap is closed. Latest known counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.


## P172 status reconciliation — 2026-11-27
P172 source/contract tests pass, but the explicit readiness audit returned BLOCKED due to absent pnpm, psql, DATABASE_URL, API origin and dependencies. Database ledger/table state and API health remain unknown; no gap statuses are changed. Latest known counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.


## P173 status reconciliation — 2026-11-27
Disposable environment provisioning and live acceptance orchestration are implemented and source-verified. Docker is unavailable in this execution environment; no database, migrations, API or integrated tests ran. Keep runtime-related gaps open/partial. Latest known totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.


## P174 status reconciliation — 2026-11-27
P174 adds a read-only runtime prerequisite doctor. Runtime remains blocked: Docker/Compose, pnpm, psql and installed dependencies are unavailable; the archive also lacks a pnpm lockfile. No DB/API integration evidence was generated. Keep runtime-related gaps open/partial. Totals unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.


## P175 status reconciliation — 2026-11-27
P175 adds workspace manifest auditing and strict pnpm policy. The baseline does not include `pnpm-lock.yaml`; no network dependency resolution or installation was performed. Treat dependency reproducibility and live runtime as still OPEN/PARTIAL. Totals unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.


## P176 implementation update — GR-07 approved dependency resolution (2026-11-27)
- Added a lockfile structural and registry-origin audit with credential indicators and SHA-256 evidence.
- Added an explicitly owner-approved HTTPS registry gate and pinned pnpm 10.0.0 frozen-install runner; lifecycle scripts are disabled by default.
- No lockfile was generated and no install/network action was run. Human package review and runtime validation remain outstanding. No gap status changes; totals remain 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P177 implementation update — GR-07 workspace dependency graph (2026-11-27)
- Offline audit covers six manifests and five workspace packages; no internal workspace edges, cycles, warnings or structural errors were found.
- Added machine-readable evidence and source contract verifier (11/11).
- Lockfile resolution/install remains blocked; no gap status changes. Totals remain 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P178 implementation update — GR-07 dependency policy and lockfile gate (2026-11-27)
- Offline audit covers 6 manifests and 33 dependency names; five shared dependency names have differing declared ranges/specifications and require human review.
- Added a lockfile generator requiring two explicit approval flags, credential-free HTTPS registry, pinned pnpm 10.0.0, lockfile-only mode, lifecycle scripts disabled and P176 post-generation audit.
- No registry resolution or lockfile generation performed; no gap status changes. Totals remain 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P179 implementation update — GR-07 workspace build readiness (2026-11-27)
- Added offline build readiness for API, Superadmin, storefront, POS desktop and customer mobile; all five have expected scripts/configuration files.
- Added explicitly gated sequential build/typecheck runner; actual execution requires a reviewed lockfile and installed dependencies.
- No build or runtime acceptance run; no gap status changes. Totals remain 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P180 implementation update — GR-07 lockfile approval evidence (2026-11-27)
- Added a fail-closed approval validator bound to the SHA-256 of the actual pnpm lockfile. It requires reviewer/change traceability, pinned pnpm 10.0.0, HTTPS credential-free registry origin, dependency decisions, security/lifecycle/license review and rollback confirmation.
- Added a pending evidence template and runbook. No lockfile was generated, no registry contacted and no install/build run.
- No gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P181 implementation update — GR-07 frozen install/build gates (2026-11-27)
- Added approval-bound frozen installation and build execution runners. Install requires P180 evidence and exact lockfile hash, uses pinned pnpm 10.0.0 and disables lifecycle scripts. Build requires successful install evidence and verifies lockfile/approval hashes have not changed.
- No owner-approved lockfile or evidence is present; no registry, install or build was run. No gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P182 implementation update — GR-07 dependency review (2026-11-27)
- Added a current declaration inventory covering 6 manifests and 33 dependency names. Five shared dependency spec drifts are recorded: `@types/react`, `@types/react-dom`, `react`, `typescript`, and `vite`.
- Added hash-bound human approval template/validator and required P182 review in the P181 frozen-install gate. No package versions were automatically changed.
- No lockfile, registry resolution, install or builds were performed. No gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P183 implementation update — GR-07 installation readiness (2026-11-27)
- Added offline readiness report checking Node/Corepack/pnpm pin, lockfile, P180 lockfile approval, P182 dependency approval, workspace dependencies and successful install evidence bound to current lockfile.
- Hardened dependency approval validation against duplicate/malformed decisions and requires per-workspace rationale for retained drift.
- Readiness is BLOCKED with 8 prerequisites. No registry, install or build was run. No gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P184 implementation update — GR-07 dependency approval closure (2026-11-27)
- Added P184 source-manifest closure audit for five shared dependency drifts and twenty declaration rows; inventory status CURRENT with zero stale declarations.
- P178 lockfile generator now requires P182 dependency review approval before registry resolution.
- Owner approval absent; lockfile generation correctly blocked. No install/build run and no gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P185 implementation update — GR-07 dependency approval execution (2026-11-27)
- Added P182 dependency decision template with five drift groups and inventory digest binding; added P180 lockfile approval template with all security/lifecycle/license/rollback confirmations default false.
- Added P185 consolidated readiness audit. It reports OWNER_ACTION_REQUIRED: no owner approvals, no pnpm-lock.yaml, and no workspace node_modules in the five target workspaces.
- No registry, install or build executed; no gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P186 implementation update — GR-07 workspace build preflight (2026-11-27)
- Added a consolidated preflight validating P182/P180 approvals, real lockfile, successful frozen-install evidence and its lockfile/approval hashes, all five workspace package identities, required scripts and node_modules presence.
- All five package manifests and required commands are present. Node 22.16.0, Corepack 0.32.0 and pinned pnpm@10.0.0 metadata pass. Preflight remains BLOCKED with nine missing prerequisites: dependency approval, lockfile, lockfile approval, frozen install evidence and five workspace dependency installations.
- No registry, installation or build executed; no gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P187 implementation update — GR-07 approval evidence integrity (2026-11-27)
- Added an integrity audit that binds P182 owner approval template to both semantic inventory digest and exact inventory file SHA-256, verifies exact coverage of all five dependency drift groups in P182/P180 templates, and ensures P180 security/lifecycle/license/rollback confirmations remain false until actual owner review.
- P187 reports OWNER_APPROVAL_REQUIRED with zero template integrity errors. P182/P180 validators remain BLOCKED because owner decisions and the actual lockfile are absent. No registry, installation or build executed; no gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P188 implementation update — GR-07 approval validator hardening (2026-11-27)
- P182 retained dependency decisions now require exactly one rationale for every affected workspace, rejecting missing, duplicate and unexpected workspaces. P180 lockfile approval now requires exact review coverage for all current dependency drift groups, strict timezone-qualified ISO timestamp, lowercase SHA-256 and credential-free HTTPS registry origin without path/query/fragment.
- Credential scanner false-positive matching across JSON property boundaries was fixed; credential scanning remains active.
- P188 validator regression 12/12 PASS and source verifier 14/14 PASS; all temporary fixtures deleted. No owner approval, registry, lockfile, installation or build. No gap status changes. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P189 implementation update — GR-07 dependency execution readiness (2026-11-27)
- Added a read-only unified P182 → actual lockfile → P180 approval → P181 frozen-install evidence chain and five-workspace readiness audit. Added a post-install verifier bound to exact lockfile and approval hashes.
- Offline evidence-chain regression 7/7 PASS; P189 source verifier 12/12 PASS. Readiness correctly BLOCKED with 10 blockers: no P182 approval, no real lockfile, no P180 approval, no P181 install evidence and no node_modules across five workspaces. Node 22.16.0, Corepack 0.32.0 and pnpm pin pass; workspace manifests/scripts pass.
- No registry, lockfile generation, install or builds. No gap status promotions. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.
## P190 implementation update — GR-07 owner authorization and lockfile handoff (2026-11-27)
- Added P190 authorization template bound to dependency inventory, all six package manifests and exact P182 approval evidence hash. Added strict owner authorization validator and opt-in lockfile-only gate with pinned pnpm 10.0.0, lifecycle scripts disabled and existing lockfile overwrite refusal. Generation receipts are explicitly pending P180 review.
- P190 contract tests 8/8 PASS; source verifier 14/14 PASS. Audit correctly OWNER_ACTION_REQUIRED; P182/P180/P190 owner approvals and real lockfile remain absent. No registry or lockfile generation performed.
- No gap status promotions. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

## P191 implementation update — GR-07 lockfile impact review (2026-11-27)
- Added five-group dependency impact matrix, hash-bound lockfile/authorization/receipt/manifest/approval chain audit, and fail-closed rollback safeguards.
- P191 contract tests 11/11 and source verifier 13/13 PASS. Evidence remains BLOCKED because owner approvals, real lockfile and generation receipt are absent.
- No registry, lockfile generation, installation or build performed. No gap status promotions. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

## P192 implementation update — GR-07 lockfile provenance (2026-11-27)
- Added lockfile v9 structural reader, manifest/importer specifier comparison, resolved package/integrity/peer inventory, and exact P190/P182/P180 provenance checks.
- P192 fixture contract tests 14/14 and source verifier 11/11 PASS. Actual evidence remains BLOCKED: real lockfile, P190 receipt/authorization and P180 approval absent.
- No registry, lockfile generation, installation or build performed. No gap status promotions. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

## P193 implementation update — GR-07 dependency resolution policy (2026-11-27)
- Added pending-owner-review resolution policy, peer compatibility checks, integrity metadata review, duplicate-version findings and direct/transitive package inventory.
- P193 fixture contract tests 12/12 and source verifier 13/13 PASS. Real lockfile audit remains BLOCKED: no lockfile exists and policy owner approval is pending.
- No registry, lockfile generation, installation or build performed. No gap status promotions. Totals remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

## P194 implementation update — GR-07 dependency graph reachability and security evidence handoff (2026-11-27)
- P194 adds importer-rooted pnpm dependency graph traversal, reachable/unreachable snapshot reporting, unresolved importer/transitive references, package metadata parity checks and lockfile SHA binding.
- Adds a security evidence schema/template and exact-hash intake validation for externally supplied SBOM/advisory files. The validator explicitly does not assess vulnerabilities or grant security clearance.
- P194 contract tests 14/14 and source verifier 4/4 pass. Actual graph acceptance is blocked because no real pnpm-lock.yaml, owner authorization or SBOM/advisory evidence is supplied. No registry/install/build/database/browser operations were performed.
- No product gap status is promoted; counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED), 163 outstanding.

## P195 implementation update — GR-07 workspace importer coverage and snapshot parity (2026-11-27)
- P195 adds explicit coverage checks for the six workspace manifests, lockfile importer presence, unexpected importers, manifest-to-lock dependency/specifier/resolution consistency and stale importer declarations.
- Snapshot parity checks report snapshots without package metadata, package metadata without snapshots, duplicate package identities and multiple peer-context variants without collapsing peer contexts.
- P195 contract tests 14/14 and source verifier 4/4 pass. Live audit remains BLOCKED because the real pnpm lockfile and owner approval are absent. No registry/install/build/database/browser operations were performed.
- No product gap is promoted; counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED), 163 outstanding.

## P196 implementation update — GR-07 dependency decisions, exceptions and approval chain (2026-11-27)
- P196 adds a P182-derived decision ledger for all five shared dependency drift groups. All rows remain pending; no dependency version/specifier was approved.
- Adds exception ownership/expiry/hash binding and an approval-chain validator for sequence, predecessor and ledger/inventory/manifest hashes. Hash-chain integrity is not reviewer identity authentication.
- P196 contract tests 14/14 and verifier 7/7 pass. Live audit remains blocked pending human decisions and approval-chain evidence. Registry, lockfile write, installation and build remain disabled.
- No product gap is promoted; counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED), 163 outstanding.

## P197 implementation update — GR-07 approval freshness, revocation and readiness (2026-11-27)
- P197 adds approval age/expiry/status/binding checks, revocation-log validation and consolidated dependency lockfile readiness.
- P197 contract tests 14/14 and verifier 9/9 pass. Live readiness is BLOCKED because P182/P180 owner evidence, P196 decisions/approval chain and a real pnpm lockfile are absent.
- Registry access, lockfile write, installation and build remain disabled. Empty revocation log is an intake placeholder only.
- No product gap is promoted; counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED), 163 outstanding.

## P198 implementation update — GR-07 lockfile provenance and frozen install evidence (2026-11-27)
- P198 adds generation provenance, frozen-install and build receipt validators with exact SHA bindings and fail-closed execution gates.
- P198 tests 18/18 and verifier 13/13 pass. Live audit is BLOCKED pending real owner approvals, P190 authorization, lockfile and genuine execution receipts.
- No registry/install/build/database/browser operations. No product gap status changed.
- Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

## P199 implementation update — GR-07 workspace install and artifact provenance (2026-11-27)
- P199 adds workspace install attestation, expected-vs-observed package reconciliation, dependency integrity and build artifact SHA-256/path validation.
- P199 contract tests 19/19 and verifier 8/8 pass. Live audit remains BLOCKED pending actual lockfile, owner approvals, install/build receipts and local inventories.
- No registry/install/build/database/browser operations. No product gap status changed.
- Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.


## P200 implementation update — GR-07 cross-workspace release evidence matrix (2026-11-27)
- P200 adds a hash-bound inventory of all six workspace package manifests, checks dependency/install/build/attestation/artifact/inventory evidence, reconciles blockers and prevents READY status with unresolved blockers.
- The owner handoff checklist requires explicit lockfile approval, frozen-install/build receipts, inventory and artifact reconciliation, security review and dated sign-off.
- Current matrix: BLOCKED, 30/100, seven blockers. `pnpm-lock.yaml` is missing; six other evidence records are present but unverified. No registry/install/build/database/browser action was run.
- No product gap ID is promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P201 implementation update — GR-07 evidence remediation and owner decision traceability (2026-11-27)
- P201 adds owner decision validation, evidence submission integrity checks, freshness/expiry and revocation controls, supersession references and tamper-evident append-only hash-chain validation.
- Five owner decisions and seven evidence categories remain pending; seven P200 blockers are inherited. Current P201 audit: BLOCKED, 19 blockers.
- The ledger is a source-level intake framework, not authenticated approval infrastructure or digital signature proof. No real approvals/evidence were fabricated.
- No product gap ID is promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P202 implementation update — GR-07 protected evidence store and approval authorization (2026-11-28)
- P202 adds provider-neutral immutable evidence storage contracts, reference integrity checks, role/action authorization, MFA and tenant-scope policy hooks, separation-of-duties controls and a release readiness dashboard.
- Dashboard remains BLOCKED with 19 inherited blockers; the provider adapter and identity-provider integration are not configured. Source policy primitives do not constitute production security enforcement.
- No product gap ID is promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P203 implementation update — GR-07 provider, identity and evidence lifecycle (2026-11-28)
- P203 adds identity claim mapping, controlled evidence lifecycle transitions, provider adapter conformance checks and operational acceptance reporting.
- No real provider or identity service is configured. Eight provider capabilities, six identity controls, lifecycle records and audit events remain outstanding. Operational and release readiness remain BLOCKED.
- No product gap ID is promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P204 implementation update — GR-07 integration adapters, audit and evidence workflow (2026-11-28)
- P204 adds strict provider adapter boundaries, safe immutable upload validation, metadata parity, retention/legal-hold-aware tombstone handling, an append-only hash-chained audit reference ledger, deny-by-default identity authorization, and evidence workflow idempotency/version checks with reconciliation.
- The audit ledger is in-memory reference logic only; no durable audit store, real provider or identity provider is configured. JWT signature verification remains upstream. Release readiness remains BLOCKED.
- No product gap ID is promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P205 implementation update — GR-07 durable audit persistence and evidence upload recovery (2026-11-28)
- P205 adds per-tenant audit heads/events with canonical hash chaining and request idempotency, a transactional audit-delivery outbox, durable upload intents and append-only upload reconciliation history.
- Forced RLS is defined for all five tenant tables; append-only triggers protect audit and reconciliation evidence. Source transaction, lease/retry and provider recovery contracts are delivered.
- Migration is not applied; PostgreSQL concurrency/RLS, provider failure injection and worker acceptance remain pending. No product gap ID is promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P206 — GR-07 Audit Integrity Verification and Outbox Operations

- Delivered tenant audit-integrity evaluation and scheduler/lease schema, immutable verification run/discrepancy history, and a tenant-scoped outbox operations model.
- Added guarded dead-letter replay, deterministic timeout-before-write/after-write provider recovery simulation, and dual-control evidence cleanup authorization with execution-time retention/legal-hold checks.
- P206 contract tests: 29/29 PASS; static verifier: 13/13 PASS. P198-P205 regression contracts: 128/128 PASS; all eight P198-P205 verifiers PASS.
- Provider harness is memory-only simulation; no external provider, database migration, worker or cleanup acceptance is claimed.
- PostgreSQL migration/rollback, schedule and multi-worker lease behavior, live provider fault injection, cleanup provider execution and production acceptance remain pending.
- Product gaps remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. No product gap ID status changed.

| P206 | GR-07 audit integrity verification, outbox operations and provider failure simulation | Source/schema/simulation delivered; live database/provider acceptance pending | P207 database-backed integrity worker, outbox operational API and provider acceptance handoff |

## P207 — GR-07 Database-backed Audit Integrity Worker and Outbox Operations API

- Delivered a PostgreSQL worker with per-tenant due-schedule claims, database-time leases, `FOR UPDATE SKIP LOCKED`, lease renewal, repeatable-read audit-chain scans and keyset pagination.
- The worker verifies canonical event hashes, sequence continuity, previous-hash links and persisted head parity, then stores immutable run/discrepancy evidence. Missing heads are DEGRADED; verified hash/sequence mismatches are FAILED.
- Added authenticated platform APIs for integrity history, aggregate outbox status and redacted dead-letter details. Manual requeue requires persisted platform permission, recent MFA, tenant scope, a UUID command ID and reason; requeue and audit append occur in one transaction.
- Provider capability handoff remains source-only; no provider or sandbox certification is configured. Production remains disabled.
- P207 contracts: 21/21 PASS; verifier: 14/14 PASS. P198-P206 regression contracts: 157/157 PASS; all nine P198-P206 verifiers PASS.
- PostgreSQL migrations/RLS, multi-worker scheduling, live API authentication and provider acceptance remain pending. Operational readiness remains BLOCKED.
- Product gaps unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P207 | GR-07 database-backed audit integrity worker and outbox operations API | Source/API/migration delivered; database/provider acceptance pending | P208 provider sandbox certification and worker/outbox runtime acceptance |

## P208 — GR-07 Evidence Provider Sandbox Certification and Worker Health

- Delivered an HTTPS-only evidence provider HTTP client with conditional PUT, idempotency, immutable version HEAD, SHA-256/content-length validation and version-specific deletion guards.
- Added a local HTTP mock-provider conformance suite covering conditional write, exact metadata, immutable version conflicts, legal hold, retention and version-specific delete behavior.
- Added a guarded sandbox runner that requires explicit opt-in, tenant/provider context and PostgreSQL persistence; generated certifications and individual checks are append-only and production_enabled=false.
- Extended the P207 integrity worker with per-tenant RUNNING/IDLE/DEGRADED heartbeat upserts and added permission-protected provider-certification and worker-health APIs.
- P208 contract tests: 11/11 PASS; P208 verifier: 10/10 PASS. P198-P208 cumulative contracts: 189/189 PASS; all 11 phase verifiers PASS. Six JavaScript syntax checks PASS.
- No real provider credentials, sandbox certification, PostgreSQL migration apply/RLS runtime, worker restart/multi-worker or API permission integration was run. Production remains disabled and operational readiness remains BLOCKED.
- Product gaps remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. No product gap ID status changed.

| P208 | GR-07 evidence provider sandbox certification and worker health | Source/mock-provider/API/schema delivered; real provider/database acceptance pending | P209 provider approval/rotation/revocation controls, worker/outbox incident response and operational recovery evidence |

**Latest phase:** P208. Next: P209 — provider approval/rotation/revocation controls, worker/outbox incident response and operational recovery evidence; production remains gated on provider sandbox and security approval.

## P209 — GR-07 Provider Governance and Operational Incident Response

- Added tenant-scoped provider registration tied to a recent same-tenant sandbox certificate, HTTPS origin validation and secret-manager references only; raw secret values are rejected.
- Added independent MFA approval, staged credential-reference rotation, revision-controlled activation and provider revocation with append-only lifecycle evidence.
- Added tenant-scoped stale/degraded worker, dead-letter threshold and failed audit-chain signal detection, plus revision-controlled incident acknowledgement, mitigation, resolution and closure.
- Added P209 provider lifecycle/credential/incident schema, forced tenant RLS, immutable event history, guarded identity/credential transitions and authenticated permission-protected APIs.
- P209 contracts 13/13 PASS; verifier 16/16 PASS; adjacent P207-P209 source contracts 45/45 PASS. PostgreSQL, secret manager, real provider and live API acceptance remain pending; readiness BLOCKED.
- Product gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P209 | GR-07 provider governance and operational incident response | Source/API/schema and contract evidence delivered; external acceptance pending | P210 provider emergency controls, incident SLA/escalation and audited break-glass recovery |

## P210 — GR-07 Provider Emergency Controls, Incident SLA Escalation and Break-glass Recovery

- Added tenant-scoped provider emergency disable/re-enable requests with bounded expiry, explicit provider/action scope, independent recent-MFA approval and append-only control events.
- Added an effective-state view for provider adapters, with explicit documentation that every adapter must check the gate before provider I/O; emergency disable does not revoke the external secret.
- Added per-tenant severity-based acknowledgement, mitigation and resolution SLA policies plus a deterministic evaluator and idempotent escalation notification outbox with delivery receipts.
- Added one-hour maximum, two-independent-approver break-glass grants with tenant/provider/action assertions and append-only access evidence.
- Added seven forced-RLS P210 tables, permission catalogue entries, authenticated routes and server mount. P210 source-contract checks: 16/16 PASS. Eight pure policy unit cases authored but not executed here.
- PostgreSQL migration/RLS, provider adapter enforcement, notification delivery, API runtime and production security acceptance remain pending. Operational readiness remains BLOCKED.
- Product gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P210 | GR-07 provider emergency controls, incident SLA escalation and audited break-glass recovery | Source/API/schema and static contract evidence delivered; runtime/external acceptance pending | P211 provider-gate enforcement, scheduled SLA/outbox delivery, automatic expiry cleanup and break-glass consumer integration |

## P212 — GR-07 Provider Runtime Gate Integration

- Integrated the P211 governance gate into the live refund-dispute evidence provider submission and status-reconciliation paths. Missing or denied gate callbacks stop before outbound fetch.
- Added a transaction-held provider operation executor: provider registry, emergency-control rows (including pending requests) and selected break-glass grant remain share-locked through external I/O, preventing emergency approval/revocation races from bypassing the operation boundary.
- Enforced registered endpoint-origin matching and persisted append-only provider operation outcome, duration and sanitized error evidence under forced tenant RLS.
- Added a tenant-scoped, permission-protected operation-history API, migration/rollback, four repository tests, six provider-client tests, verifier and runbook.
- Source tests/verifier are authored but not executed. PostgreSQL concurrency/RLS, TypeScript build and real provider sandbox acceptance remain pending; readiness BLOCKED.
- Product gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. No GAP promoted to RESOLVED.

| P212 | GR-07 provider runtime gate integration, transaction-held control locks and auditable provider outcomes | Source integration/schema/tests delivered; PostgreSQL/provider runtime acceptance pending | P213 — database-backed concurrency proof, provider adapter inventory completion and production-readiness evidence |

**Latest phase:** P212. Next: P213 — execute and harden database-backed concurrency/RLS acceptance, complete adapter inventory and prove operational readiness without enabling production prematurely.


## P213 — GR-07 Provider PostgreSQL Concurrency and RLS Proof
- Added disposable PostgreSQL tests for forced tenant RLS, provider registry share-lock serialization, emergency-control and break-glass races, and success/timeout/network/ambiguous outcomes.
- Added Fetch/Axios/Node HTTPS call-site inventory; manual reachability and gate-coverage review remains mandatory.
- Five DB tests and ten structural assertions are authored but not executed. Test requires isolated DB and non-superuser, non-BYPASSRLS role.
- No gap promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. Production readiness BLOCKED.

| P213 | GR-07 provider PostgreSQL concurrency/RLS proof and outbound-call inventory | Source/tests delivered; actual DB/application/provider acceptance pending | P214 — adapter call-site review and reachable gate-bypass closure |

**Latest phase:** P213. Next: P214 — complete provider adapter call-site review and actual repository concurrency integration tests.


## P214 — GR-07 Provider Adapter Gate Enforcement
- Refund dispatch, refund status and payment status adapter exports now require the P212-backed executor; missing gates fail closed before network access.
- Six discovered worker/service paths bind tenant/provider/actor/action/endpoint origin to transaction-held P212 governance. P212 evidence submission/lookup remains gated.
- Unit tests, worker builds, PostgreSQL concurrency and provider sandbox acceptance were not executed. No product gap promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). Readiness BLOCKED.

| P214 | GR-07 provider adapter gate enforcement across refund/payment/dispute workers | Source integration/tests delivered; runtime/provider acceptance pending | P215 — worker-level gate acceptance, denied-attempt evidence and operation-history completeness |

**Latest phase:** P214. Next: P215 — worker-level gate acceptance, denied-attempt evidence and operation-history completeness.


## P215 — GR-07 Provider Denial Evidence and Worker Acceptance
- Provider preflight denials now persist in an append-only, forced-RLS P215 table before the error returns. Existing operation history unions SUCCEEDED/FAILED executed events with DENIED attempts.
- Added repository coverage for emergency denial evidence, failed-operation persistence and history merging, plus six worker/service gate-wiring tests. Nine tests authored, not executed.
- Dispute polling now holds the P212 gate through fetch, response consumption and JSON validation. Migration, PostgreSQL RLS/concurrency, builds and provider sandbox acceptance remain pending.
- No product gap promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. Readiness BLOCKED.

| P215 | GR-07 provider denial evidence, operation-history completeness and worker gate contracts | Source/schema/tests delivered; runtime acceptance pending | P216 — provider worker sandbox fault injection, durable outcome reconciliation and operation-history correlation |

**Latest phase:** P215. Next: P216 — provider worker sandbox fault injection and outcome reconciliation evidence.


## P216 — GR-07 Provider Operation Correlation and Fault Injection
- P212 operation UUID and tenant/provider/actor/action context are now passed into the provider callback and propagated as the x-provider-operation-id header across refund, payment, evidence and dispute-poll paths.
- Added timeout, connection-reset and ambiguous-response fault contracts plus adapter/worker correlation checks. Eight tests authored, not executed.
- Provider-side log retention, PostgreSQL runtime and worker builds remain unverified. No product gap promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P216 | GR-07 provider operation correlation and fault injection | Source/test contracts delivered; provider sandbox/runtime correlation pending | P217 — provider health/circuit-breaker controls and governed retry suppression |

**Latest phase:** P216. Next: P217 — provider health/circuit-breaker controls and governed retry suppression.


## P217 — GR-07 Provider Circuit Breaker and Retry Suppression
- Added tenant/provider CLOSED/OPEN/HALF_OPEN circuit state, rolling failure threshold, cooldown and single-probe recovery. P214 executor suppresses provider I/O while open and records success/failure; unknown outcomes and HTTP 5xx count as transient failures; circuit denials flow into P215 DENIED evidence.
- Six repository tests and nine structural assertions authored, not executed. Migration, PostgreSQL locking/multi-worker concurrency and provider sandbox fault injection remain pending.
- No product gap promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. Readiness BLOCKED.

| P217 | GR-07 provider circuit breaker and governed retry suppression | Source/schema/tests delivered; runtime acceptance pending | P218 — end-to-end emergency disable, re-enable and break-glass race acceptance |

**Latest phase:** P217. Next: P218 — emergency control and break-glass end-to-end race acceptance.


## P218 — GR-07 Emergency Control and Break-Glass Race Acceptance
- Added a disposable PostgreSQL integration harness invoking the actual P212 repository with forced-RLS provider/control/grant fixtures. Covers disable request, re-enable/release and break-glass revocation races plus cross-tenant isolation.
- Five DB tests and eight structural assertions authored, not executed. Harness refuses non-test databases, superuser/BYPASSRLS roles and existing identity/tenant schemas. Full P210 API/migration acceptance remains pending.
- No product gap promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. Readiness BLOCKED.

| P218 | GR-07 emergency control and break-glass race acceptance | Integration harness delivered; PostgreSQL execution pending | P219 — provider operational readiness, monitoring and incident evidence |

**Latest phase:** P218. Next: P219 — provider operational readiness, monitoring and incident evidence.


## P219 — GR-07 Provider Operational Readiness and Monitoring
- Added tenant-scoped provider readiness repository and permission-protected API aggregating registry/certification, circuit state, worker heartbeats, open incidents and 24-hour operation outcomes.
- Readiness can only return SANDBOX_READY; productionReady and productionEnabled remain false by policy. Five tests/eight structural assertions authored, not executed. Permission migration/API build/DB/RLS/sandbox acceptance pending.
- No product gap promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. Readiness BLOCKED.

| P219 | GR-07 provider operational readiness and monitoring API | Source/API/tests delivered; runtime acceptance pending | P220 — final provider governance acceptance, master gap reconciliation and release decision |

**Latest phase:** P219. Next: P220 — final provider governance acceptance and gap reconciliation.


## P220 — GR-07 Final Provider Governance Acceptance
- Added a structural release gate and consolidated P208-P220 acceptance matrix. Structural checks are defined but not executed in this delivery.
- Runtime acceptance remains NOT EXECUTED: migrations P208-P219, API tests/builds, P213/P218 PostgreSQL suites, P210 authenticated route validation, provider sandbox certification/correlation, worker heartbeat and incident checks, and independent security/compliance approval remain outstanding.
- Production enablement remains DISABLED; release decision NOT APPROVED. No gap promoted in P213-P220 without executed runtime evidence.
- Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

| P220 | GR-07 final provider governance acceptance and release gate | Structural source delivery complete; runtime acceptance not executed | Post-P220: execute runtime acceptance evidence before a separately approved production launch phase |

**Latest phase:** P220. Structural delivery through P220 is complete; production release remains blocked pending runtime evidence.


## P221 — Runtime Validation Foundation (2026-11-28)
- Added CI workflow for backend/frontend/mobile builds and tests, P220 structural gate and P221 safety contracts.
- Added isolated PostgreSQL 16 CI databases for P213/P218 using a dedicated non-superuser/non-BYPASSRLS role.
- CI workflow and tests are authored; GitHub Actions execution is pending. No runtime result or gap resolution is claimed.
- Confirmed missing pnpm-lock.yaml remains a dependency reproducibility blocker; assigned to P222.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P221 | Runtime validation foundation | CI workflow and disposable DB test wiring delivered; execution pending | P222 — dependency lockfile, migrations, schema integrity and rollback execution |


## P222 — Database Migration and Schema Validation (2026-11-28)
- Added migration SHA-256 inventory, sequence/order and transaction-wrapper checks, rollback coverage report, disposable PostgreSQL apply/verify/idempotency workflow, and pnpm lockfile artifact generation/frozen-install workflow.
- GitHub Actions runner allocation remains unavailable (runner_id=0); no migration, install or test execution is claimed.
- Lockfile candidate is not approved or committed until generated and reviewed. Rollback coverage must be reviewed per migration; no automatic destructive rollback is attempted.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P222 | Database migration and dependency provenance | CI jobs and static inventory delivered; runtime/lockfile artifact blocked | P223 — backend/API runtime acceptance and failure-driven remediation |


## P223 — Backend/API Runtime Acceptance (2026-11-28)
- Added process liveness and PostgreSQL readiness endpoints, tests, route import/mount inventory and disposable PostgreSQL/API HTTP smoke workflow.
- Runtime build/test/migration/API checks remain pending because GitHub Actions runner allocation is unavailable. No runtime success or gap closure claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P223 | Backend/API runtime acceptance | Source and CI delivered; runtime execution blocked | P224 — frontend/mobile build and runtime integration acceptance |


## P224 — Frontend and Mobile Runtime Validation (2026-11-28)
- Added mobile Android export, frontend artifact checks, web preview HTTP smoke tests and application artifact fixture tests.
- GitHub Actions runner allocation remains unavailable; builds, exports and HTTP checks are not executed. No runtime success or gap closure claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P224 | Frontend/mobile runtime validation | Source and CI delivered; runtime execution blocked | P225 — multi-tenant isolation, RBAC, authentication and security acceptance |


## P225 — Tenant Isolation, RBAC and Security Acceptance (2026-11-28)
- Added HTTP security headers and HTTPS-only HSTS, auth/RBAC contract checks, tenant_id RLS/forced-RLS/policy inventory and disposable cross-tenant read/write isolation probe.
- GitHub Actions runner allocation remains unavailable; PostgreSQL/API/security tests are not executed. Independent security review pending. No gap closure claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P225 | Tenant isolation, RBAC and security acceptance | Source/tests/CI delivered; runtime/independent review blocked | Programme A runtime validation and security remediation remain required |


## P226 — Core Business Workflow Acceptance (2026-11-28)
- Added eight core workflow contract checks, API mount verification, CI wiring and end-to-end runbook.
- Static checks are authored but not executed; GitHub Actions runner allocation remains unavailable. No gap closure claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P226 | Core business workflow acceptance | Source/tests/CI delivered; runtime E2E blocked | P227 — performance and capacity engineering |


## P227 — Performance and Capacity Engineering (2026-11-28)
- Added loopback-only bounded HTTP load harness, tests, CI liveness/readiness load runs and performance runbook.
- CI execution remains blocked by runner allocation; no measured baseline or gap closure claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P227 | Performance and capacity engineering | Source/tests/CI delivered; runtime metrics blocked | P228 — observability, backup/restore and disaster recovery |


## P228 — Observability, Backup and Disaster Recovery (2026-11-28)
- Added protected low-cardinality metrics, AES-256-GCM database backup/restore utility, checksum verification, explicit approval gates and disposable PostgreSQL round-trip workflow.
- Runtime metrics/backup/restore tests not executed because GitHub Actions cannot allocate a runner. No gap closure claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P228 | Observability and disaster recovery | Source/tests/CI delivered; restore runtime blocked | P229 — deployment automation and environment promotion controls |


## P229 — Deployment Automation and Environment Promotion (2026-11-28)
- Added production Compose topology, NGINX TLS template, deployment preflight/tests, protected manual promotion workflow and sanitized manifest generation.
- No remote deployment performed. Immutable images, approved lockfile, target hosts, DNS, certificates and protected environment secrets are not configured. CI execution remains blocked.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P229 | Deployment and promotion controls | Source/tests/CI delivered; remote promotion blocked | P230 — final release evidence and acceptance gate |


## P230 — Final Release Evidence and Acceptance Gate (2026-11-28)
- Added consolidated 13-check release gate, evidence reference validation, lockfile/image provenance/security approval requirements, unit tests and protected release workflow.
- Current evidence is intentionally NOT_RUN for runtime checks; gate decision is RELEASE_BLOCKED. No runtime pass or production approval claimed.
- Final gap baseline: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P230 | Final release evidence and acceptance | Gate implemented; release blocked by missing runtime and governance evidence | Remediate and rerun P221-P230 runtime acceptance before production |


## P235 — GitHub Actions Runner Recovery Diagnostics (2026-11-29)
- Added read-only run/job inspection to distinguish runner allocation failure from queue delay and actual application-step failures.
- Added sanitized report output, bounded API use, mocked-API tests, local execution runbook and non-blocking CI artifact integration.
- Tests and live diagnosis remain NOT RUN. No gap status is changed by diagnostic tooling.
- Gap counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding).
- Production readiness remains BLOCKED pending runtime evidence, dependency lockfile approval, immutable image provenance, independent security review, deployment/rollback evidence and full gap review.

## P236 implementation update — workspace dependency manifest integrity (2026-11-29)
- Added deterministic workspace package-manifest discovery and SHA-256 digest, pnpm 10.0.0 pin validation, duplicate package-name detection, unsupported/floating dependency specifier checks, workspace-protocol resolution checks and lockfile presence/checksum reporting.
- CI runs the manifest audit in each pnpm job and runs the P236 Node contract tests in the application-quality job.
- P236 does not fabricate pnpm-lock.yaml. GAP-228 remains OPEN pending a reviewed committed lockfile and successful frozen installation. Tests are authored/wired but not executed; no gap is promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P237 implementation update — ordered migration integrity (2026-11-29)
- Added deterministic forward-migration inventory, 12-digit filename/sequence validation, regular-file and non-empty checks, explicit transaction-boundary validation, per-file SHA-256 and aggregate inventory digest.
- Added rollback availability reporting and orphan rollback detection; wired strict audit and contract tests into quality-gates.
- Tests and strict audit are authored/wired but not executed. PostgreSQL apply/verify/idempotency, rollback, RLS and concurrency gates remain open; no historical gap is promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P238 implementation update — verifiable release evidence manifest (2026-11-29)
- Added versioned source/CI provenance manifest creation and verification with commit/workflow metadata, sorted file path/size/SHA-256 records and aggregate manifest digest.
- Path traversal, absolute/noncanonical paths, symlinks, duplicate entries, invalid commit identifiers and content tampering fail closed.
- CI contract tests and manifest create/verify/artifact-upload steps are wired. They have not executed in this environment; this artifact is source provenance only and does not prove build, test, database or production acceptance.
- No gap is promoted. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P239 implementation update — CI evidence reconciliation (2026-11-29)
- Added GitHub Actions run collector and deterministic reconciliation contract; latest run must be completed-success to pass, and missing/queued/running/failure states remain explicit.
- Added contract tests and non-blocking sanitized evidence artifact in quality-gates.
- Tests/live run evidence not yet executed. No runtime or production gap is promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P240 implementation update — lockfile reproducibility (2026-11-29)
- Added pnpm 10 lockfile schema/root importer validation and SHA-256 fingerprint; CI runs it between generated candidate and frozen install.
- Tests wired, not executed here. GAP-228 remains OPEN until reviewed lockfile is committed and frozen installation succeeds.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P241 implementation update — API health acceptance (2026-11-29)
- Added injected-fetch tests and strict liveness/readiness HTTP probe in backend integration workflow.
- API process runtime success is pending CI execution; production API availability not asserted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P242 implementation update — frontend delivery acceptance (2026-11-29)
- Added strict HTTP 200/HTML probes for storefront, superadmin and POS renderer preview servers with contract tests and CI integration.
- Runtime check execution, browser E2E and mobile device acceptance remain pending; no gap promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P243 implementation update — security configuration posture (2026-11-29)
- Added static workflow/Compose posture checks and tests for write permissions, private keys, inline secrets, privileged mode, host networking and mutable images.
- CI execution and independent security review remain pending; no security gap is promoted to RESOLVED.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P244 implementation update — encrypted backup evidence (2026-11-29)
- Added SMBK1 encrypted-backup header, restrictive permission, file type/size and SHA-256 sidecar verifier; added tamper/truncation tests and CI verification.
- Full authenticated restore, data reconciliation, offsite retention and RPO/RTO evidence remain pending execution.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P245 implementation update — bounded performance acceptance (2026-11-29)
- Added persisted P227 load-test JSON and P245 evaluator for failures, error rate, p95 and p99 against checked-in budgets; wired CI evidence artifact.
- CI measurements not yet executed. Health endpoint load does not prove full business workflow capacity; no performance gap promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P246 implementation update — deployment rollback readiness (2026-11-29)
- Added strict rollback-plan schema validation and tests for image immutability, database restore evidence, health-trigger, observation window and independent approver.
- Actual staging promotion/rollback and RTO/RPO acceptance remain pending; no deployment gap promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P247 implementation update — tenant isolation evidence (2026-11-29)
- Added persistent runtime report and acceptance evaluator for forced-RLS coverage, policy presence, least-privilege audit role and cross-tenant read/write isolation; wired into PostgreSQL CI.
- Database job execution and broader route-level RBAC acceptance remain pending; no gap promoted.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P248 implementation update — business workflow evidence (2026-11-29)
- Added P226 inventory report persistence and P248 evaluator for eight required business domains; wired CI tests and artifact retention.
- Transactional E2E evidence remains pending; no business workflow gap is promoted based solely on static contracts.
- Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

## P249 current register reconciliation — 2026-11-29
- Current status-table inventory contains **180 unique classified GAP IDs**: 63 OPEN, 83 PARTIAL, 32 RESOLVED and 2 DEFERRED; **148 remain outstanding** (OPEN + PARTIAL + DEFERRED).
- This replaces the stale 194 / 79 / 82 historical summary as the current table-derived baseline. Historical phase snapshots above are retained as history and are not retroactively rewritten.
- A further 19 distinct GAP identifiers occur in narrative references but have no current status-table row: GAP-010, GAP-017, GAP-020, GAP-025, GAP-029, GAP-133, GAP-139, GAP-140, GAP-177, GAP-180, GAP-182, GAP-186, GAP-189, GAP-200, GAP-206, GAP-214, GAP-217, GAP-225 and GAP-230. Some may be resolved-history references; each needs explicit classification/reconciliation before the register is considered complete.
- P249 adds a deterministic parser/test to detect duplicate status rows, unclassified narrative references and stale summaries. No gap is automatically changed to RESOLVED.

## P250 implementation update — cumulative release readiness scorecard (2026-11-29)
- Added scorecard that combines P230 release gate with lockfile, migration, security, frontend artifact and gap-register audits; missing evidence fails closed and production remains disabled.
- CI tests and non-blocking scorecard artifact upload are wired. Actual workflow execution and review remain pending.
- Current classified table baseline: 180 unique gap IDs (68 OPEN, 78 PARTIAL, 32 RESOLVED, 2 DEFERRED); 148 outstanding. Nineteen narrative-only identifiers remain to be classified/reconciled. No gap status is promoted by P250.


## P251 implementation update — dependency, CI and migration foundation
- Added a strict preflight for pinned Node/pnpm versions, workspace glob and package-manifest coverage, pnpm lockfile v9 importer completeness, and P237 ordered migration inventory integrity.
- Added contract tests and CI wiring. CI generates a lockfile candidate, runs P251 strict validation, verifies a frozen install and retains P251 evidence.
- The baseline pnpm-lock.yaml is absent. This phase does not fabricate a lockfile or mark dependency reproducibility complete. GAP-228 remains OPEN; GAP-229 and GAP-230 remain PARTIAL pending actual CI, migration and runtime evidence.
- No gap status is promoted by P251. PostgreSQL apply/verify/rollback, RLS and concurrency execution remain pending.


## P252 implementation update — supplier self-service collaboration
- Added supplier-contact authenticated access to released purchase orders and immutable supplier accept/reject responses with expected delivery date, reference, comments, request fingerprint and tenant-scoped idempotency.
- Supplier response actions require recent MFA; draft purchase orders are excluded; response records use forced tenant RLS and forward/rollback migrations.
- External supplier onboarding and verified-email enrollment, binary supplier document storage/expiry automation, quote submission and dedicated supplier portal UI remain outstanding. GAP-072 remains PARTIAL; GAP-073 remains OPEN pending runtime/database verification. No gap status or global counts are promoted.


## P253 implementation update — advanced stocktake controls
- Added zero-stock discovery, blind count masking, optional stock movement freeze enforced by a database trigger, cancellation/unfreeze, batch-level count capture, batch-total reconciliation and idempotent batch-specific variance posting with snapshot consistency checks.
- GAP-083 moved OPEN → RESOLVED at source level. GAP-086 remains OPEN for PostgreSQL migration/rollback, RLS, trigger, concurrency and API runtime acceptance. No other gap status is promoted.
- Current table-derived inventory: 180 unique classified GAP IDs — 68 OPEN, 78 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references still require classification.


## P254 implementation update — POS terminal security lifecycle
- Added versioned one-time terminal secret rotation, suspend/resume, lost-device reporting with server-side revocation and remote-wipe request evidence, configurable idle timeout lock/unlock, and optional cashier/open-shift enforcement.
- Sensitive lifecycle actions require recent MFA. The remote-wipe timestamp is an auditable request marker only; no physical wipe is claimed without a managed-device agent.
- GAP-087 advanced OPEN → PARTIAL. GAP-088 remains PARTIAL and GAP-092 remains OPEN for runtime/device build acceptance. No other status promoted.
- Current table-derived inventory: 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P255 implementation update — POS hardware runtime adapters
- Added bounded ESC/POS 32/42-column receipt generation, private-LAN TCP and allowlisted Linux/macOS serial output, drawer pulse via printer, and generic serial line-decimal scale reading with stability, kg/g conversion, calibration and tare offset.
- Added host/path/config validation, preload IPC and renderer test/config controls. No provider-specific payment terminal or vendor barcode adapter is claimed; physical output and OS builds remain pending.
- GAP-091 and GAP-117 advanced OPEN → PARTIAL. GAP-116 remains PARTIAL; GAP-118 and GAP-120 remain OPEN. No gap is marked resolved by P255.
- Current table-derived inventory: 180 unique classified IDs — 68 OPEN, 78 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P256 implementation update — offline synchronization foundation
- Added OS-encrypted append-only local event/ack journal, fsync-backed writes, pending/byte quotas, atomic compaction, monotonic sequence preservation and legacy plaintext migration.
- Added encrypted four-hour catalogue/price snapshot storage and tenant/store/warehouse/location-bound snapshot API. POS supports cached offline search and a cash-only provisional sale intent/receipt; it is not an official bill or inventory/finance posting.
- Automatic retry uses online events and a fixed 30-second poll; exponential backoff, SQLite transactional storage and crash/process-lock qualification remain.
- GAP-122 and GAP-126 advanced OPEN → PARTIAL. GAP-124/GAP-125 remain PARTIAL; GAP-123/GAP-127/GAP-128/GAP-129 remain OPEN. No gap is resolved by P256.
- Current table-derived inventory: 180 unique classified IDs — 66 OPEN, 80 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P257 implementation update — offline cash sale reconciliation
- Added server-side offline cash-sale event validation, snapshot window/store/shift checks, line/tender arithmetic checks, current price/tax/currency re-quote and expected-total/currency guards inside authoritative checkout.
- Matching sales post a normal POS bill, cash tender and inventory issue with deterministic idempotency. Price/stock/shift/payload mismatches create durable conflicts; supervisors can dismiss with recent MFA and an audit reason.
- POS sync automatically processes server-stored offline sale intents and displays reconciliation conflicts. This does not enable offline card/UPI or create official bills while disconnected.
- GAP-127 advanced OPEN → PARTIAL; GAP-122 remains PARTIAL. GAP-128 remains OPEN for PostgreSQL/RLS/concurrency/full E2E. No gap is marked resolved by P257.
- Current table-derived inventory: 180 unique classified IDs — 65 OPEN, 81 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P258 implementation update — web storefront COD checkout
- Added customer login/MFA, local guest cart persistence and merge into the authenticated server cart; added delivery address/slot, coupon and note inputs, COD checkout, order confirmation/history/cancellation and responsive SEO-aware storefront UI.
- Online PSP session/redirect/refunds and guest checkout remain out of scope. The checkout uses server pricing, promotion, delivery, reservation and order services; browser/database E2E is pending.
- GAP-132/GAP-139/GAP-141/GAP-147/GAP-154 remain PARTIAL with reduced residual scope; GAP-153 remains OPEN. No status promoted to RESOLVED.
- Current table-derived inventory unchanged: 180 unique IDs — 65 OPEN, 81 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.


## P259 implementation update — customer address book
- Added authenticated tenant-scoped customer address list/create/update/delete/default APIs using the existing commerce.customer_addresses table and RLS tenant transaction boundary.
- Address payloads are strictly validated and bounded; maximum 20 addresses per customer. Customer row locking serializes default-address changes; deleting the default promotes the most recently updated remaining address.
- Web storefront now loads saved addresses, selects an address for checkout, saves new/edited addresses, sets defaults and deletes addresses. Address remains a server-validated delivery input; geocoding and serviceability verification are not claimed.
- GAP-146 advanced OPEN → PARTIAL. Current table-derived counts: 180 classified IDs — 64 OPEN, 82 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references still require classification.


## P260 implementation update — customer engagement and order notifications
- Added authenticated customer preference GET/PUT API over existing tenant-isolated customer_preferences. Preferences include order updates, promotional email opt-in and preferred locale; promotional consent changes append a versioned customer_consents event.
- Added a transactional outbox enqueue helper. Order placed, payment confirmed/failed, customer cancellation and store fulfilment status changes queue deterministic idempotent CUSTOMER_ORDER_UPDATE messages only to verified, non-revoked email/SMS contacts when order updates are enabled. No provider calls occur in checkout transactions.
- Storefront now loads and manages communication preferences. The existing notification worker handles delivery/retry when the deployment configures provider credentials; no live delivery is claimed.
- GAP-155 remains PARTIAL with a narrower residual scope; GAP-167 remains OPEN for push tokens/provider delivery. No gap status is promoted to RESOLVED.
- Current table-derived counts: 180 unique classified IDs — 64 OPEN, 82 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P261 implementation update — hosted commerce payment sessions
- Added fail-closed environment configuration for a provider session adapter, HMAC secret, provider code, fixed return/callback URLs and exact HTTPS checkout-origin allowlist. Production adapter/return/callback URLs must use HTTPS.
- Authenticated payment-session API verifies payment ownership, provider identity and pending order state, signs the outbound request, uses a stable adapter idempotency key, bounds request timeout and validates HTTPS checkout URL/origin/session expiry before persisting provider session metadata.
- Storefront exposes online payment only when the adapter is configured, creates/reuses the server payment session and redirects to the allowlisted hosted checkout. Existing signed callback remains the only path to confirm a payment; browser redirect alone never marks paid.
- Added payment session migration 143/rollback, environment example, contract tests and CI wiring. No named PSP SDK, real provider credentials or live provider delivery is included.
- GAP-153 advanced OPEN → PARTIAL; GAP-139/GAP-147 remain PARTIAL with reduced residual scope. Current table-derived counts: 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P262 implementation update — guest checkout and identity linking
- Added public storefront guest email/SMS verification challenge endpoints with HMAC-protected one-time codes, 10-minute expiry, five-attempt cap, per-destination rate limits and notification-outbox delivery.
- Only after successful contact verification does the flow reuse an existing active identity or create a customer identity with a high-entropy random password. Existing MFA-enabled accounts must sign in rather than bypass MFA. New guest accounts can set a password through the seven-day guest capability session; password-setup state is stored on the identity so another verified session can claim the account if an earlier guest session expires.
- Guest identity receives tenant membership and the least-privilege customer tenant role. Guest session bearer tokens are random, stored only as SHA-256 hashes, scoped to tenant/store, expire after seven days and can be revoked. Session can access only its own store's order list/detail/cancellation.
- Guest checkout uses the authoritative commerce cart/checkout/pricing/tax/stock/delivery services and is cash-on-delivery only. Delivery-slot lookup is supported. Order retry uses the persisted cart and client idempotency key.
- Verified contact is recorded separately from alternate-channel fallback consent; the fallback consent column is nullable and event history distinguishes verified from verified_opted_in.
- Added migration 144/forward-safe rollback, contract tests, CORS header support, CI wiring and docs. Guest online payment and mobile guest-session parity remain open.
- GAP-139/GAP-147/GAP-153 remain PARTIAL with reduced residual scope. Current table-derived counts: 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P263 implementation update — mobile guest checkout and payment return continuity
- Expo app now supports guest mode before authentication, local guest cart persistence in SecureStore, email/SMS OTP verification, verified contact fallback consent, guest COD checkout, delivery-slot lookup, GPS coordinates, same-store guest order history/detail/cancellation, password claim and session logout.
- Guest session token is stored in Expo SecureStore and sent only as x-guest-checkout-token to the public guest API; guest checkout remains COD-only. Store changes revoke/clear the scoped guest capability and guest cart.
- Authenticated mobile checkout now uses the P261 configured hosted payment session adapter and opens the validated checkout URL with Linking.openURL.
- P261 return URL now carries payment_id and order_id. Expo parses those UUIDs from universal/custom links, then calls a tenant/customer-owned read-only payment status endpoint; user must sign in before status is shown. App-link host must be configured through BRAND_APP_LINK_DOMAIN to match PAYMENT_ADAPTER_RETURN_URL.
- Added mobile guest/payment return contract tests and CI wiring. No Expo build, OTP delivery, provider sandbox, PostgreSQL/RLS, device E2E or production acceptance is executed here.
- GAP-147 and GAP-153 remain PARTIAL with reduced residual scope; GAP-139 remains PARTIAL because guest online payment and live provider validation remain. Current table-derived counts: 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P264 implementation update — guest online payment and recovery
- Guest COD/online checkout uses server-authoritative checkout. Guest payment sessions are created only after verifying payment ownership against the verified guest session's tenant, store and customer. Guest status is read-only and similarly scoped.
- Web and Expo guest clients can open hosted checkout and verify server payment status after return. The signed provider callback remains the sole settlement authority.
- Failed payment attempts can be retried with a fresh idempotency key and a new order while retaining the guest cart. Same-order expired-session renewal, named provider certification, refunds/chargebacks and automated recovery remain.
- GAP-139/GAP-147/GAP-153 remain PARTIAL; no gap is marked resolved by P264.
- Current table-derived inventory remains 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P265 implementation update — payment expiry and session recovery
- Added serialized payment-session attempt records, active-session replay, same-order expired-session renewal, bounded request lease/cooldown and per-attempt provider idempotency keys.
- Added tenant-scoped expiry worker to release reservations and close overdue pending online orders. Late signed success remains recorded as paid evidence with refund-review flag; it does not reopen the order.
- GAP-153 remains PARTIAL; no gap is marked resolved by P265.
- Current table-derived inventory remains 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P266 implementation update — commerce cancellation and refunds
- Added authenticated/guest customer cancellation and return requests with idempotency and customer/store scope, store review and auditable decisions.
- Eligible unpaid cancellation releases reservations and delivery. Paid online cancellation/return creates a full-order provider refund; signed callback confirms only after exact provider, event, amount and currency validation.
- COD/provider-unavailable/rejected refund paths require manual review. Manual refund confirmation requires recent MFA, exact amount and transaction reference; unknown provider outcomes remain blocked from manual duplicate refund.
- GAP-139/GAP-147/GAP-153 remain PARTIAL; no gap is marked resolved by P266. Partial refunds, item-level return/restocking, exchange and chargeback linkage remain.
- Current table-derived inventory remains 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P267 implementation update — commerce chargebacks and disputes
- Added tenant/store/customer-scoped order disputes linked to settled/refunded payment records, with signed provider webhook ingestion, status mapping, amount/currency validation, event idempotency and regression protection.
- Added store dispute queue/detail, HTTPS evidence references with SHA-256 and deadline checks, MFA-protected evidence/transition actions, and customer/guest status reads.
- Provider callback is the only authority for won/lost. This phase does not post chargeback financial journals or store evidence bytes; external evidence retention, provider polling and chargeback accounting remain.
- GAP-139/GAP-153 remain PARTIAL; no gap is marked resolved by P267.
- Current table-derived inventory remains 180 unique classified IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only references remain to be classified.


## P268 implementation update — customer loyalty foundation
- GAP-237 — High — PARTIAL: Store-scoped loyalty programme configuration, customer points accounts, forced-RLS append-only ledger and idempotent accrual for paid completed ecommerce orders are implemented. Store managers can make MFA-protected documented adjustments; customer/verified guest balance and ledger views are available. Redemption, expiry, refund/return reversal, POS accrual and multi-store wallets remain.
- GAP-238 — Medium — OPEN: Customer referral attribution, abuse-resistant referral eligibility, reward caps and referral campaign administration are not implemented.
- GAP-239 — Medium — OPEN: Loyalty points expiry, refund/return reward reversal, campaign analytics and lifecycle reporting are not implemented.
- Current consolidated status-table inventory before new entries was 194 unique IDs (70 OPEN, 90 PARTIAL, 32 RESOLVED, 2 DEFERRED). With P268 additions: 197 unique IDs — 72 OPEN, 91 PARTIAL, 32 RESOLVED, 2 DEFERRED; 165 outstanding. Nineteen narrative-only references from the historical P249 audit still require reconciliation.
- GitHub Actions remains manually disabled. P268 source contract tests are wired but not executed; migration, TypeScript, RLS, PostgreSQL and browser E2E are pending.
| GAP-237 | High | PARTIAL | Store-scoped loyalty programmes, customer accounts, immutable ledger, MFA-protected adjustments, ecommerce/POS/mobile accrual and redemption, FIFO point lots, expiry, unpaid-cancellation reversal and cumulative ecommerce/POS partial-refund restoration are implemented. P388 adds a tenant-wide customer wallet read model across active store programmes, with store-specific point buckets, expiring-points visibility and a consolidated cross-store ledger. P412 adds explicit idempotent cross-store point transfer between active programmes with matching currency/redemption value and FIFO expiry preservation; direct fungible redemption across stores and local runtime/database/cross-channel acceptance remain | P268/P269/P270/P271/P388 |
| GAP-238 | Medium | RESOLVED | P296 completes the defined single-level referral workflow with per-store invitation/reward caps, minimum qualifying spend, self/shared-contact identity checks, ledger/point-lot reward provenance, aggregate reversal analytics and idempotent proportional clawback for confirmed partial/full refunds. Device fingerprinting and multi-level referral trees remain future enhancements. | P269/P270/P296 |
| GAP-239 | Medium | RESOLVED | Configurable point expiry, FIFO unexpired balance calculation, batch expiry ledger entries, ecommerce/POS redemption restoration, campaign CRUD, five audience segments, award accrual/caps, store-admin campaign UI, aggregate campaign reporting, proportional campaign-award clawback for confirmed refunds, and P294 completed-order cohort/retention and recency-frequency reporting are implemented. PostgreSQL/RLS, concurrency, provider and cross-channel acceptance remain separately deferred as validation work. | P270/P271/P294 |


## P269 implementation update — loyalty referrals
- Added store-scoped random referral codes, pending referral attribution and authenticated/guest application APIs. Self-referrals, repeat referral attempts and existing store customers are rejected.
- Referrer and referred customer receive append-only idempotent bonus entries only after the referred customer's first order is paid and completed. The two customer account locks are acquired in stable customer-ID order.
- GAP-238 advanced OPEN → PARTIAL; GAP-237 remains PARTIAL; GAP-239 remains OPEN. No gap is marked resolved by P269.
- Current consolidated inventory: 197 unique IDs — 71 OPEN, 92 PARTIAL, 32 RESOLVED, 2 DEFERRED; 165 outstanding. Nineteen historical narrative-only references remain to be reconciled.
- Actions are manually disabled. Source contract tests are wired but not executed; migrations, TypeScript, RLS, database concurrency and browser E2E remain pending.


## P270 implementation update — loyalty redemption and expiry
- Added point-lot balances and FIFO redemption allocations; existing positive earn/referral/adjustment entries are backfilled with configured expiry. Expired lots are excluded from quotes even before the worker catches up.
- Checkout redemption applies a server-calculated discount to merchandise lines, recalculates tax, and atomically debits unexpired lots with append-only ledger and redemption records.
- Compensating points are restored on unpaid cancellation, online payment expiry and confirmed full provider/manual refund. Expired source lots receive a 30-day grace restoration lot.
- Added account-first SKIP LOCKED expiry worker. GAP-239 advanced OPEN → PARTIAL; GAP-237/GAP-238 remain PARTIAL. Partial refunds, POS/mobile accrual and redemption, multi-store wallets, referral abuse scoring and campaign analytics remain open.
- Current consolidated inventory: 197 unique IDs — 70 OPEN, 93 PARTIAL, 32 RESOLVED, 2 DEFERRED; 165 outstanding. Nineteen historical narrative-only references remain to be reconciled.
- GitHub Actions is manually disabled; contract tests are wired but not executed. No TypeScript, database, RLS, concurrency, provider or browser runtime pass is claimed.


## P271 implementation update — loyalty campaign analytics foundation
- Added tenant/store-scoped aggregate analytics for loyalty ledger activity, redemptions and reversals, referral qualification and expired points.
- The report validates a positive date range of no more than 366 days, requires the existing store management permission and verifies the active store in a tenant transaction. No customer-level identifiers or contact data are returned.
- This is an incremental P271 delivery only. POS/mobile redemption and partial refund allocation remain open; no product gap status or global counts are promoted.
- TypeScript, PostgreSQL/RLS and API runtime checks have not been executed. GitHub Actions remain manually disabled.


## P271 implementation update — customer mobile loyalty surface
- Customer mobile now reads the selected store's authenticated loyalty balance, lifetime totals and recent ledger, and displays an active referral code where available.
- Redemption estimate is requested from the server; no local point balance calculation or redemption mutation is performed.
- POS and mobile checkout redemption, partial refund allocation/reversal, and campaign configuration/segmentation remain open. No gap status or global count is promoted.
- A contract test is wired into quality gates but has not been executed; GitHub Actions remain manually disabled.


## P271 implementation update — POS loyalty lookup and quote
- Added a POS terminal-authenticated customer loyalty endpoint scoped to the terminal's store and selected customer. It returns that store's active loyalty balance, lifetime totals and recent ledger entries.
- POS UI can load a customer's loyalty balance and request a server-validated redemption estimate within program min/max and available-point limits. The UI explicitly treats the result as a quote only; checkout does not debit points yet.
- POS/mobile checkout redemption and partial refund allocation/reversal remain open. No gap status or global counts are promoted.
- Contract test is wired but not executed; Actions remain manually disabled.


## P271 implementation update — partial refunds and loyalty reversal
- Return approval accepts an optional partial refund amount, validates against order total and existing reserved/confirmed refunds, and keeps cancellation refunds full-only.
- Confirmed provider/manual refunds restore loyalty points cumulatively in proportion to confirmed refund amount. Per-refund records prevent duplicate restoration; unexpired source lots are restored, expired allocations receive a fresh 30-day lot.
- Order/payment state becomes fully refunded only after cumulative confirmed refunds reach the order total.
- POS checkout now supports server-quoted, tax-aware loyalty discounts and atomic bill-linked FIFO point consumption for fully confirmed cash/store-credit tenders. Fully paid POS bills also accrue idempotent store loyalty points at bill posting. Customer mobile supports authenticated and verified-guest single-store checkout redemption through the existing authoritative commerce checkout. Store-managed campaign CRUD, audience preview, five customer segments and paid order/POS campaign reward accrual are implemented with idempotent per-campaign award records. Campaign administration UI, broader campaign operations and full cross-channel acceptance remain open. Contract tests are wired but not executed; no gap status/counts promoted.


## P271 implementation update — campaign award clawback and store operations
- Campaign award clawback is cumulative, proportional and idempotent for confirmed ecommerce and POS refunds. It is applied within the corresponding refund transaction and targets campaign-award lots only, not base or referral awards.
- Unspent points are recovered from original award lots; already-spent points become an account-level liability without negative balances. Redemptions are blocked while liability remains and future eligible point earnings offset it.
- Added a separate Store Admin campaign workspace, aggregate lifecycle reporting, and customer refund history across ecommerce, POS and late-capture sources with loyalty reversal amounts.
- GAP-237 and GAP-239 remain PARTIAL pending local runtime, PostgreSQL/RLS, concurrency, provider and cross-channel acceptance. Global gap counts unchanged.


## P272 implementation update — finance posting outbox and source reconciliation
- Added a durable, tenant-isolated outbox for POS bill sales, ecommerce completed/paid sales, confirmed POS refunds and confirmed ecommerce refunds. Source events are enqueued in the source transaction and keyed idempotently.
- Added a worker with SKIP LOCKED claims, fenced leases, exponential retry, dead-letter recovery, append-only attempts and an MFA-protected operator retry path with a mandatory reason.
- Added source-to-ledger reconciliation for missing sales/refund journals, a finance operations summary endpoint with recent attempt history and a Store Admin Finance Outbox tab for operator visibility/recovery. Ecommerce partial refund journals allocate GST components cumulatively so multiple refunds reconcile to the original order totals at full refund.
- GAP-211 and GAP-214 advance OPEN → PARTIAL. Recount: 197 unique IDs (68 OPEN, 95 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding). No gap is marked RESOLVED; runtime and production acceptance remain pending.


## P273 implementation update — GRN FIFO costing and COGS
- GRN receipts linked to purchase orders capture source unit price and currency into batch or non-batch FIFO cost layers. Non-batch stock issue/write-off/transfer-out consumes FIFO layers; transfer-in carries source weighted cost.
- POS and ecommerce sales journals include COGS/inventory lines only when all linked issue quantities are fully costed in one source currency. Uncosted quantities are explicit and defer journal posting rather than using guessed costs.
- GAP-217 advances OPEN → PARTIAL. Weighted-average valuation, landed-cost/invoice variance, opening-stock backfill, return COGS reversal and local runtime acceptance remain.
- Current register: 197 IDs — 67 OPEN, 96 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. No gap is marked RESOLVED.


## P278 update — 2026-11-30
- Payment failure callback and terminal attempt evidence delivered at source level. GAP-225 remains PARTIAL pending live provider settlement/statutory acceptance; GAP-226 remains OPEN pending runtime validation. Hosted checkout initiation remains open pending concrete PSP adapter configuration.


## P279 implementation update — Subscription hosted checkout (2026-12-02)
- Added tenant-scoped hosted checkout initiation/status APIs for subscription payment attempts. Adapter requests are HMAC-signed and idempotent; checkout URLs are HTTPS-origin allowlisted and expiry bounded. Session request attempts, stale lease recovery and retry cooldown are persisted.
- Subscription callback/return URLs are configured separately from commerce checkout. Only the existing signed subscription confirmation callback can settle invoices and post platform finance ledger entries.
- GAP-220 gains hosted-session source coverage; GAP-221 remains PARTIAL pending tenant billing portal/entitlement completion and external PSP/statutory acceptance. GAP-226 remains OPEN for local/runtime/database/browser validation. Historical classified counts are not recalculated.
- Provider sandbox, credentials, migration/rollback, concurrency, typecheck/build and browser acceptance remain deferred.


## P280 implementation update — Subscription entitlement enforcement and tenant billing portal (2026-12-02)
- Usage recording now checks exact tenant subscription entitlement and monthly limit transactionally, serializes concurrent usage for the same tenant/metric, checks idempotent replay before quota and rejects changed quantity under a reused idempotency key.
- Added tenant-scoped subscription portal, invoice detail and payment-history APIs. Store Admin surfaces plan/status/period, monthly entitlement usage, invoice print/save-PDF and payment attempts; open invoices can initiate P279 hosted checkout.
- GAP-219 advances at source level. GAP-221 remains PARTIAL pending broader billing operations and external PSP/statutory acceptance; GAP-226 remains OPEN pending local PostgreSQL/concurrency/typecheck/build/browser validation. Historical counts are not recalculated.
- No database or provider runtime validation was run; GitHub Actions remain manually disabled.


## P281 implementation update — GST return preparation and IRP/GSP e-invoice lifecycle (2026-12-02)
- Added a configurable provider-neutral e-invoice submit/cancel adapter, leased worker, immutable request idempotency, bounded HTTP timeout, attempt history, exponential retries and terminal failure visibility.
- Submitted IRNs are cancelled only after provider cancellation confirmation. Cancellation requests require a reason and idempotency key and create platform audit events.
- Added GSTR-3B outward invoice less credit-note preparation summary and Superadmin visibility. Input tax credit, reverse-charge, exempt/zero-rated/non-GST classification and GSTN filing are explicitly unavailable; output is not a complete statutory return.
- GAP-225 remains PARTIAL pending live IRP/GSP/GSTN connectivity, complete statutory source data, provider certification and tax/legal sign-off. GAP-226 remains OPEN for local PostgreSQL/runtime/typecheck/build/browser validation. Historical counts are not recalculated.


## P282 implementation update — Store accounting workspace (2026-12-02)
- Added Store Admin finance workspace over existing tenant-scoped finance APIs: initialization, chart of accounts, fiscal periods, manual journals, post/reversal, supplier invoice creation/payments, settlement batches/reconciliation and trial balance/financial/GST reports.
- Added recent-MFA checks for journal posting/reversal, fiscal period close, supplier invoice payment and settlement reconciliation.
- Existing P01/P29 finance schema and services reused; no new migration. GAP-202 (platform Superadmin finance UI) is separate and not altered. GAP-204/205 retain their advanced AP/bank-feed/dispute partials. Historical gap counts not recalculated.
- Local database, role/permission/MFA, browser, typecheck/build and accounting reconciliation acceptance remain deferred.


## P283 implementation update — Bank reconciliation, FX and fiscal close (2026-12-02)
- Added tenant-scoped bank statement imports with payload idempotency, unique lines, opening/closing balance arithmetic, and one-to-one automatic/manual matches to reconciled PSP settlement batches and posted supplier payments. Supplier payment bank matching uses functional-currency amount. Ambiguous/unmatched records remain for operator review.
- Added effective-dated FX rates, functional currency conversion for supplier invoices/payments, carrying AP and realized FX gain/loss postings. Original source-currency values remain preserved.
- Full fiscal-year close posts income/expense balances to retained earnings before period closure; draft journals block closure. Partial periods preserve prior close behavior.
- GAP-216 advances at source level but external bank feeds, unmatched source categories, bank provider formats and runtime reconciliation remain. GAP-208 remains PARTIAL pending broader multi-currency commerce/settlement/FX revaluation. GAP-210 advances with retained-earnings year close; bank/PSP reconciliation and approval/reopen governance remain. Historical counts are not recalculated.
- Local PostgreSQL, RLS, concurrency, accounting review, typecheck/build and browser acceptance remain deferred.


## P284 implementation update — Inventory costing, landed costs and return COGS (2026-12-02)
- Weighted-average valuation now includes non-batch stock and batch FIFO cost layers, remaining landed-cost/variance adjustment balances and FX conversion into functional currency.
- Added idempotent opening stock cost seeding with exact on-hand quantity verification and opening inventory/equity journal; explicit landed-cost allocation to cost layers with proportional consumption into COGS; supplier invoice line-to-PO received quantity matching, price variance calculation and application split between remaining inventory and consumed COGS; negative variance cannot reduce a remaining layer below zero.
- Added POS return COGS reversal at original cost, including consumed landed-cost allocations, for exchange returns, credit notes and confirmed refunds. Returned cost layers retain landed-cost adjustments.
- GAP-217 advances from FIFO-only foundation to weighted average, opening cost, landed cost, supplier variance and return COGS source implementation. GAP-082 advances but still requires local valuation/GL reconciliation acceptance. GAP-103 return cost treatment advances. Historical counts are not recalculated.
- Local PostgreSQL trigger ordering, RLS, concurrent layer consumption, accounting/tax review, typecheck/build and browser acceptance remain deferred.


## P285 implementation update — POS payment and hardware integrations (2026-12-02)
- Added server-side Razorpay order creation with server-held credentials, fixed HTTPS provider origin, timeout, tenant/store/terminal/bill-bound idempotent attempts and payload-conflict rejection.
- Added Razorpay order/payment signature verification. This records authorization evidence only; it does not mark bills paid or settle tenders. Existing signed settlement remains authoritative.
- Added tenant-RLS hardware profile CRUD for printers, scanners, drawers, scales and payment terminals with device-specific configuration allowlists and private IPv4 printer validation.
- GAP-100 / GAP-118 / GAP-120 advance only for source workflows implemented here. Provider capture/status reconciliation, vendor SDK pairing, printer health/HID, physical qualification and local runtime acceptance remain open. No global counts are recalculated and no gap is marked RESOLVED.
- Typecheck/build, migration/rollback, PostgreSQL/RLS, concurrency, Razorpay sandbox, billing settlement E2E and physical hardware validation were not run; GitHub Actions remain manually disabled.


## P286 implementation update — POS GST receipt PDF export (2026-12-02)
- Added a sandboxed Electron PDF export action using the server-returned receipt snapshot. The document includes store registered address/GSTIN, bill/customer references, SKU/quantity, taxable value, separate CGST/SGST/IGST/Cess per line and aggregate tax totals, tenders, paid amount and balance.
- Final-tax-invoice wording is emitted only for an authoritative posted bill; pending-payment bills are clearly marked not final. The renderer has no direct filesystem access; a trusted preload IPC invokes the native save dialog and writes the PDF with owner-only file permissions.
- P286 source scope is advanced POS/offline. Existing server-side offline cash reconciliation checks snapshot expiry, store/terminal, cash shift, price/tax, stock and idempotent posting; existing exchange/payment recovery remains authoritative. No global gap count is recalculated and no gap is marked RESOLVED.
- Typecheck/build, Electron packaging, actual PDF generation, local file-dialog/permissions, tax/legal review and offline concurrency/browser/device validation were not run; GitHub Actions remain manually disabled.


## P287 implementation update — procurement and supplier operations (2026-12-02)
- Three-way match links posted supplier invoice lines to received GRN lines and the same PO line, validates supplier/warehouse/variant and ordered/received/invoiced/matched quantities, computes price variance, serializes invoice-line matching and enforces idempotency.
- Delivery calendar windows are timezone-aware, effective-dated, capacity-limited and protected against overlapping windows. PO-linked bookings have idempotency and guarded state transitions; supplier portal identity is checked against active supplier contacts before window listing/booking.
- Rebate agreements support draft-to-active MFA-gated activation and accrual only when all invoice lines are three-way matched; percent/per-unit math is tested in source contracts and caps/minimums are enforced.
- Document expiry notices cover 30/7/1 days, due-today and expired states, deduplicate per document/notice, queue email outbox messages for linked active supplier contacts and retry when no recipient existed initially. Worker command is registered.
- Remaining open boundaries: actual object-store upload/signing for supplier document binaries, supplier ERP/EDI/carrier integrations, rebate settlement/journal posting and local worker/provider/runtime acceptance. No global gap count is recalculated and no gap is marked RESOLVED.
- Typecheck/build, migration/rollback execution, PostgreSQL RLS, invoice/GRN/PO E2E, capacity concurrency, notification delivery and finance reconciliation were not run; GitHub Actions remain manually disabled.


## P289 implementation update — Delivery dispatch planning (2026-12-03)
- Added scoped route-plan preview with strict delivery eligibility, persisted GPS-coordinate validation, deterministic nearest-neighbour ordering and total great-circle distance. Added driver workload counts to the store driver API and corrected missing delivery service imports.
- This was an interim source snapshot. The later P289 Store Admin dispatch-board update below completes the operator-controlled dispatch scope. Traffic-aware provider routing and shift-calendar automation remain future enhancements; runtime acceptance remains deferred.


## P289 implementation update — Store Admin dispatch board (2026-12-03)
- Added Store Admin delivery dispatch UI for store-scoped queue, status filters, driver workload, assignment/reassignment and route preview. Assignment remains server-authorized and route preview is explicitly non-mutating.
- P289 operator-controlled dispatch source scope is complete. Traffic-aware provider routing and shift-calendar automation are future enhancements; local validation remains deferred. No global gap counts are recalculated and no gap is marked RESOLVED.


## P290 implementation update — Driver app, GPS and proof of delivery (2026-12-03)
- This was an interim P290 source snapshot. Later P290 updates in this register add the carrier booking/tracking/label adapter, unknown-outcome recovery, signed configurable webhook mapping, offline GPS queue/replay and server idempotency. Carrier credentials/provider contracts, storage policy and real-device/provider acceptance remain external gates.


## P288/P290 consolidated implementation update — 2026-12-03
- P288 source coverage now includes online child payment allocation, pickup fulfilment, explicit FX rate snapshots, parent-level payment aggregation, parent cancellation/refund request fan-out and durable compensation recovery. Each store still executes its own cancellation approval/refund, and each child uses the existing payment session/provider callback lifecycle.
- P290 source coverage now includes carrier shipment booking through a provider-neutral REST adapter, persisted idempotency/unknown outcomes, tracking refresh, label retrieval and existing signed webhook reconciliation.
- External/deferred acceptance remains: production FX feed/rate governance, carrier credentials/provider-specific sandbox certification, driver background-location policy and OTP/e-signature policy, PostgreSQL/runtime/build/browser/mobile validation. The later P288/P290 closeout addendum records the latest source hardening; no production acceptance is inferred.


## P288/P290 Razorpay Route and delivery closeout implementation — 2026-12-03
- P288 source adds a Razorpay Route marketplace parent-payment path: one INR Razorpay Order for the parent checkout with seller Linked Account transfers embedded in the order, platform commission in basis points, persisted allocation snapshots, parent payment attempts, transfer reconciliation and signed webhook idempotency.
- Superadmin can map tenant/store records to pre-onboarded Razorpay Route Linked Account IDs under recent MFA and dedicated platform permissions. Linked Account KYC/onboarding itself remains a Razorpay Dashboard/provider process; this code does not create or certify seller accounts.
- Marketplace child orders are now created without separate child checkout sessions when the parent payment method is online; they are marked online/pending and are marked paid only after the signed parent payment capture webhook.
- Store-approved cancellation/return refund intents are aggregated into one parent Razorpay refund. Linked Account transfers are reversed first, bounded by remaining transferred amount. Parent refund status is confirmed only by signed Razorpay refund webhook; provider ambiguity/failure is retained for operator attention.
- P290 retains recipient OTP-secured POD, background GPS task and carrier adapter/webhook lifecycle. SMS/carrier credentials, Route activation, linked-account onboarding, sandbox testing and real-device validation remain external acceptance gates.
- Required secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, DELIVERY_OTP_HASH_SECRET, DELIVERY_OTP_SMS_ADAPTER_JSON and DELIVERY_CARRIER_ADAPTERS_JSON. Do not expose secrets to clients.
- New APIs and operational prerequisites are documented in docs/runbooks/P288-P290-razorpay-route.md.
- No global gap counts are recalculated and no gap is marked RESOLVED. Local migrations/rollback, PostgreSQL/RLS, typecheck/build, Razorpay Route sandbox, webhook/refund/reversal concurrency, SMS/carrier sandbox, Android/iOS background GPS and browser/mobile E2E remain deferred and must be executed before production certification.


## P288/P290 remaining source gaps — historical snapshot superseded by subsequent closeout entries
- The customer-facing multi-store marketplace discovery/cart/checkout/order experience was added in the later P288 storefront implementation below.
- Carrier shipment-create unknown-outcome lookup, provider-reference reconciliation, offline/background GPS buffering and replay, provider reversal ambiguity recovery, Razorpay Route capture/refund/transfer reconciliation and Superadmin monitoring were added in later P288/P290 updates and the consolidated source closeout addendum at the top of this register.
- Remaining items are acceptance gates rather than unimplemented generic source paths: local typecheck/build, migrations/rollback, PostgreSQL RLS/concurrency, browser/mobile E2E, Razorpay Route sandbox, SMS/carrier provider contracts and Android/iOS background GPS/POD device acceptance.
- Section D is source-complete but not production-accepted; keep P291 gated until every applicable acceptance item is evidenced.


## P288 customer marketplace storefront implementation (2026-12-03)
- Added `/marketplace` customer UI: public store discovery, per-store product browsing, cross-store cart (2-10 stores), delivery/pickup selection, customer login/MFA, COD/online checkout, Razorpay Route Checkout launch and parent order history.
- Added authenticated marketplace cart endpoints that create customer carts across seller tenants without requiring a tenant staff membership. Tenant-scoped customer/cart ownership, published marketplace store visibility and active variant checks remain enforced by commerce services.
- Browser session retains parent-order and payment idempotency keys across retries. Existing store-specific storefront now links back to the marketplace.
- Provider-specific carrier field/status maps and lookup/idempotency configuration are implemented as configurable adapter inputs; the remaining work is to populate and verify each carrier's official contract values and complete provider/device acceptance. Local build/typecheck, migrations/RLS, concurrency and browser/mobile E2E remain deferred.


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


## P288 transfer-reversal ambiguity remediation (2026-12-03)
- Added a per-refund/per-transfer reversal ledger with stable idempotency keys and provider reversal references. Ambiguous transfer reversal requests are reconciled by exact refund ID + transfer-row ID + amount before a retry can proceed.
- Superadmin Razorpay reconciliation now polls pending/unknown reversal records and updates transfer reversed totals exactly once when a provider reversal reaches a confirmed state. Parent refunds resume the existing ledger row and stable idempotency keys; no replacement reversal/refund is generated.
- Migration `202612030007-marketplace-transfer-reversal-ledger.sql` and rollback added. Remaining source gaps: local/provider/device validation and external acceptance.


## P288 reversal ledger safety and concurrency
- Each reversal row stores `transfer_reversed_before_minor`, the provider-verified transfer balance before that reversal was requested. A reversal is not marked confirmed until the provider reversal is terminal and `GET /v1/transfers/:id` reports cumulative `amount_reversed` at least equal to the stored baseline plus this reversal amount.
- Transfer aggregate reversal totals are set from the provider's cumulative amount, not incremented from a webhook and then incremented a second time by reconciliation. This avoids double-counting when the signed transfer webhook arrives before the reconciliation call.
- Parent refund amount reservation is serialized with a parent-order advisory lock and rechecked inside the reservation transaction. Concurrent partial refunds cannot independently pass against the same remaining parent balance.


## P288 reversal ledger hardening (2026-12-03)
- Added a pre-reversal provider balance snapshot and require the provider's cumulative transfer `amount_reversed` to reach the expected baseline + reversal amount before marking a reversal confirmed.
- Transfer aggregates now reconcile from the provider cumulative amount, avoiding double increments when webhook and polling recovery race.
- Parent refund reservation now serializes by parent order and rechecks the total under lock, preventing concurrent partial refunds from exceeding the parent payment balance.


## P288 customer and transfer safety completion (2026-12-03)
- Added customer parent-order detail view with per-store order/delivery/tracking status, recent events and a multi-store cancellation/refund request action. The request fans out to seller workflows and reuses the same idempotency key on partial retry; it does not bypass seller approval or Superadmin refund execution.
- Strengthened capture reconciliation to match each seller transfer exactly by transfer ID, source payment, Linked Account, amount, INR currency and parent/child/store/user notes. Unknown/identity-mismatched/contradictory transfers create unresolved attention events. A definitively failed, identity-matched transfer is recorded separately, is treated as no seller funds transferred and is skipped during refund reversal; parent refunds remain blocked for unresolved mismatches and unsettled transfers.
- Remaining P288/P290 work is provider/device acceptance and populating each carrier's provider-specific field/status maps and lookup/idempotency settings from its official contract. Local builds, DB/RLS/concurrency tests, browser/mobile E2E and external provider certification remain deferred.


## P288 automatic reconciliation worker (2026-12-03)
- Added a supervised background worker for due Razorpay parent orders, missed capture callbacks, unresolved seller-transfer mismatches, unsettled transfers, pending/unknown transfer reversals and pending/unknown parent refunds.
- Added `reconciliation_checked_at` checkpoints and due-work indexing to prevent hot-looping while retaining periodic retries. The worker uses persisted idempotency keys and never creates replacement parent orders or refunds.
- Command: `pnpm --dir backend/api run marketplace:razorpay-reconciliation-worker`; supports `--once` (run with `pnpm --dir backend/api run marketplace:razorpay-reconciliation-worker -- --once`) and bounded poll/batch/min-age environment settings. Deployment must register it with the process supervisor.
- Migration `202612030008-marketplace-reconciliation-checkpoint.sql` and rollback added. Provider credentials and external validation remain operator dependencies.


## P290 carrier webhook mapping implementation (2026-12-03)
- Added tenant/carrier-configurable dotted field paths for provider event ID, tracking code, status and note, plus canonical status maps for provider-specific status values. The raw-body HMAC check remains before normalization; the existing idempotent event ledger and delivery state machine remain authoritative.
- The carrier adapter now covers create/lookup, explicit idempotency, label retrieval, tracking refresh and configurable webhook payload/status normalization. Remaining work is provider-contract configuration and sandbox acceptance, not missing generic mapping code.


## P288 Superadmin operations UI (2026-12-03)
- Added a Superadmin `marketplace-route` tab for seller Linked Account mapping/commission setup, parent payment/transfer/reversal/refund reconciliation and approved parent refund execution. Existing backend permission and recent-MFA guards remain authoritative.
- Provider seller onboarding/KYC and production Route activation remain external Razorpay acceptance gates.


## P290 carrier create ambiguity hardening (2026-12-03)
- Carrier create network exceptions, timeouts and malformed success responses now preserve `outcome_unknown`. The adapter only retries after exact provider-reference lookup or explicit provider idempotency support using the original stable key; ambiguous create attempts are not incorrectly marked failed or blindly rebooked.


## P288/P290 follow-up source audit — Razorpay reversal webhook monotonicity (2026-12-03)
- Fixed a source defect where signed transfer reversal webhooks could overwrite the stored cumulative reversal amount with an invalid or stale lower/higher value.
- The webhook now validates the provider total against the transfer amount and last accepted total, flags invalid/missing totals for operator attention, ignores stale lower totals, and applies accepted totals monotonically.
- Added focused source regression cases; they have not been executed. No global gap counts are recalculated and no gap is marked RESOLVED. Section D remains active pending full acceptance evidence.


## P288 follow-up source audit — Razorpay webhook envelope (2026-12-03)
- Fixed a source gap where an empty event ID could be written to the global webhook deduplication key and unsupported event types could reach marketplace event processing.
- Webhook input now validates a bounded safe event ID, permits only subscribed event types, selects the matching payload entity family, and handles malformed JSON/missing entities without persisting an event.
- Added focused source regression tests; not executed. No gap count recalculation or RESOLVED status is claimed.


## P290 follow-up source audit — OTP/POD completion authority (2026-12-03)
- Closed a source-level security gap: generic delivery transitions and carrier delivered webhooks could bypass the recipient OTP/POD completion path.
- Only OTP-verified POD may now complete a delivery; carrier delivered notifications are recorded as awaiting recipient proof and do not update delivery status.
- Added focused policy regression coverage; not executed. No global gap count recalculation or RESOLVED status is claimed.


## P290 follow-up source audit — carrier webhook envelope (2026-12-03)
- Added bounded event ID, tracking code and status validation before carrier webhook persistence, preventing empty/invalid event identifiers from being used as deduplication keys.
- The provider signature must be checked against the exact raw request body before normalization. Added focused contract tests; not executed. No gap count recalculation or RESOLVED status is claimed.


## Section E P291 gap disposition — 2026-12-03
- **P291 source gaps closed:** customer mobile push registration/revocation and active-device lookup; transactional order push enqueue with per-device idempotency; opt-in Expo push outbox delivery; explicit mobile permission controls; on-device reverse geocoding to prefill saved-address forms.
- **Preserved controls:** tenant RLS, authenticated customer ownership, verified email/SMS fallback, order-update preference, no inline provider calls, no location permission request before user action.
- **Deferred acceptance (not source gaps):** dependency install/native rebuild, typecheck/build, tests, migration/rollback execution, PostgreSQL RLS/concurrency, Expo provider credentials/receipts, and real-device delivery.
- **P292–P294 remain planned and must be implemented in their own single-commit phases.**


## Section E P292 gap disposition — 2026-12-03
- **GAP-169 RESOLVED at source:** Store Admin can load and save marketplace discovery settings using authenticated store-scoped APIs.
- **GAP-173 remains OPEN:** cross-tenant discovery still scans active tenant storefronts sequentially; shared search projection/cache, ranking analytics and large-market scale testing are not part of P292.
- **GAP-174 remains OPEN:** PostgreSQL discovery migration, RLS, geo-distance, postal/service-area filters and browser/mobile E2E require user-run validation.


## Section E P293 gap disposition — 2026-12-03
- **GAP-224 RESOLVED at source:** Superadmin now provides consolidated tenant lifecycle, subscription plan change, usage/entitlement, platform finance/invoice and operational dashboard workflows.
- Tenant suspend/close controls retain the existing per-tenant session revocation behavior. Plan changes use existing proration, credit-note and signed payment confirmation paths.
- Local API/UI builds, migration/runtime, permission/RLS and browser acceptance remain deferred; no production certification is claimed.


## Section E P294 gap disposition — 2026-12-03
- **GAP-239 RESOLVED at source:** loyalty expiry, redemption restoration, campaign lifecycle/award caps, refund clawback and aggregate reporting are implemented; P294 adds repeat-purchase cohorts and recency/frequency segments.
- **GAP-238 remains PARTIAL:** referral attribution and reward issuance are implemented; device-level abuse scoring and advanced multi-level referral controls remain separate open enhancements.
- Retention analytics are aggregate-only and limited to completed, paid ecommerce orders; POS cross-channel customer identity consolidation and multi-store wallet consolidation remain out of scope.


## P295 — Marketplace discovery scalability — 2026-12-03
- GAP-173 RESOLVED at source level: public marketplace listing uses a shared indexed search projection instead of sequential per-tenant queries. Storefront, store, registered-address, discovery-profile and operating-hours changes refresh the projection.
- Added per-store daily impression/click counts, click-through rate and click-based ranking. Store Admin analytics uses the existing store discovery permission and tenant context.
- GAP-174 remains OPEN for deferred migration/rollback, PostgreSQL/RLS, query-plan/load, geo-filter and browser/mobile acceptance. No production readiness is implied.


## P296 — Referral integrity and refund-safe rewards — 2026-12-03
- GAP-238 RESOLVED at source level for the defined single-level referral product: configurable per-store invitation/reward caps, minimum qualifying spend, self/shared-contact identity checks, two-sided reward provenance and proportional partial/full refund clawback.
- Provider-confirmed and manually evidenced refunds invoke the same transaction-scoped clawback. Available points are recovered; points already spent become explicit loyalty clawback debt. Referral analytics distinguish pending, rejected, partially reversed and fully reversed rewards.
- Device fingerprinting and multi-level referral trees are not claimed. Device-level scoring requires a privacy-reviewed identity and retention design and remains a future enhancement.
- P295 follow-up fixes cross-tenant impression aggregation and store-row trigger ID resolution. Local validation remains owner-deferred.


## Section E closeout — P291–P297 — 2026-12-03
- P291–P294 delivered customer mobile lifecycle, store discovery/engagement, SaaS administration and retention reporting.
- P295 closes GAP-173 with the shared indexed marketplace discovery projection and ranking analytics. P296 closes GAP-238 with referral caps, identity abuse checks, reward provenance and refund-safe clawbacks. P297 closes GAP-166 with export completion, auditable deletion workflow, legal/operational holds and retention redaction.
- GAP-174 is DEFERRED by user instruction: source is delivered; migration/rollback, PostgreSQL/RLS, geo/query-plan/load and browser/mobile acceptance are owner-run local validation gates.
- Latest register: 197 unique gap IDs — 63 OPEN, 93 PARTIAL, 38 RESOLVED, 3 DEFERRED. These statuses distinguish source gaps from deferred acceptance; they do not certify production readiness.


## Section F — P298 implementation update — 2026-12-03
- GAP-133 RESOLVED at source level: authenticated/guest order creation, idempotency, stock reservation, lifecycle and direct Razorpay Standard hosted checkout are present.
- GAP-177 advances OPEN → PARTIAL. Razorpay Payment Link creation, signed callback/webhook, provider re-fetch, captured amount/currency/session validation and local payment status polling are implemented. Provider refund/chargeback automation and scheduled reconciliation remain.
- GAP-139 and GAP-140 remain PARTIAL for refunds, chargeback ledger posting, return restocking, evidence retention and provider acceptance. GAP-182 remains PARTIAL for partial capture and full chargeback reconciliation; P288 source capabilities are retained.
- Section F source register: 197 unique IDs — 60 OPEN, 95 PARTIAL, 39 RESOLVED, 3 DEFERRED. Validation statuses remain owner-deferred and are not production certification.


## Section F — P299 implementation update — 2026-12-03
- Added direct Razorpay Standard refund dispatch for captured INR payments with a stable local refund UUID as X-Refund-Idempotency, signed refund.processed/refund.failed webhooks, provider API identity verification and reconciliation of unknown outcomes.
- Store Admin has a refund queue with provider reconciliation and same-idempotency retry after a no-match result; retry requires recent MFA. Existing cumulative partial-refund caps and loyalty/referral reversal hooks remain authoritative.
- GAP-139, GAP-140 and GAP-177 remain PARTIAL for return restocking, chargeback ledger/evidence lifecycle, scheduled reconciliation and deferred provider/runtime acceptance. GAP-182 remains PARTIAL for multi-store partial capture and chargeback allocation.
- Register inventory remains 197 unique IDs — 60 OPEN, 95 PARTIAL, 39 RESOLVED, 3 DEFERRED.


## P300 — Chargeback ledger and dispute evidence lifecycle — 2026-12-03
- P300 adds finance.chargeback_posting_outbox and immutable finance.chargeback_ledger for commerce.order_disputes, including reserve and known terminal outcome backfill for existing disputes. Reserve: debit chargeback receivable (1110), credit processor clearing (1020). Provider-confirmed win: debit clearing, credit receivable. Provider-confirmed loss: debit chargeback loss expense (5800), credit receivable. Terminal postings are exclusive and wait for reserve posting.
- Stored billing refund-dispute evidence receives retention records only under an explicit tenant policy. Legal holds and append-only lifecycle events are supported. Deletion requires terminal dispute, expired policy, no active hold/in-flight or ambiguous provider submission, and exact HTTPS storage-gateway confirmation bound to object key, SHA-256 and stable idempotency.
- GAP-139, GAP-140, GAP-147, GAP-153, GAP-177 and GAP-211 remain PARTIAL; P300 closes their chargeback accounting/evidence-retention source slice, not remaining refund/return/provider/accounting/runtime residuals.
- Local migration/rollback, builds, tests, PostgreSQL/RLS/concurrency, finance posting, storage integration and browser acceptance remain deferred by user instruction.


## P301 — Marketplace saga crash recovery — 2026-12-03
- Added persisted checkout context and per-child saga checkpoints before multi-tenant child creation. Checkpoints include stable cart/tenant/store identity, delivery and profile snapshot, payment/fulfilment mode, settlement currency and FX rate/source.
- Child creation is leased and replayed with the same idempotency key. A crash after child checkout but before parent-child linking can be recovered without creating a second child order; parent totals/status are finalized only after all checkpoints are linked.
- Failed sagas retry cancellation compensation. Ambiguous unlinked child outcomes are replayed to recover identity; if still unresolved they are placed in manual review. A bounded worker and MFA-protected platform recovery action are provided.
- GAP-187 advances OPEN → PARTIAL. Legacy preparing parents created before P301 without persisted context require manual attention; local migrations, builds, tests, PostgreSQL RLS/concurrency and runtime acceptance remain deferred.


## P302 — Cross-store marketplace operations console — 2026-12-03
- GAP-188 RESOLVED at source level: Superadmin can search marketplace parent orders and inspect store child references, saga checkpoint states and recent append-only events. Customer address/profile data and provider secrets are excluded.
- Read visibility requires persisted `platform.marketplace.route.read` permission through SELECT-only RLS policy extensions; customer write ownership policies remain unchanged.
- Migration/rollback, PostgreSQL RLS, API authorization, build/test and browser acceptance remain deferred under the user's local validation instruction.


## P303 — Store delivery configuration workspace — 2026-12-03
- GAP-191 advances OPEN → PARTIAL. Store Admin now configures delivery fees, COD, service limits, tax-code reference, slot policy, service zones and delivery-slot generation/closure. Existing dispatch, driver assignment and route preview are integrated in the same workspace.
- Driver onboarding/availability schedules, polygon geofences, shift-calendar automation, notification workflows and owner-deferred build/browser acceptance remain outstanding.


## P304 — Driver availability and shift scheduling — 2026-12-03
- GAP-192 advances OPEN → PARTIAL. Driver mobile workflows already include secure sign-in, assigned jobs, status progression, offline GPS buffering/replay, background location and recipient OTP/photo/signature proof. P304 adds persisted availability/leave windows, overlap prevention, Store Admin schedule controls and assignment-time availability enforcement.
- Driver onboarding/invitation lifecycle, recurring shift templates, physical-device acceptance and owner-deferred migration/build/test checks remain outstanding.


## P305 — Polygon delivery service zones — 2026-12-03
- GAP-193 advances OPEN → PARTIAL. Delivery service zones now support optional closed Polygon GeoJSON rings, coordinate bounds validation, point-in-polygon matching and exclusion holes alongside existing city/postal/radius criteria.
- Interactive map drawing, self-intersection/topology validation, multipolygon editing and owner-deferred migration/build/browser acceptance remain outstanding.


## P306 — Workload-balanced multi-driver dispatch — 2026-12-03
- GAP-194 advances OPEN → PARTIAL. Store Admin can preview balanced stop allocation across active drivers using current workload and route distance, then apply the confirmed batch atomically after server-side delivery/member/availability revalidation.
- Traffic-aware routing, live ETA, continuous dynamic reassignment and automated shift-calendar orchestration remain future work. Owner-deferred database/build/test/browser acceptance remains separate.


## P307 — Customer delivery tax summary and accounting trace — 2026-12-03
- GAP-199 RESOLVED at source level: delivery fee is a separately calculated taxable service component, its taxable value and GST components are persisted, exposed in customer order details and separately posted in finance journals. Storefront now displays and prints the item and delivery tax breakdown.
- This is an order tax summary, not legal certification or a replacement for statutory GST invoice controls. Tax-code configuration, legal review and local/runtime acceptance remain deferred.


## P308 — Customer proof and delivery issue resolution — 2026-12-03
- GAP-195 advances OPEN → PARTIAL. Customer order detail now displays OTP-verified recipient/signature/time and photo-availability metadata. Customers can report delivery issues with payload-bound idempotency; Store Admin can triage, resolve or reject with mandatory resolution notes.
- Existing private photo binary endpoint remains separately authenticated. Physical-device acceptance, delivery notification, provider integration and local migration/build/test/browser validation remain deferred.


## P309 — Recurring delivery slot calendar and holiday closures — 2026-12-03
- GAP-197 advances OPEN → PARTIAL. Stores can define weekly local-time schedules, cutoff minutes and generation horizon; server generation uses the store timezone, skips configured blackout dates and duplicate slots, and checkout/listing enforce cutoff.
- Automated push/SMS reminders, holiday-calendar imports, advanced one-off exceptions and DST-specific acceptance remain open/deferred.

- P321 hardens the existing supplier invoice-to-PO line match: integer-only unit-price/quantity/value/variance arithmetic, replay-safe same-match handling, conflicting rematch rejection and conditional update race detection. GAP-204 remains PARTIAL: explicit GRN-level allocation, supplier credit/debit notes, TDS and approval workflow remain; no global counts or statuses are promoted.

- P322 adds explicit supplier invoice line to completed PO goods-receipt line allocations, with accepted-quantity caps for quality-controlled GRNs, tenant/supplier/currency/PO validation, idempotency and append-only-style match evidence in the existing RLS table. GAP-204 remains PARTIAL for supplier credit/debit notes, TDS, approvals and exception resolution; no global gap counts or statuses are promoted.

- P323 adds supplier credit notes against accepted P322 GRN match evidence, original expense/asset and input-GST reversal journals, payable/advance classification, idempotency, immutable tenant-isolated evidence and supplier-payment balance reduction. GAP-204 remains PARTIAL for debit notes, TDS, approvals and broader three-way exception handling; no global counts or status are promoted.

- P324 tightens supplier credit notes to require P320 supplier-accepted return receipt evidence, matching item identity to the original GRN and capping cumulative credits at the supplier-accepted quantity. GAP-204 remains PARTIAL for debit notes, TDS, approval workflow and full operational acceptance; no global gap counts/statuses are promoted.

- P325 adds optional supplier-payment TDS withholding, statutory section/rate/base evidence, server-calculated withholding, liability-account validation, gross AP settlement split between net bank and TDS payable, and request-fingerprint idempotency. GAP-204 remains PARTIAL for debit notes, approval workflow, statutory rate/threshold governance and full acceptance; no global gap count/status promotion.

- P326 corrects P325 supplier-payment TDS contract details: includes posted supplier credits in payable balances, preserves legacy idempotent replays, validates nonzero functional withholding and constrains TDS to its taxable base. GAP-204 remains PARTIAL; no global counts/statuses promoted.

- P327 corrects the TDS migration chain and minor-unit request validator after P325/P326. GAP-204 remains PARTIAL; no global status/count promotion.

- P328 extends Store Admin Accounting UI for GRN invoice matching, supplier credit notes and TDS-aware supplier payments. GAP-202 remains PARTIAL for broader finance workbench completeness, UX polish and runtime acceptance; GAP-204 remains PARTIAL for supplier debit notes, approval workflows and statutory governance. No global counts/statuses promoted.

- P329 adds partial PSP payment/refund allocations across multiple settlement batches with cumulative source-balance caps and amount-aware replay checks. GAP-205 remains PARTIAL for bank statement ingestion, automated matching, bank feeds, chargebacks/disputes and runtime acceptance; no global status/count promotion.

- P330 corrects partial settlement replay so an existing batch's allocations are excluded from its own balance check while other batches remain reserved. GAP-205 remains PARTIAL pending bank-feed automation and runtime acceptance.

- P331 hardens the TDS request validator and rotates finance UI idempotency keys after successful supplier credit-note/GRN-match actions. GAP-202 remains PARTIAL pending broader finance workbench coverage and runtime acceptance.


## Section F source audit — P332 (2026-12-03)
- Audited finance, commerce and delivery source gaps against P189/P214/P273/P283/P298–P331. Updated source statuses/descriptions only where later commits demonstrably added capabilities: GAP-082, 142, 145, 178, 201, 202, 204, 205, 208, 211 and 216 now reflect PARTIAL source delivery.
- No gap is marked RESOLVED by this audit. No global gap totals are recalculated. Local migrations, PostgreSQL/RLS/concurrency, builds/tests, browser/mobile, provider sandbox and production acceptance remain owner-deferred.
- Highest remaining Section F functional work: multi-store courier consolidation (GAP-183/198), carrier integrations (GAP-196), supplier debit-note/approval workflows (GAP-204), marketplace chargeback/seller settlement convergence (GAP-139/140/177/182/205/207), complete return/exchange finance (GAP-211/217), and remaining delivery serviceability/operations edge cases (GAP-134/170/178/183).

- P333 adds bounded carrier response parsing, streamed label-size enforcement and deterministic rejection vs ambiguous outcome classification. GAP-196 remains PARTIAL pending named provider connectors, rate shopping, carrier settlement and runtime certification.

- P334 allows empty non-2xx carrier responses to use status-based outcome classification while successful responses still require bounded JSON objects. GAP-196 remains PARTIAL pending named providers, rate shopping and carrier settlement.

- P335 adds supplier debit-note claim issuance against accepted supplier returns, supplier acknowledgement/rejection, and partial/full settlement linked to incoming supplier credit notes without duplicate journals. GAP-204 remains PARTIAL for approval workflow, statutory TDS governance, supplier portal automation and full runtime acceptance.

- P336 corrects supplier debit-note claim cumulative value and GST caps across split GRN matches for a single invoice line. GAP-204 remains PARTIAL for approval workflows, statutory governance and runtime acceptance.

- P337 corrects the supplier debit claim tax accumulator and adds a split-allocation rounding contract. GAP-204 remains PARTIAL pending approval workflow and runtime acceptance.

- P338 adds database-level supplier debit-note claim transition/settlement invariants, concurrent over-settlement prevention and immutable settlement evidence. GAP-204 remains PARTIAL pending approval workflows and statutory/operational acceptance.

- P339 permits an acknowledged supplier debit-note claim to transition directly to settled when a single accepted supplier credit note fully covers it. GAP-204 remains PARTIAL for invoice/payment approvals and runtime acceptance.


- P341 adds a parent-order delivery visibility rollup for marketplace orders, aggregating child-store delivery-leg status/counts, tracking codes and timestamps. It explicitly identifies that legs remain independent; no shared courier/route/ETA is claimed. GAP-183 and GAP-198 remain PARTIAL pending cross-store serviceability, single-courier orchestration, shared routing/ETA and operational acceptance.


- P342 preflights every child store's marketplace delivery quote before creating a multi-store parent-order saga, validating each store's delivery availability, service zone, distance, COD, selected slot and tax prerequisites. The requested slot is now preserved from cart resolution into both preflight and checkout. GAP-183/GAP-198 remain PARTIAL pending shared fee calculation, single-courier dispatch and shared route/ETA.


- P343 adds maker-checker approval for new supplier invoices, prevents self-approval, requires a reason and recent MFA, records append-only tenant-isolated evidence, and blocks supplier payment until approval. Existing invoices are backfilled approved. GAP-204 remains PARTIAL for payment approvals, statutory TDS governance, supplier portal automation and runtime acceptance.


## P344 Section F delivery status reconciliation (2026-12-03)
- GAP-183 advances OPEN → PARTIAL because P342 now performs authoritative per-store delivery quote/serviceability preflight before creating a marketplace parent-order saga. Multi-store fee aggregation, coordinated capacity/slots, shared dispatch/tracking and one-courier routing remain.
- GAP-198 remains OPEN: P341 only aggregates customer visibility across independent store delivery legs and explicitly reports no shared courier, route or ETA. No single-courier collection or cross-store dispatch has been implemented.
- P341/P342 phase notes are corrected to reflect these distinct statuses. No global gap totals are recalculated; runtime validation remains owner-deferred.


- P345 extends GAP-183 partial delivery coordination: multi-store marketplace preflight now requires all stores to select a slot when any one does and verifies that all selected windows overlap before parent saga creation. Per-store slot reservations remain separate; cross-store capacity pooling and courier/route/ETA consolidation remain open. GAP-198 stays OPEN.


## P346 implementation update — Supplier payment maker-checker approval (2026-12-03)
- Added pending supplier payment requests, distinct-user MFA review, approval/rejection notes, tenant-isolated queue, append-only evidence and retry-safe payment posting.
- GAP-204 remains PARTIAL. Effective-dated statutory TDS sections/rates/thresholds/exemptions, supplier portal workflow and operational acceptance remain outstanding. No global counts recalculated.

 
- P347 adds an effective-dated, tenant-scoped supplier TDS rule catalogue and an annual threshold preview with integer arithmetic and append-only configuration evidence. This is governance foundation only: payment requests still accept manual TDS values until a follow-up binds the selected rule/certificate snapshot to approval and posting. GAP-204 remains PARTIAL.

- P348 binds configured TDS rule calculations to maker-checker supplier payment requests and persists the selected rule/calculation snapshot on the payment ledger. Supplier-row locking serializes threshold consumption. Manual legacy TDS remains available; lower/nil certificates, PAN classification and statutory reporting remain. GAP-204 stays PARTIAL.

- P349 adds the Store Admin maker-checker payment queue and effective-dated TDS rule workbench, including rule selection for payment requests. Also fixes original-request idempotency replay and zero-taxable threshold behavior. GAP-204 remains PARTIAL for lower/nil certificates, PAN classification, supplier portal and statutory reporting.

- P350 adds supplier lower/nil TDS certificate records, independent MFA verification/revocation, validity/cap evidence and tenant-isolated append-only events. Rule-backed payment approval applies verified certificate rates and caps, and retains certificate evidence in the payment snapshot. Supplier portal upload/issuer verification, PAN classification and statutory reporting remain; GAP-204 remains PARTIAL.

- P351 completes the Store Admin certificate workbench for P350's certificate API: pending certificate creation, status display and independent verification action. Browser/MFA/role acceptance remains deferred; GAP-204 remains PARTIAL for supplier portal intake, issuer verification and statutory reporting.

- P352 adds supplier-portal TDS certificate submission/listing scoped to the authenticated supplier contact, with idempotency and pending finance verification. It does not claim file upload/storage or issuer-side certificate verification; GAP-204 remains PARTIAL.

- P353 adds a dedicated supplier portal UI for supplier sign-in/MFA, purchase-order responses and TDS certificate submission/listing. Binary document upload/storage and issuer-side verification remain outstanding; GAP-204 remains PARTIAL.

- P354 adds customer-owned, tenant-safe consolidated delivery run planning for marketplace parent orders. It snapshots all child-store pickup legs and the customer destination, validates coordinated slot windows, and calculates a road-route preview/ETA only when configured routing and complete GPS coordinates are available. GAP-198 advances OPEN → PARTIAL; actual single-courier dispatch and provider tracking remain.

- P355 adds configurable multi-pickup carrier dispatch for consolidated parent delivery runs, with stable idempotency and explicit ambiguous-outcome holding. No named carrier is claimed active; provider lookup/webhooks and child delivery-state convergence remain. GAP-198 stays PARTIAL; GAP-196 stays PARTIAL.


## P346–P355 ten-phase audit — 2026-12-03
- Ten consecutive phases were committed separately from P346 through P355. Delivery outcomes: supplier payment maker-checker; effective-dated TDS governance and payment binding; Store Admin and supplier portal workflows; consolidated parent delivery route planning; configurable multi-pickup carrier dispatch.
- GAP-198 advanced OPEN → PARTIAL through consolidated parent route planning and a multi-pickup dispatch adapter. No gap is marked RESOLVED solely from this batch.
- The six validation-only gaps GAP-138, GAP-148, GAP-160, GAP-168, GAP-179 and GAP-186 are reclassified DEFERRED for the user's local migration/RLS/build/test/device/browser acceptance, per project instruction. These are not counted as functional gaps.
- GAP-204 description is reconciled with P343/P346–P353 delivery. Remaining: binary evidence upload/storage and issuer verification, PAN/taxpayer classification, statutory section/rate/threshold governance and reporting, plus full three-way exception closure.
- P356 adds provider lookup reconciliation for ambiguous consolidated carrier dispatch outcomes; carrier webhooks and per-child state convergence remain.

- P357 adds HMAC-signed platform carrier webhooks with replay/conflict protection and parent-run pickup-leg status updates. Provider-reported delivery completion remains awaiting recipient proof; child tenant delivery records are not falsely completed. GAP-198 remains PARTIAL for child delivery-state convergence, named carrier qualification and provider acceptance.

- P358 synchronizes signed provider pickup/in-transit/attention/recipient-proof-pending state into each child tenant's delivery record using separate external-carrier fields and immutable per-delivery event evidence. It does not overwrite internal delivery status or bypass POD/OTP. GAP-198 remains PARTIAL for native delivery lifecycle convergence and provider qualification.

- P359 exposes P358 external carrier state in Store Admin delivery queue and customer mobile marketplace order details, including consolidated run/tracking/ETA and per-store pickup status. GAP-198 remains PARTIAL for native internal delivery/POD state convergence and provider certification.

- P360 advances GAP-143 OPEN → PARTIAL: expired direct-Razorpay orders are reconciled against the provider before stock/loyalty release; captured payments are confirmed, active links are cancelled and re-read, and ambiguous/pending provider states are deferred with bounded retry. Custom payment-adapter reconciliation remains.

- P361 advances GAP-213 OPEN → PARTIAL with audited export packs (Tally XML journal vouchers, normalized Zoho journal CSV, trial balance, posted journal register, GST purchase, TDS and provider settlement registers). Live e-invoice/e-way bill, GST sales/return, statutory filing/provider submission and certified import acceptance remain.

- P362 adds tenant-scoped read-only export history and corrects trial balance to exclude draft/reversed/out-of-range journals. GAP-213 remains PARTIAL pending full statutory/e-invoice/e-way bill and certified import formats.


## P363 implementation update — GST outward sales register (2026-12-03)
- Added an audited GST sales-register export pack covering posted POS invoices and completed paid/refunded ecommerce orders with line-level taxable values, CGST/SGST/IGST/cess rates and amounts, document status, store/channel and buyer reference.
- Ecommerce delivery service is exported as a separate tax line using its persisted taxable and GST snapshots; it is not merged into merchandise line tax.
- The export is date-bounded, tenant-scoped, MFA-protected through the existing export route, capped at 50,000 rows, CSV-injection-safe and SHA-256 audited. This is an outward sales register, not a statutory GSTR-1 filing or return-adjustment pack.
- GAP-213 remains PARTIAL pending GST return/credit-note adjustments, HSN/SAC classification, e-invoice/e-way bill and statutory filing integration. Local DB/build/test/browser acceptance remains owner-deferred.

- P363 advances ecommerce return accounting: confirmed refunds now post COGS reversal for restocked return lines at the original weighted issue cost; reconciliation can enqueue missing return COGS journals for historical confirmed returns. Disposed returns are not treated as inventory receipts. Ecommerce exchange replacement and price-difference settlement remain.

- P365 advances GAP-185 OPEN → PARTIAL with coordinated parent pickup runs and per-store pickup slots/codes/COD amounts. Store hand-off, pickup verification and COD settlement remain for follow-up phases.

- P366 adds store-side ready/collected hand-off with HMAC pickup-code verification and COD confirmation through the existing order payment state machine; parent pickup status and immutable events are synchronized.

- P367 adds tenant-scoped store pickup slot windows, store admin publishing/cancellation and a marketplace availability preflight. Parent plan creation now rejects times not matching a published active window; capacity reservation is not yet atomic and remains next.

- P368 atomically reserves each selected store pickup window under row lock, compensates partial multi-store reservations on failure, and releases capacity on eligible customer cancellation. Replanning is allowed after cancellation; cancellation is blocked once a store begins preparation.

- P369 wires the published pickup schedule into Store Admin and customer mobile order detail, including per-store slot selection, confirmation, pickup codes, COD due and cancellation/replan.


- P370 adds road-aware multi-store pickup sequencing using configured road matrices, pickup time-window feasibility, persisted distance/duration and explicit non-road fallback. Live traffic/rerouting remain.


## Section F P371 implementation update — 2026-12-03
- GAP-236 resolved in source: organization-level configurable invitation approval, tenant-owner approver permission, MFA-protected approve/reject, self-approval prevention, email delivery only after approval and acceptance blocked until approval. Policy and decisions are audited.
- Local migration/RLS/build/test/browser acceptance remains owner-deferred.


- P372 hardens GAP-236: invitation creation now reads the organization approval policy in the invitation route transaction; a scoped regression contract checks policy lookup and pre-approval delivery suppression.


- P373 advances GAP-184 OPEN → PARTIAL: multi-currency parent settlement now supports validated FX quotes, immutable quote snapshots and explicit source/as-of evidence; runtime provider and settlement acceptance remain deferred.


- P374 exposes P370's route estimate and per-stop ETA in the customer mobile order detail: optimized road distance/duration when available, and the explicit fallback reason otherwise. The UI contract is wired to a root package script.
\n\n## P442 implementation update — supplier invoice exception audit history visibility (2026-12-04)\n- The finance exception queue now returns a bounded latest-100 event history per exception under the same tenant scope. Store Admin exposes the actor user ID, event type, timestamp and recorded note/backfill metadata.\n- This improves review transparency but does not close the remaining GAP-204 statutory scope. Government issuer verification and official eTDS/FVU filing remain PARTIAL. No global gap counts or statuses are changed.\n- Local API/database/RLS, TypeScript/build and browser acceptance remain owner-deferred.\n
## P443 implementation update — Supplier PAN holder classification
- The authoritative withholding preview and tenant-scoped audited TDS register now include the PAN holder classification already derived during supplier PAN capture. PAN remains masked in exports; no plaintext or encrypted PAN material is exposed.
- GAP-204 remains PARTIAL. Government issuer verification and official eTDS/FVU filing still require a real authorized provider and verified external acceptance. No gap-count/status promotion is made.

## P444 implementation update — Supplier TDS filing data-readiness
- Added a finance-MFA-protected tenant-scoped preflight and Store Admin summary for missing TDS section, supplier PAN profile/manual review, PAN holder classification and payment journal evidence. The bounded scan returns no PAN material and is explicitly not a statutory validation or filing service.
- GAP-204 remains PARTIAL: government issuer verification, official eTDS/FVU file generation/validation/submission and statutory acceptance remain dependent on an authorized integration and external evidence. No count/status promotion.

## P445 implementation update — Outward GST rate-wise summary
- Added tenant-scoped rate-component aggregation for POS and completed paid/refunded ecommerce outward lines, exposed in Store Admin with line count, taxable value and CGST/SGST/IGST/cess totals.
- GAP-203 remains PARTIAL: HSN/SAC statutory classification, full return adjustments/reconciliation, reverse charge and official GSTR filing remain. No count/status promotion; local runtime validation remains owner-deferred.

## P446 implementation update — Supplier input GST component exceptions
- Added a tenant-scoped date-bounded review of supplier invoice lines where input tax does not reconcile to CGST/SGST/IGST/cess components, surfaced in Store Admin with supplier/invoice context.
- GAP-203 remains PARTIAL for HSN/SAC classification, statutory ITC and return adjustments/reconciliation, reverse charge and official filing. No count/status promotion.

## P447 implementation update — Product HSN/SAC classification
- Added validated tenant product HSN/SAC capture and audited maintenance; pricing snapshots it onto POS and ecommerce sale lines; GST sales export and rate-wise summary include the snapshot. Historical sales remain unclassified pending governed backfill.
- GAP-203 remains PARTIAL for verified historical/product classification, statutory HSN summary requirements, credit/debit note and return adjustments, reverse charge and official GSTR filing. No count/status promotion.

## P448 implementation update — HSN/SAC classification coverage
- Added a tenant/date/store-scoped POS/ecommerce coverage report showing classified and unclassified sale lines and unclassified taxable value, surfaced in Store Admin. This measures snapshot presence only, not HSN/SAC code validity.
- GAP-203 remains PARTIAL for historical backfill, statutory HSN summary validation/thresholds, return adjustments, reverse charge and official GSTR filing. No count/status promotion.

## P449 implementation update — Governed HSN/SAC backfill
- Added provenance-aware POS/ecommerce HSN/SAC backfill with bounded preview, explicit finance reason, independent recent-MFA maker-checker approval, current-source revalidation, tenant RLS and append-only request evidence. Current catalogue codes are not presumed historically valid; the requester must confirm applicability.
- GAP-203 remains PARTIAL for code verification, statutory HSN summary rules, return adjustments/reconciliation, reverse charge and official filing. No count/status promotion.

## P450 implementation update — HSN/SAC quantity summary
- Added sale quantity and catalogue unit code to the HSN/SAC outward GST management summary, keeping unit and tax-rate buckets separate for POS/ecommerce sales.
- GAP-203 remains PARTIAL for certified UQC/statutory summary format, HSN validation, return adjustments/reconciliation, reverse charge and official GSTR filing. No count/status promotion.

## P451 implementation update — Supplier invoice HSN/SAC
- Added optional supplier invoice line HSN/SAC capture, GST purchase register inclusion and a tenant/date-scoped supplier input HSN summary with tax components and unclassified tax differences.
- GAP-203 remains PARTIAL for supplier-code verification, historical backfill, ITC eligibility, statutory adjustments/reverse charge and official filing. No count/status promotion.

## P452 implementation update — Supplier invoice reverse charge
- Added a supplier-document reverse-charge indicator per supplier invoice line, included in GST purchase export and grouped supplier input HSN/SAC summaries.
- GAP-203 remains PARTIAL. This is data capture only; statutory RCM liability/journals, ITC eligibility, return preparation and official filing remain. No count/status promotion.

## P453 implementation update — Reverse-charge applicability review
- Added a tenant-scoped, independent finance review queue for supplier invoice lines marked reverse charge, requiring a different user from the invoice creator, recent MFA and a note; review evidence is immutable and append-only.
- GAP-203 remains PARTIAL. This does not calculate or post statutory RCM tax/ITC; liability accounting, payment, return disclosure and official filing remain. No count/status promotion.

## P454 implementation update — RCM assessment evidence
- Added supplier invoice RCM assessment after independent applicability review, with exact base matching, component sum validation, ITC treatment, calculation reference and immutable evidence. Invoice creator cannot assess; Store Admin exposes the capture workflow.
- GAP-203 remains PARTIAL; no RCM tax journals or returns are posted. Verified statutory rates, liability/ITC accounting, payment/settlement, return disclosure and official filing remain. No count/status promotion.

## P455 implementation update — RCM accrual journal posting
- Added transactional idempotent RCM accrual journals after independent applicability review and immutable assessment, using finance-supplied component liability/offset accounts, account-type checks and invoice FX snapshot. Posting actor differs from invoice creator, applicability reviewer and assessor; append-only posting evidence is retained.
- GAP-203 remains PARTIAL: statutory rate verification, GSTN remittance/filing, legal ITC eligibility, complete return preparation and external acceptance remain. No count/status promotion.

## P456 implementation update — RCM payment settlement tracking
- Added challan-referenced external RCM payment requests with liability allocations, bank asset validation, independent recent-MFA maker-checker approval, outstanding-balance revalidation and transactional balanced liability-clearing journals. Immutable allocations/events and tenant RLS included.
- GAP-203 remains PARTIAL; this records an already-completed external payment and does not initiate bank transfer or verify GSTN challans. Official return disclosure/filing, provider verification and tax-owner acceptance remain. No count/status promotion.

## P457 implementation update — RCM bank reconciliation
- Added automatic/manual bank statement matching for approved RCM payment requests with exact tenant bank account/amount, bounded date and challan-reference matching; source approval and posted journal are revalidated.
- GAP-203 remains PARTIAL; this is bank statement reconciliation only, not GSTN challan verification, payment initiation or return filing. No count/status promotion.

## P458 implementation update — GST return preparation pack
- Added a date-bounded audited JSON review pack combining outward/inward GST summaries, HSN/SAC coverage, input-tax exceptions and RCM evidence, with SHA-256 export digest, tenant audit metadata and recent-MFA download.
- GAP-203 remains PARTIAL; pack is not a statutory GSTR return or GSTN-validated/submitted. Statutory format/adjustments, provider integration and tax-owner acceptance remain. No count/status promotion.

## P459 implementation update — GST component reconciliation
- Added preliminary component reconciliation across outward and supplier input GST, HSN/SAC coverage, input tax component exceptions, RCM assessments and approved RCM payment evidence.
- GAP-203 remains PARTIAL; this does not calculate final tax payable or determine legal ITC/set-off, complete statutory adjustments or GSTN filing. No count/status promotion.

## P460 implementation update — Supplier TDS payment settlement
- Added outstanding TDS liability balances and challan-referenced payment settlement requests with allocations, independent MFA maker-checker approval, outstanding-balance revalidation and balanced liability-clearing journal posting; tenant RLS and immutable audit evidence included.
- GAP-204 remains PARTIAL; this records an external payment already made and does not verify Income Tax Department challan/CIN or file Form 26Q/24Q. Government issuer verification and official eTDS/FVU filing remain. No count/status promotion.

## P461 implementation update — TDS bank reconciliation
- Added automatic/manual bank statement matching for approved supplier TDS challan payment requests with tenant bank account, amount, date, challan reference and posted-journal validation.
- GAP-204 remains PARTIAL; this does not verify Income Tax Department challan/CIN or file eTDS/FVU returns. No count/status promotion.

## P462 implementation update — Supplier TDS compliance pack
- Added a date-bounded audited JSON review pack combining TDS withholding CSV, masked domestic/foreign tax profiles, rules, lower/nil certificates, document review status and challan payment requests, with pack and register SHA-256 digests.
- GAP-204 remains PARTIAL; this is not Form 24Q/26Q or official eTDS/FVU. Government issuer/challan verification, filing and statutory acceptance remain. No count/status promotion.

## P463 implementation update — TDS filing readiness
- Added liability-account, effective-dated rule and certificate validity checks to TDS readiness, plus outstanding TDS liability and approved-but-unmatched challan visibility.
- GAP-204 remains PARTIAL; internal readiness is not government issuer/challan verification or Form 24Q/26Q/eTDS/FVU filing. No count/status promotion.

## P464 implementation update — Supplier invoice ITC review
- Added evidence-backed independent ITC eligible/ineligible/blocked review for supplier invoice lines, with reverse-charge assessment prerequisite for eligible RCM ITC; summaries and GST preparation pack now include ITC treatment.
- GAP-203 remains PARTIAL; internal review does not certify legal ITC eligibility or GSTN filing. Statutory blocked-credit rules, reversals/adjustments and external acceptance remain. No count/status promotion.

## P465 implementation update — ITC reversal workflow
- Added evidence-backed component-level ITC reversal requests with pending/approved balance reservations, component caps and independent maker-checker approval; purchase summaries now report net eligible ITC and pending/approved reversals.
- GAP-203 remains PARTIAL; accounting journal posting and statutory return adjustment/filing remain outstanding. No count/status promotion.

## P466 implementation update — Supplier ITC reversal accounting
- Added recent-MFA posting of approved ITC reversal requests into balanced journals, with invoice FX conversion, original GST component/RCM source-account resolution, independent poster separation and atomic unique posting/event evidence. Store Admin exposes journal status and reference.
- Corrected the P465 reversal amount regex in both service and route validation so numeric component strings are accepted correctly. GAP-203 remains PARTIAL for statutory blocked-credit catalogue, GSTN return adjustments/filing and external validation. No gap-count/status promotion.

## P467 implementation update — GST ITC reversal accounting reconciliation
- GST component reconciliation and the GST return preparation pack now distinguish posted ITC reversal journals from approved-but-unposted, pending and rejected requests. Posted totals are in tenant functional currency, grouped by offset account, with journal evidence. Period assignment is posting-date based for posted journals and invoice-date based for unposted requests.
- GAP-203 remains PARTIAL for statutory ITC set-off order, legal eligibility, complete return adjustments/amendments and GSTN validation/filing. No gap-count/status promotion.

## P468 implementation update — GST return adjustment governance
- Added an idempotent, evidence-backed, functional-currency GST return adjustment register with independent MFA approval/rejection, forced tenant RLS, immutable adjustment scope and append-only events. Adjustment entries feed GST component reconciliation and the preparation pack.
- Explicitly classified output-minus-input summary as a preliminary difference before statutory ITC set-off/return adjustments; legacy field is retained only for compatibility. GAP-203 remains PARTIAL for statutory set-off, complete legal rules, GSTN validation and filing. No count/status promotion.

## P469 implementation update — GSTR-3B ITC utilization preview
- Added evidence-backed opening electronic credit ledger input and a preliminary component-wise utilization preview based on approved non-RCM supplier ITC, invoice FX snapshots, approved reversals and tax-side classified GST return adjustments. IGST-first ordering and both permitted cross-utilization sequences are configurable; no CGST-to-SGST cross-use is allowed; cess remains cess-only.
- RCM liability is cash-only and RCM ITC is excluded until payment evidence is independently verified. Preview is not GSTN validated or filed. GAP-203 remains PARTIAL. No count/status promotion.

## P470 implementation update — RCM payment-to-assessment evidence
- Added assessment-linked RCM payment allocations with tenant-safe foreign keys, exact component liability-account mapping from original RCM journal evidence, invoice-FX conversion, cumulative pending/approved cap checks and aggregate liability cap checks. Legacy aggregate allocations remain supported but are not eligible invoice-specific evidence.
- RCM payment listing exposes linked assessments and whether the external payment is matched to a bank statement. P471 will use only approved, assessment-linked and bank-matched allocations for RCM ITC eligibility. GAP-203 remains PARTIAL; government challan/GSTN verification and filing remain. No count/status promotion.

## P471 implementation update — RCM payment evidence in GST ITC preview
- The preliminary ITC preview now counts RCM ITC only when the RCM assessment is applicable and eligible and its component liability is settled by an approved, journal-posted payment request with an exact assessment allocation and bank statement match. It uses the original RCM journal account mapping; partial payment is capped to the amount bank matched.
- Current-period RCM cash liability is reduced by bank-matched payment evidence. Reconciliation and preparation pack expose linked, unlinked and bank-matched RCM payment evidence. GAP-203 remains PARTIAL for government challan/GSTN verification, statutory return validation and filing. No count/status promotion.

## P472 implementation update — GST return source readiness
- GST preparation pack now emits separate GSTR-1/GSTR-3B readiness status, blockers, warnings and source evidence counts. It checks outward HSN/SAC classification, pending return adjustments, ITC review/reversal/journal state, input-tax component exceptions and RCM review/assessment/journal/payment evidence. RCM payment evidence is period bounded.
- Electronic submission is explicitly not configured; source-readiness checks are not statutory validation or filing. GAP-203 remains PARTIAL for GSTN/GSP adapter, credentials, challan/CIN verification, return submission and portal acceptance. No count/status promotion.

## P473 implementation update — Governed GST GSP connector and submission lifecycle
- Added tenant-isolated encrypted connector configuration, recent-MFA independent maker-checker approval/rejection and disable governance. Added source-readiness-gated GSTR-1/GSTR-3B immutable snapshots with SHA-256, idempotency and a review queue.
- Submission approval is explicitly waiting for transport. Outbound GSP/GSTN calls, provider protocol, GSTN validation/acknowledgement and statutory filing are not implemented. GAP-203 remains PARTIAL; no status/count promotion.

## P474 implementation update — GST provider receipt evidence
- Added an idempotent, tenant-scoped manual provider receipt evidence lifecycle linked to approved-waiting-transport submissions. Provider status and acknowledgement details are stored with response SHA-256 and evidence reference, then independently reviewed as `recorded_unverified` or rejected.
- No provider callback signature or GSTN acknowledgement is verified, and no filing status is advanced. GAP-203 remains PARTIAL; no gap-count/status promotion.

## P475 implementation update — HSN/SAC and UQC reference catalogue
- Added tenant-maintained, effective-dated, source-referenced HSN/SAC/UQC entries with independent MFA review and a date-bounded POS/ecommerce match report. Missing/unmapped codes and UQC mapping/mismatch are surfaced.
- This is not a bundled official government catalogue or statutory certification. GAP-203 remains PARTIAL; official code validation, complete statutory returns and provider/GSTN filing remain outstanding.

## P476 implementation update — GST return HSN/SAC/UQC readiness
- Integrated tenant-approved HSN/SAC/UQC match evidence into the audited GST preparation pack and GSTR-1 readiness blockers for unmapped code, missing UQC and UQC mismatch.
- Tenant catalogue matches are not official code certification; statutory validation, provider/GSTN acceptance and filing remain outstanding. GAP-203 remains PARTIAL.

## P477 implementation update — Supplier invoice UQC reconciliation
- Supplier invoice lines now capture optional UQC; purchase HSN/SAC summary groups by UQC. Supplier invoice code/UQC values are matched by invoice date to approved tenant catalogue references and surfaced in the audited GST pack.
- Supplier-provided values remain unverified; this is not official code/UQC certification or ITC determination. GAP-203 remains PARTIAL.

## P478 implementation update — GST ITC utilization preview governance
- Added durable, idempotent and independently reviewed GSTR-3B ITC utilization preview snapshots with immutable payload digest and audited GST pack inclusion for approved previews.
- Opening ledger remains user-entered and the calculation is preliminary; it is not GSTN-validated statutory set-off or filing. GAP-203 remains PARTIAL.

## P479 implementation update — GSTR-3B opening ledger evidence
- Added independently reviewed tenant opening electronic cash ledger and tax liability evidence with source references and audited GST pack inclusion. Missing opening evidence is surfaced as a warning.
- Values are manually transcribed and not synchronized or verified with GST Portal. GAP-203 remains PARTIAL.

## P480 implementation update — GSTR-3B source-to-return reconciliation
- Audited GST pack now includes component-level preliminary cash requirement versus approved opening cash ledger, shortfall/excess and opening tax-liability evidence references.
- Opening balances remain manually transcribed and unverified; no statutory tax payable or GSTN set-off is claimed. GAP-203 remains PARTIAL.

## P481 implementation update — GST return adjustment integrity
- Enforced correct credit/debit adjustment direction and prior-period chronology in API service and PostgreSQL trigger. GST pack now reconciles output/input adjustment counts/amounts and flags invalid prior-period references.
- This is internal integrity hardening, not statutory tax eligibility or GSTN filing. GAP-203 remains PARTIAL.

## P482 implementation update — GST return period sign-off
- Added blocker-gated GSTR-1/GSTR-3B period review with exact warning acknowledgements, immutable normalized source snapshot, SHA-256, independent reviewer and source revalidation. GST submission preparation now requires the exact approved period review and stores its reference.
- This is internal source-evidence sign-off only; no statutory certification or GSTN filing is claimed. GAP-203 remains PARTIAL.

## P483 implementation update — Partial seller reserve release
- Added cumulative released/pending reserve balances, idempotent partial release requests, portion-level transfer/netting finalization, independent rejection, definitive failure rollback and Superadmin partial-release controls.
- GAP-182 remains PARTIAL: accounting journal mapping, provider sandbox acceptance, finance sign-off and runtime/database/browser validation remain outstanding.

## P485 implementation update — Marketplace seller reserve journal visibility
- Bound hold/release journal references and exception counts to the same tenant as each reserve; exposed the latest 100 exception details to authorized platform readers. Preserved the dedicated marketplace seller cash-clearing account introduced in P484.
- GAP-182 remains PARTIAL for finance sign-off, Razorpay provider sandbox acceptance and runtime accounting validation. No gap-count/status promotion is made.

## P486 implementation update — Historical marketplace seller reserve cash-clearing reconciliation
- Added tenant-bound balanced reclassification journals for confirmed historical reserve releases with an exact legacy 1010 payment-clearing credit, moving classification to dedicated 1020 marketplace seller cash clearing without modifying original posted journals.
- Ambiguous/mismatched confirmed releases are recorded as explicit exceptions; migration is idempotent and rollback refuses to remove posted evidence.
- GAP-182 remains PARTIAL for finance sign-off, Razorpay provider sandbox acceptance and runtime accounting validation. Contract authored, not executed; PostgreSQL/RLS/concurrency/build/migration acceptance remains owner-deferred. No global gap-count/status promotion is made.

## P487 implementation update — Seller reserve journal integrity monitoring
- Added bounded read-only tenant-correlated diagnostics and Superadmin visibility for missing/unbalanced reserve hold, confirmed release and required historical clearing reclassification journals.
- No accounting entries are created or changed by this diagnostic. GAP-182 remains PARTIAL for exception disposition, finance sign-off, provider sandbox and runtime accounting validation. Contract authored, not executed; API/PostgreSQL/RLS/build/browser acceptance owner-deferred. No global gap-count/status promotion is made.


## P488 implementation update — Seller reserve exception disposition
- Added append-only, idempotent resolution requests and one-time independent reviewer decisions. Corrected proposals are validated against a balanced P486 reclassification journal for the same tenant and release; proposals require recent MFA and the submitter cannot approve their own request.
- Superadmin now exposes the exception queue, proposal form and independent approval/rejection controls. GAP-182 remains PARTIAL; no count or status promotion is made.


## P489 implementation update — Seller reserve exception lifecycle hardening
- Exception proposals now lock the source exception row, prevent overlapping pending/approved proposals, allow resubmission after rejection, and reject idempotency-key reuse when the payload differs.
- GAP-182 remains PARTIAL. No global gap count or status promotion is made.


## P490 implementation update — Seller reserve exception disposition monitoring
- Added bounded tenant-filterable status aggregation for unreviewed, pending review, rejected, escalated, accepted-with-rationale and corrected exceptions. Superadmin now shows the counts with the exception queue.
- The summary is observational only; GAP-182 remains PARTIAL and no gap totals/statuses are promoted.


## P491 implementation update — Seller reserve account-level journal integrity
- Added tenant-filterable read-only checks for exact reserve hold debit/credit mapping, confirmed release reserve/cash/recovery account amounts, and required legacy 1010-to-1020 reclassification amounts. Superadmin exposes flagged reserves and issue codes.
- GAP-182 remains PARTIAL. No automated repair, finance sign-off or provider certification is claimed; no gap-count/status promotion is made.


## P492 implementation update — Seller reserve provider transfer evidence integrity
- Added read-only validation of persisted confirmed transfer evidence against release identity, provider payment, recipient account, amount and currency; flags missing/mismatched snapshots and unexpected transfer IDs on netted-only releases.
- This is not live provider verification. GAP-182 remains PARTIAL; no gap count/status promotion is made.


## P493 implementation update — Decision-time reserve correction review
- Revalidates corrected journal evidence during independent approval, with request-row locking and exact tenant/release/source correlation. Prevents approval based solely on stale proposal-time evidence.
- GAP-182 remains PARTIAL. No global gap count/status promotion is made.


## P494 implementation update — Exact seller reserve correction journal approval
- Approval now rechecks that the source release is confirmed and that the referenced reclassification journal has the exact 1010 debit and 1020 credit for the release amount, with no unexpected account balances.
- GAP-182 remains PARTIAL. No finance sign-off or local runtime acceptance is claimed.


## P495 implementation update — Commerce chargeback retry governance
- Added next-attempt scheduling, bounded exponential backoff, dead-letter after ten failed posting attempts, guarded manual retry and Superadmin posting queue visibility. This governs internal ledger posting retries only; it does not automate external provider chargeback actions.
- GAP-139 remains PARTIAL. No gap-count/status promotion is made.


### P496 — aged provider evidence submission reconciliation queue
- Added a bounded selected-dispute queue for provider evidence submissions stuck in submitting/outcome_unknown/provider_processing for at least five minutes and with a provider submission reference. An operator can reconcile up to 25 records per request using the existing provider status lookup and identity checks; each result is isolated and recorded in append-only history.
- The batch endpoint requires recent MFA and the existing reconciliation permission. It does not resend evidence or mutate financial records. GAP-102 remains PARTIAL pending provider-specific certification and runtime acceptance. No global gap-count/status promotion.


### P497 — Superadmin chargeback posting execution control
- Added a Superadmin action to process up to 100 due internal chargeback ledger postings using the existing MFA-protected finance endpoint, with outcome totals and refreshed queue state.
- This does not invoke external provider chargeback APIs. GAP-139 remains PARTIAL; no gap-count/status promotion.


### P498 — tenant-wide aged evidence reconciliation
- Extended aged provider evidence discovery and reconciliation across the active tenant, not only a selected dispute. The queue returns dispute/provider identity; the UI previews records and allows a bounded batch of up to 25. Each item is reconciled against its own dispute identity with isolated results.
- Recent MFA and existing reconciliation permission are required. No blind resend or financial mutation. GAP-102 remains PARTIAL pending provider-specific certification and runtime acceptance. No global gap-count/status promotion.


### P499 — provider evidence submission retry governance
- Added durable retry timing and dead-letter state for provider evidence submissions. Definitive rejections use capped exponential backoff and dead-letter after ten attempts. Pre-dispatch failures are safe to retry immediately; ambiguous/in-progress outcomes remain reconciliation-only and are not blindly resent.
- UI displays next retry time. GAP-102 remains PARTIAL pending provider-specific certification and runtime acceptance. No global gap-count/status promotion.


### P500 — P499 source artifact restoration
- Restored the actual P499 migration/rollback, evidence submission retry service, UI and regression contract source content; previous file bodies were literal blob identifiers. This correction repairs source integrity without claiming runtime acceptance or gap closure.
- GAP-102 remains PARTIAL. No global gap-count/status promotion.


### P501 — P499/P500 source payload integrity correction
- Repointed P499 retry migration/rollback, evidence submission service, RefundDisputes UI and regression contract to verified original source blobs. This supersedes P500's inaccurate source-restoration claim; P500 had also retained literal SHA strings in file bodies.
- GAP-102 remains PARTIAL. Tests/runtime/provider acceptance remain deferred; no global gap-count/status promotion.


### P502 — commerce chargeback ledger posting integrity
- Added bounded tenant-scoped read-only validation of outbox/chargeback-ledger/journal linkage, posted status, source identity, exact expected debit/credit account mapping and amounts, balance and unexpected ledger evidence on unposted items. Superadmin displays flagged records.
- GAP-139 remains PARTIAL; no external provider chargeback automation, finance certification or global gap-count/status promotion is claimed.


### P503 — Superadmin chargeback integrity diagnostics surface
- Added the missing Superadmin UI control and flagged-record summary for the tenant-scoped chargeback ledger integrity API. Diagnostics are read-only and do not repair journals.
- GAP-139 remains PARTIAL; no external provider automation, finance acceptance or global gap-count/status promotion is claimed.


### P504 — P503 Superadmin source payload correction
- Restored the actual Superadmin chargeback integrity UI and UI contract source blobs after detecting P503's initial file bodies contained literal blob identifiers. Backend P502 integrity diagnostics remain present. No runtime acceptance or gap closure is claimed.


### P505 — identity-bound provider evidence retry
- Added per-submission manual retry with exact evidence fingerprint/ID correlation, due-time enforcement, ten-attempt limit and recent-MFA/provider-submit permission controls. UI only offers retry for failed, due, non-dead-lettered records.
- Ambiguous/in-progress submissions remain reconciliation-only. GAP-102 remains PARTIAL; no global gap-count/status promotion.


### P506 — exchange settlement status convergence
- Exchange settlement read model now requires posted replacement bills for even/refund settlement and at least one confirmed tender for customer-due settlement. A confirmed refund with an unposted replacement bill is reconciliation-required, not settled. Failed/ambiguous cases remain distinct.
- GAP-211 remains PARTIAL for broader return/exchange financial workflows. No global gap-count/status promotion.


### P507 — disposed ecommerce return loss accounting
- Confirmed refunds now process both restocked and disposed return lines using original weighted issue cost and cumulative return quantity allocation. Restocked goods debit inventory 1200; non-saleable disposed goods debit inventory shrinkage 5400; both credit original COGS 5000. Disposal never increases saleable stock. GAP-211 remains PARTIAL for exchange price-difference settlement and full return/POD convergence.


### P508 — P507 disposal accounting source payload correction
- Restored the verified P507 finance service and regression contract source blobs into the Git tree. This corrects the P507 file bodies that contained literal SHA text and makes the intended disposal-loss source implementation present.
- GAP-211 remains PARTIAL; tests/runtime/finance acceptance remain deferred. No global gap-count/status promotion.


### P509 — return COGS chronology and cumulative allocation safety
- Added an earlier-unconfirmed-return guard and corrected cumulative prior quantity/cost calculation across restocked and disposed return lines. This prevents later refunds from posting cost ahead of an earlier processed return and prevents rounded-zero lines from disappearing from quantity allocation.
- GAP-211 remains PARTIAL; no global gap-count/status promotion.


### P510 — exchange settlement amount reconciliation
- Exchange receipt now exposes expected due/refund, confirmed and pending tender/refund totals, and signed variance. Settlement status requires exact confirmed amount; underpayment/partial refund remains pending and over-settlement/ambiguous provider evidence requires reconciliation.
- GAP-211 remains PARTIAL; no global gap-count/status promotion.


### P511 — exchange receipt journal integrity evidence
- Added read-only exchange receipt diagnostics for each linked journal's debit/credit totals, line count and balance, plus expected-source completeness for return, posted replacement bill and confirmed refund journals. Missing/unbalanced evidence is surfaced as attention_required.
- GAP-211 remains PARTIAL; no global gap-count/status promotion.


### P512 — inspection-gated ecommerce return refunds
- Paid return approval no longer creates/dispatches refund immediately. It stores a reserved refund amount; store staff must complete restock/disposal inspection for all recorded return lines and provide a completion attestation before a refund is created and dispatched. Completion evidence is immutable and tenant-RLS protected; endpoint requires recent MFA.
- This does not yet enforce a customer-declared per-line return quantity/value or complete POD state correlation. GAP-211 remains PARTIAL; no global gap-count/status promotion.


### P513 — exact per-line ecommerce return scope
- Return requests persist immutable tenant-scoped requested order-line quantities. Store inspection can only process those lines and cannot exceed approved quantity; completion requires exact inspected quantity for every requested line and terminal restocked/disposed status.
- Existing storefront without a partial-return selector defaults to the full order; API accepts explicit partial scope. GAP-211 remains PARTIAL; no global gap-count/status promotion.


### P514 — customer partial-return selector and legacy scope backfill
- Authenticated customers can specify exact return lines/quantities through storefront selection. Remaining quantities subtract active and closed return reservations; only rejected requests release quantity. Legacy P512 requests without P513 scope are backfilled from completed inspection or conservatively as full-order when not completed.
- Guest partial selection, value-based refund allocation and POD lifecycle correlation remain open. GAP-211 remains PARTIAL; no global gap-count/status promotion.


### P515 — value-based partial return refund calculation
- Paid return refund amount now derives from the requested line scope and original order-line total, using BigInt cumulative rounding to preserve exact totals across partial returns. Open requests on the same line are serialized by preventing overlapping active requests. Reviewer overrides may only reduce the calculated value.
- GAP-211 remains PARTIAL for POD correlation and complete lifecycle integration; no global gap-count/status promotion.


### P516 — delivery POD linkage for ecommerce returns
- Delivery-based return requests require verified recipient POD and persist an immutable RLS-protected link to exact proof/delivery/driver/timestamp. Inspection completion rechecks delivered status and proof identity; legacy return requests are backfilled when proof exists.
- GAP-211 remains PARTIAL; no global gap-count/status promotion.


## P517 implementation update — Return POD correlation integrity
- Composite FKs now bind each return POD link to the same order and tenant across request and delivery, and to the exact proof ID/delivery/driver/timestamp tuple. Completion revalidates the correlation. GAP-211 remains PARTIAL; no global gap-count/status promotion is made.


### P518 — guest partial-return selection
- Guest sessions can retrieve remaining returnable lines scoped to their session identity and store, then submit exact partial line quantities. Guest storefront uses the guest token for selection; legacy payloads remain compatible with full-order default.
- GAP-211 remains PARTIAL; no global gap-count/status promotion.


## P519 implementation update — Commerce chargeback evidence readiness
- Added required evidence set (receipt/customer communication; delivery proof for delivery orders; product records for product-related reasons), deadline enforcement and readiness UI. This is a local readiness gate, not external provider submission.
- GAP-139 remains PARTIAL. No gap-count/status promotion is made.


## P520 implementation update — Commerce chargeback provider evidence
- Added provider adapter dispatch for complete, in-deadline evidence with P212 outbound-operation governance, durable idempotency, append-only outcomes and unknown-outcome preservation. Provider acceptance advances the dispute state.
- GAP-139 remains PARTIAL. No provider certification or gap-count/status promotion is claimed.


## P521 implementation update — Commerce chargeback evidence reconciliation
- Added read-only provider status reconciliation for pending/unknown submissions with exact provider dispute/submission identity, P212 provider-read governance, append-only outcome history and Superadmin controls. No-reference unknown submissions remain manual review; no blind resend.
- GAP-139 remains PARTIAL. No provider certification or gap-count/status promotion is claimed.


### P522 — ecommerce exchange quote and price-difference model
- Added immutable tenant-RLS exchange quote snapshots with exact return/replacement lines and price/tax evidence, plus signed customer due/refund/even difference. Quotes use 15-minute expiry, idempotency and shared return/exchange reservation locks.
- Payment collection/refund, replacement inventory reservation and order fulfilment remain open. GAP-211 remains PARTIAL; no global gap-count/status promotion.


## P523 implementation update — Ecommerce exchange quote customer journey
- Added authenticated and guest exchange quote list/accept/cancel, expiry persistence and storefront return/replacement selection and price-difference review. Fixed cumulative quantity arithmetic in P522 quote calculation.
- GAP-211 remains PARTIAL for payment/refund settlement, inspection, stock reservation and replacement fulfilment. No gap-count/status promotion is made.


## P524 implementation update — Ecommerce exchange inspection gate
- Added tenant-RLS protected inspection records, exact quantity completion attestation, accepted exchange queue and Superadmin controls. Quote cancellation is blocked after inspection begins.
- GAP-211 remains PARTIAL for inventory movements, customer-due/refund settlement and replacement fulfilment. No gap-count/status promotion is made.


### P525 — ecommerce exchange quote acceptance and settlement intents
- Accepted quotes now produce one immutable tenant-scoped settlement intent classified as even, customer payment due or customer refund due. Expired quotes are marked with append-only evidence; legacy accepted quotes are backfilled; cancellation is blocked once settlement starts or settles.
- Provider collection/refund, reconciliation, replacement inventory and fulfilment remain open. GAP-211 remains PARTIAL; no global gap-count/status promotion.


## P526 implementation update — Ecommerce exchange replacement inventory
- Added tenant-scoped, MFA-protected replacement stock reservation after inspection completion and settled exchange price difference. Exact replacement lines are reserved in explicit warehouse/location assignments, with durable links and compensating releases on partial failure.
- GAP-211 remains PARTIAL. Provider payment/refund execution, replacement fulfilment and COGS/ledger convergence remain open; no runtime validation or gap-count promotion is claimed.


## P527 implementation update — Exchange reservation interruption recovery
- Added MFA-protected recovery of stale exchange replacement reservation batches. Recovery validates the exchange gates, reuses exact inventory reservation identities, repairs missing mapping evidence and compensates partial holds; failed compensation is explicitly recorded.
- GAP-211 remains PARTIAL. No local runtime acceptance or global gap-count/status promotion is claimed.


## P528 implementation update — Exchange reservation compensation recovery
- Added MFA-protected recovery of compensation-required exchange stock batches. All quote-linked active inventory holds are rediscovered and released idempotently; unresolved holds keep the request flagged until successful compensation.
- GAP-211 remains PARTIAL. No local runtime acceptance or global gap-count/status promotion is claimed.


## P529 implementation update — Exchange inspection destination provenance
- Added explicit tenant-correlated warehouse/location/batch evidence for exchange restock inspections; new restock entries require a destination and disposal entries cannot carry one. Legacy rows remain readable and idempotency binds destination details.
- Actual inventory movement and disposal COGS posting remain open. GAP-211 remains PARTIAL; no runtime validation or gap-count promotion is claimed.


## P530 implementation update — Exchange inspection source correction
- Corrected two literal escaped newline sequences in P529 service source so the restock/disposal location checks are syntactically valid. No runtime/build validation claimed; GAP-211 remains PARTIAL.


## P531 implementation update — Exchange restock inventory posting
- Exchange inspection completion now emits durable per-line inventory effect records. Restock receipts are posted using inventory service with stable idempotency and destination evidence; failures remain retryable and legacy missing-destination rows require manual review. Disposal remains a separate finance effect.
- GAP-211 remains PARTIAL. No runtime validation or global gap-count/status promotion is claimed.


## P532 implementation update — Exchange return COGS and disposal journals
- Added finance-controlled accounting for exchange restock/disposal effects: inventory asset 1200 for restock, shrinkage 5400 for disposal, and COGS credit 5000 at original ecommerce issue cost. Cumulative allocation and same-order/variant chronology controls are included.
- GAP-211 remains PARTIAL. Provider payment/refund execution and replacement fulfilment remain outstanding; no runtime/finance acceptance or global gap-count promotion is claimed.


## P533 implementation update — Exchange customer-due payment collection
- Added authenticated Razorpay payment-link collection for customer-due exchange settlements. Signed callbacks/webhooks are correlated to exact quote/settlement/payment-link identity and amount/currency, with append-only event idempotency. Unknown attempts are held for reconciliation.
- Guest collection, customer refund execution and replacement fulfilment remain open. GAP-211 remains PARTIAL; no provider sandbox or runtime acceptance is claimed.


## P534 implementation update — Exchange payment-link recovery
- Added P212-governed exact-reference reconciliation for ambiguous exchange payment-link creation, with quote/tenant/amount/currency validation. Captured payments settle, pending links remain ready and expired links return to payment_due without blind duplicate creation.
- GAP-211 remains PARTIAL; exchange refund collection and replacement fulfilment remain outstanding. No provider sandbox/runtime acceptance or global gap-count promotion is claimed.


## P535 implementation update — Exchange customer refund execution
- Added durable Razorpay refund intent and MFA-protected store dispatch for customer-refund exchange settlements. Cumulative refunds cannot exceed the original payment; provider calls use P212 governance and unknown outcomes reconcile before retry. Signed webhooks settle or move the exchange to manual review.
- GAP-211 remains PARTIAL. Guest exchange refund and replacement fulfilment remain outstanding; no provider sandbox/runtime acceptance or global gap-count promotion is claimed.


## P536 implementation update — Exchange replacement fulfilment
- Added store-controlled replacement fulfilment creation and inventory issue after inspection, settlement and complete stock reservation. Exact delivery/line snapshots and stable per-line idempotency support safe retry after interruption.
- Carrier booking, tracking and POD remain open. GAP-211 remains PARTIAL; no runtime acceptance or global gap-count promotion is claimed.


## P537 implementation update — Exchange replacement carrier tracking
- Added store-controlled carrier/tracking assignment and connected carrier webhook events to exchange replacement fulfilments. Events are idempotent and immutable; carrier-delivered status cannot bypass recipient proof.
- Carrier booking and proof-of-delivery remain outstanding. GAP-211 remains PARTIAL; no runtime validation or global gap-count promotion is claimed.


## P538 implementation update — Exchange replacement delivery proof
- Added customer-authenticated OTP and signature proof to complete exchange replacement delivery. Challenge issuance is rate-limited and short-lived; invalid attempts lock the challenge; proof is immutable and tenant-RLS protected.
- Photo evidence and guest proof remain open. GAP-211 remains PARTIAL; no SMS/runtime acceptance or global gap-count promotion is claimed.


## P539 implementation update — Exchange delivery photo evidence
- Added optional JPEG/PNG photo proof with signature validation, byte-size cap, SHA-256 storage and private customer-only retrieval with integrity check. Proof remains append-only and tenant-scoped.
- Guest proof remains open. GAP-211 remains PARTIAL; no runtime acceptance or global gap-count promotion is claimed.


## P540 implementation update — Exchange replacement sale accounting
- Added finance-controlled replacement-sale journal posting using quote snapshots: apply returned credit to 2300, record customer due/refund in 1020, credit replacement revenue 4000 and output GST 2110–2140. Journal direction and totals are validated and source identity is idempotent.
- Automatic orchestration remains open. GAP-211 remains PARTIAL; no finance/runtime acceptance or global gap-count promotion is claimed.


## P541 implementation update — Exchange accounting orchestration
- Added tenant/quote-unique orchestration state, persisted COGS checkpoint, replacement-sale journal sequencing, safe resume, 15-minute processing lease, finance/MFA execution route and status listing. Fulfilled exchanges can now post return COGS/disposal effects.
- GAP-211 remains PARTIAL. Guest exchange paths and full lifecycle reconciliation/finance acceptance remain open; no global gap-count/status promotion is made.


## P542 implementation update — Finance source integrity
- Restored complete finance service source and P541 orchestration implementation; added source-integrity contract guard. No business gap status is promoted by this repair.
- GAP-211 remains PARTIAL; local build/database/finance acceptance remains outstanding.


## P543 implementation update — Exchange lifecycle reconciliation
- Added read-only, tenant-scoped issue detection across settlement amount/status, provider payment/refund evidence, return COGS effect/journal balance, replacement-sale journal balance, delivery proof and orchestration failures.
- GAP-211 remains PARTIAL; no automatic correction or global gap-count/status promotion is claimed.


## P544 implementation update — Exchange accounting backlog processor
- Added operator-triggered, bounded tenant-scoped batch processing for settled exchanges with pending accounting effects or missing replacement-sale journal, using recoverable per-quote orchestration and isolated failures.
- This is not a scheduled worker. GAP-211 remains PARTIAL; no gap-count/status promotion is made.


## P545 implementation update — Exchange accounting background processing
- Added a dedicated polling worker for settled exchange accounting bundles, configured service-user membership checks, bounded batch/poll settings, graceful shutdown, package script and runbook.
- GAP-211 remains PARTIAL; no production deployment, finance acceptance or gap-count/status promotion is claimed.


## P546 implementation update — Exchange accounting retry governance
- Added durable next-attempt scheduling, capped exponential backoff, dead-letter after eight failures, due-only worker selection and MFA/finance-protected manual retry.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made.


## P547 implementation update — Guest exchange settlement and delivery proof
- Added guest-token scoped exchange payment session/reconciliation and replacement delivery OTP/signature/photo proof. The server resolves user identity from the verified guest checkout session and applies rate limits.
- GAP-211 remains PARTIAL; provider/SMS/storage/browser/finance acceptance remains outstanding.


## P548 implementation update — Guest exchange settlement visibility
- Added guest-token scoped settlement status for latest payment attempt and refund, plus explicit service imports for guest exchange quote routes. No provider secrets are exposed.
- GAP-211 remains PARTIAL; no global gap-count/status promotion is made.


## P549 implementation update — Exchange refund background reconciliation
- Added optional worker for eligible exchange customer refunds, using existing provider-governed lookup/dispatch and webhook confirmation. Explicit refund enablement, service identity, conservative polling/cooldown and batch bounds are required.
- GAP-211 remains PARTIAL; no provider sandbox or production acceptance is claimed.


## P550 implementation update — Exchange customer-due payment reconciliation
- Added a tenant-scoped worker to reconcile exchange payment-link outcomes for stale uncertain attempts using the existing exact-reference provider service. Final settlement still depends on existing signed provider callback/webhook confirmation.
- GAP-211 remains PARTIAL; no provider sandbox or production acceptance is claimed.


## P551 implementation update — Exchange replacement carrier booking
- Added direct carrier shipment booking for exchange replacement fulfilments, with a unique source relationship, idempotent provider request, lookup-before-retry, tracking/label persistence and store/MFA authorization.
- GAP-211 remains PARTIAL; provider sandbox, webhook and runtime acceptance remain outstanding.


## P552 implementation update — Exchange carrier tracking reconciliation
- Added durable exchange carrier tracking poller with due schedule, immutable carrier event processing, bounded polling, capped exponential backoff and manual-review disablement after twelve consecutive failures.
- GAP-211 remains PARTIAL; no carrier sandbox or production acceptance is claimed.


## P553 implementation update — Exchange carrier booking recovery
- Added tenant-scoped recovery worker for ambiguous exchange carrier bookings, with stable idempotency, provider lookup-before-retry, capped backoff and manual-review stop condition.
- GAP-211 remains PARTIAL; no carrier sandbox/production acceptance is claimed.


### P554 exchange carrier tracking poller concurrency governance
- Exchange carrier tracking worker now claims due rows atomically using FOR UPDATE SKIP LOCKED, persists a two-minute owner/expiry lease, and fences success/failure updates by lease owner. Expired leases are reclaimable after worker interruption; poll attempts are counted at claim time.
- GAP-211 remains PARTIAL. PostgreSQL multi-worker concurrency and carrier sandbox acceptance remain owner-deferred. No global gap counts or status promotions are made.


## P555 implementation update — Store Admin exchange operations
- Added Store Admin UI for exchange return inspection, restock/disposal, replacement fulfilment creation/issue and carrier booking/tracking; expanded fulfilment metadata response. No gap status promotion.
- GAP-211 remains PARTIAL pending runtime/browser/inventory/carrier/finance acceptance.


### P556 exchange carrier tracking worker source integrity repair
- Restored the full leased exchange carrier tracking worker source and added contract checks to reject hash-only content. P554 lease semantics remain: atomic claims, two-minute lease, expired-lease recovery and owner-fenced completion/failure updates.
- GAP-211 remains PARTIAL. Local tests/build, PostgreSQL multi-worker concurrency and carrier sandbox acceptance remain owner-deferred; no global gap counts or status promotions are made.


## P558 implementation update — Customer exchange fulfilment visibility
- Added guest and authenticated customer fulfilment status endpoints with carrier/tracking, dispatch/delivery state, replacement inventory issue counts and POD verification metadata. No OTP/photo secrets exposed.
- GAP-211 remains PARTIAL; no global gap count/status promotion.


### P559 operator recovery for manual-review exchange carrier bookings
- Added explicit Store Admin reconciliation for uncertain/manual-review exchange carrier shipments. Exact tenant/store/quote linkage is checked before provider lookup; provider identity checks are reused and the action does not blindly create another shipment.
- GAP-211 remains PARTIAL. Local build/runtime, PostgreSQL/RLS/concurrency and carrier sandbox acceptance remain owner-deferred; no global gap counts or status promotions are made.


### P560 exchange carrier booking recovery worker concurrency governance
- Exchange carrier booking recovery worker now claims due rows atomically using FOR UPDATE SKIP LOCKED, persists a two-minute owner/expiry lease, and fences success/failure updates by lease owner. Expired leases are reclaimable after worker interruption.
- GAP-211 remains PARTIAL. PostgreSQL multi-worker concurrency and carrier sandbox acceptance remain owner-deferred. No global gap counts or status promotions are made.


### P561 exchange finance reconciliation and orchestration workbench
- Store Admin Accounting now surfaces exchange lifecycle discrepancy codes and orchestration attempt/next-retry/dead-letter metadata. Bounded process-due and dead-letter retry actions use existing finance journal-manage and recent-MFA routes. Dead-lettered orchestration is now a distinct reconciliation issue.
- GAP-211 remains PARTIAL pending local finance/browser acceptance and end-to-end lifecycle closure. No global gap counts or status promotions are made.


### P562 exchange fulfilment operational integrity diagnostics
- Extended read-only exchange lifecycle reconciliation with replacement inventory issue completeness, carrier shipment status/provider reference/tracking, missing tracking flags, fulfilled-versus-delivered consistency and verified POD checks. Store Admin Accounting displays the added evidence.
- GAP-211 remains PARTIAL. SQL plan, PostgreSQL/RLS, API/build, finance and browser acceptance remain owner-deferred; no global gap counts or status promotions are made.


### P563 customer mobile exchange fulfilment status
- Restored tenant/order/quote/customer-correlated status service and authenticated route alongside existing guest status. Customer Mobile displays replacement fulfilment, carrier/tracking, replacement inventory issue counts and POD verification for regular and marketplace child orders.
- GAP-211 remains PARTIAL. Local build/API/RLS/mobile acceptance and full finance/provider lifecycle certification remain owner-deferred; no global gap counts or status promotions are made.


### P564 customer exchange settlement status visibility
- Added authenticated settlement-status endpoint alongside guest route. Customer Mobile displays exchange settlement amount/type/status, latest payment attempt and refund state for regular and marketplace child orders, alongside fulfilment/POD status.
- GAP-211 remains PARTIAL pending local validation, live payment/refund provider and finance acceptance; no global gap counts or status promotions are made.


### P565 customer mobile exchange payment actions
- Customer Mobile can initiate due exchange payment through authenticated/guest payment-session routes and reconcile pending/unknown outcomes through existing provider-read endpoints. Checkout URLs are HTTPS validated before opening.
- GAP-211 remains PARTIAL pending provider sandbox, deep-link/return, finance and mobile acceptance; no global gap counts or status promotions are made.


### P566 customer mobile exchange quote decisions
- Customer Mobile now displays quote expiry and supports accept/decline for quoted exchange offers through existing authenticated/guest endpoints, refreshing quote state for regular and marketplace child orders.
- GAP-211 remains PARTIAL pending local, provider, finance and mobile device acceptance; no global gap counts or status promotions are made.


### P567 customer mobile exchange quote request
- Customer Mobile now allows exchange quote requests on completed, paid orders with return-line/quantity selection, available replacement variant/quantity selection, reason and idempotent authenticated/guest submission. Existing server-side eligibility and reservation rules remain authoritative.
- GAP-211 remains PARTIAL pending local, inventory/provider/finance and mobile acceptance; no global gap counts or status promotions are made.


### P568 multi-line customer mobile exchange requests
- Customer Mobile now supports multiple return lines and replacement variants with per-line quantity editing in one idempotent quote request. Existing server-side bounds, duplicate prevention and reservation controls remain authoritative.
- GAP-211 remains PARTIAL pending local, inventory/provider/finance and mobile acceptance; no global gap counts or status promotions are made.


### P569 customer exchange return quantity eligibility
- Customer Mobile now bases exchange return selection on server-computed remaining quantities after prior returns and active/accepted exchanges, hides exhausted lines and blocks over-remaining quantities before submission.
- GAP-211 remains PARTIAL pending concurrent reservation, provider, finance and mobile acceptance; no global gap counts or status promotions are made.


## P570 implementation update — Durable customer exchange quote idempotency
- Customer Mobile persists the exchange quote key before network submission, scopes it to tenant/store/order/authenticated-or-guest context and complete return/replacement lines, reuses it for an unchanged draft after ambiguous failures, and clears it only after successful response.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; Expo/device/API acceptance remains outstanding.


## P571 implementation update — Customer exchange draft recovery
- Persisted complete exchange draft and idempotency key; restore is guarded by tenant/store/order and guest/authenticated context. This makes ambiguous exchange submissions recoverable after app termination without generating a second quote.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; device and API acceptance remain outstanding.


## P572 implementation update — Duplicate-aware exchange draft recovery
- Reconciles saved exchange drafts with server-loaded quote history before restoring. Matching quote reason and complete return/replacement line identities and quantities clear stale local request state and prevent duplicate customer submissions.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; local mobile/API acceptance remains outstanding.


## P573 implementation update — Server-authoritative exchange draft quantity recovery
- Reconciles persisted exchange drafts with current server returnable quantities before presenting them. Removes exhausted lines, clamps quantities, clears drafts with no eligible return lines and preserves drafts if the source read fails.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; mobile/API/concurrency acceptance remains outstanding.


## P574 implementation update — Customer exchange quote financial transparency
- Added customer-facing line and financial breakdown to exchange quote cards: returned/replacement quantities and items, both values, difference and settlement type. Does not change server pricing or settlement calculations.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; local device/API acceptance remains outstanding.


## P575 implementation update — Customer-readable exchange returned-item identity
- Added product name/SKU/line number to returned-line quote history through tenant-correlated joins and displayed readable item names in Customer Mobile. Internal line IDs remain fallback identifiers only.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; DB/API/mobile acceptance remains outstanding.


## P576 implementation update — Per-order exchange draft isolation
- Customer Mobile exchange drafts now use separate SecureStore keys scoped to tenant, store, order and customer mode; legacy single-key drafts migrate only when the saved context matches. This prevents cross-order draft replacement.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; mobile/device acceptance remains outstanding.


## P577 implementation update — Complete per-order exchange draft storage integration
- Submit, restore and cleanup now consistently use tenant/store/order/customer-mode scoped storage. Matching legacy drafts migrate while retaining the original idempotency key; full draft is persisted before network request.
- P577 corrects incomplete UI source wiring in P576. GAP-211 remains PARTIAL; no gap-count/status promotion is made.


## P578 implementation update — Customer-selected return scope
- Added multi-line customer return selection and quantity inputs bounded by server-computed remaining quantities; authenticated and guest routes receive only the selected return scope. Completed orders no longer default to returning every order line from the customer app.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; local device/API/concurrency acceptance remains outstanding.


## P579 implementation update — Durable customer return/cancellation request idempotency
- Added tenant/store/order/customer-mode scoped idempotency for return/cancellation requests, persisting full request contents before submission and reusing keys for unchanged retries after ambiguous failures.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; mobile/API/concurrency acceptance remains outstanding.


## P580 implementation update — Customer return/cancellation history
- Added order-level return/cancellation history in Customer Mobile for authenticated and guest customers, including status, selected return scope, store resolution and linked refund status/amount. Enriched returned line metadata with product name/SKU/line number.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; database/API/mobile acceptance remains outstanding.


## P581 implementation update — Per-order request draft privacy cleanup
- Added SecureStore indexes and logout cleanup for per-order exchange and return/cancellation drafts, ensuring outstanding request details and idempotency keys are removed from the device when the customer signs out.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; device acceptance remains outstanding.


## P582 implementation update — Immediate customer return status refresh
- Customer Mobile refreshes the selected order after successful return submission so the customer immediately sees the new request status/history and remaining quantities without manually reopening the order.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; device/API acceptance remains outstanding.


## P583 implementation update — Accurate customer return history loading states
- Return history is represented as unavailable until fetched successfully; the empty state is shown only for a successful empty response. This prevents API errors from being presented as proof that no return/cancellation request exists.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; mobile/API acceptance remains outstanding.


## P584 implementation update — Customer-visible provider refund evidence
- Added provider refund reference, confirmation timestamp and immutable provider refund event history to customer return request records and mobile presentation. This improves transparency but does not itself certify provider settlement.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; DB/API/provider/mobile acceptance remains outstanding.


## P585 implementation update — Exchange provider settlement remediation
- Added finance permission + recent-MFA protected payment reconciliation and customer refund dispatch/reconciliation actions to the exchange finance workbench. Existing provider service maintains audit, idempotency and amount/identity checks; UI confirms potentially new refund dispatch.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; provider/finance/runtime acceptance remains outstanding.


## P586 implementation update — Exchange settlement refund evidence integrity
- Added exact refund amount and provider evidence validation, including original payment identity and immutable confirmation event, with Store Admin visibility into refund status and dispatch diagnostics.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; database/provider/finance acceptance remains outstanding.


## P587 implementation update — Exchange customer payment evidence integrity
- Added read-only checks for confirmed customer-due payment attempts: exact settlement amount/currency, provider reference and payment-link identity, payload hash, matching immutable payment-confirmed event and settlement-reference consistency. Flags incomplete provider evidence and amount mismatch; Store Admin exposes the evidence.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made; source contract is authored but not executed.


## P588 implementation update — Exchange payment confirmation uniqueness
- Added advisory-lock serialization for confirmed provider payment references, explicit rejection of reference reuse and multiple confirmed attempts per settlement. Partial unique indexes enforce the invariants; migration preflight surfaces existing duplicates without modifying history.
- GAP-211 remains PARTIAL. No gap count/status promotion is made; local DB/concurrency/provider acceptance remains outstanding.


## P589 implementation update — Exchange payment attempt freshness
- Added read-only stale/expired payment attempt detection for requesting/unknown attempts older than 15 minutes and ready links beyond expiry, with latest attempt state, expiry, update timestamp and provider error surfaced in Store Admin.
- GAP-211 remains PARTIAL. No automatic provider reissue or gap-count/status promotion is claimed.


## P590 implementation update — Exchange duplicate payment evidence diagnostics
- Added read-only duplicate confirmed provider reference and multiple confirmed attempts detection in exchange lifecycle reconciliation, with Store Admin counts. Intended to surface historical records that would block P588 uniqueness migration.
- GAP-211 remains PARTIAL. No historical repair, gap count recalculation or status promotion is claimed.


## P591 implementation update — Exchange refund provider-reference uniqueness
- Prevents a provider refund reference from being bound to multiple exchange refund records within a tenant, using transaction advisory locking and a partial unique index. Historical duplicates stop migration for manual review.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made.


## P592 implementation update — Exchange refund evidence convergence
- Confirmed exchange refunds now require exact settlement amount/currency and a matching immutable `refund_confirmed` event with the same provider refund reference and payload hash; original confirmed payment identity remains checked.
- GAP-211 remains PARTIAL. No gap count/status promotion is made.


## P593 implementation update — Exchange refund attempt freshness
- Added read-only stale refund monitoring for pending-dispatch, submitted and outcome-unknown attempts older than 15 minutes; exposes stale count and update/confirmation timestamps in Store Admin.
- GAP-211 remains PARTIAL. No automatic refund redispatch or global gap-count/status promotion is claimed.


## P594 implementation update — Exchange refund dispatch concurrency
- Added a two-minute tenant-scoped lease per exchange settlement before external refund provider operations, owner-token cleanup, expired-lease reclamation and worker filtering for active leases. Forced RLS and settlement FK protect lease scope.
- GAP-211 remains PARTIAL. No multi-worker runtime acceptance or global gap-count/status promotion is claimed.


## P595 implementation update — Exchange refund retry governance
- Added next/last attempt timestamps, capped exponential backoff, worker due-time filtering and a ten-dispatch ceiling that moves unresolved/rejected refunds to manual review rather than retrying indefinitely. Store Admin shows retry timing.
- GAP-211 remains PARTIAL. Finance-reviewed recovery and provider/runtime acceptance remain outstanding; no gap-count/status promotion is made.


## P596 implementation update — Exchange refund finance recovery
- Added finance/MFA-gated manual-review reopen with required reason and append-only tenant-scoped review event recording prior attempt count. Reopened refunds enter outcome_unknown, requiring provider reconciliation before any possible redispatch. Added finance service wrappers used by existing routes and fixed malformed SQL string quoting.
- GAP-211 remains PARTIAL. No finance/runtime/provider acceptance or global gap-count/status promotion is claimed.


## P597 implementation update — Exchange refund review audit visibility
- Added read-only tenant-correlated review-event summary to exchange reconciliation and Store Admin, preserving audit visibility for manual-review reopen actions and prior retry counts.
- GAP-211 remains PARTIAL. No gap-count/status promotion is made.


## P598 implementation update — Refund-dispute evidence reconciliation concurrency
- Added durable tenant-scoped lease token and expiry for provider evidence reconciliation. Concurrent calls fail closed while a lease is active; lease ownership gates outcome application; stale reconciliation queue excludes active leases.
- GAP-102 remains PARTIAL. No functional gap status/count is promoted based solely on source implementation; provider sandbox and runtime validation remain outstanding.


## P599 implementation update — Exchange refund review history
- Added a bounded ten-event audit history to exchange finance reconciliation and Store Admin, preserving actor, action, timestamp, review note and pre-reopen attempt count.
- GAP-211 remains PARTIAL. No global gap-count/status promotion is made.


## P600 implementation update — Customer exchange settlement transparency
- Extended shared authenticated/guest settlement status with payment/refund provider references, confirmation timestamps, immutable event timelines and refund dispatch diagnostics; Customer Mobile renders the evidence.
- GAP-211 remains PARTIAL. No device/provider/runtime acceptance or global gap-count/status promotion is claimed.


## P601 implementation update — Exchange refund maker-checker review
- Added tenant-isolated immutable reopen requests and decisions, self-approval prevention, recent-MFA reviewer endpoint and Store Admin review queue. Approval revalidates manual-review state and unchanged prior dispatch attempts before reopening provider reconciliation.
- GAP-211 remains PARTIAL. No gap count/status promotion is made; runtime, finance and Razorpay sandbox acceptance remain outstanding.


## P602 implementation update — Exchange refund maker-checker history
- Added a tenant-scoped latest-ten history query and Store Admin timeline for immutable reopen requests and decisions, including rejected/pending states, actor identities, evidence notes and prior attempt counts.
- GAP-211 remains PARTIAL. No gap count/status promotion is made; local runtime, finance and Razorpay sandbox acceptance remain outstanding.


## P603 implementation update — Customer exchange settlement evidence projection
- Added shared authenticated/guest settlement status fields for provider references, confirmation times, refund dispatch errors/attempts and immutable payment/refund event histories.
- GAP-211 remains PARTIAL. No runtime/device/provider acceptance or global gap-count/status promotion is claimed.


## P604 implementation update — Provider dispute snapshot freshness
- Out-of-order provider dispute snapshots are now retained as immutable events but ignored for state mutation and financial side effects. Prevents stale provider updates from triggering incorrect chargeback reserve/release/write-off or marketplace seller recovery.
- GAP-139 remains PARTIAL; no gap count/status promotion is made. Provider webhook integration and runtime acceptance remain outstanding.


## P605 implementation update — Customer exchange event history bounds
- Customer settlement-status API now limits payment/refund event payloads to the latest 20 while returning total event counts; Customer Mobile identifies truncated history.
- GAP-211 remains PARTIAL. No runtime/device/provider acceptance or global gap-count/status promotion is claimed.


## P607 implementation update — Provider evidence reference recovery
- Added a tenant-isolated immutable maker-checker process to recover missing provider submission IDs from external provider evidence. Approval is independent, MFA-gated and source/lease revalidated; the recovered reference is attached without claiming submission acceptance.
- GAP-102 remains PARTIAL. No gap count/status promotion is made; provider lookup, sandbox and runtime acceptance remain outstanding.


## P608 implementation update — Chargeback posting worker concurrency
- Added expiring leases and processing state to chargeback posting outbox worker claims. Prevents overlapping workers from racing retries, enforces retry due times under row lock and recovers abandoned claims after expiry.
- GAP-139 remains PARTIAL. No gap count/status promotion is made; PostgreSQL/RLS, multi-worker and finance/provider acceptance remain outstanding.


## P609 implementation update — Chargeback retry attempt accounting
- Dependency-blocked terminal chargeback entries no longer burn retry attempts while waiting for the reserve journal. The lease is released and a short retry scheduled.
- GAP-139 remains PARTIAL. No gap count/status promotion is made; runtime and finance/provider acceptance remain outstanding.


## P610 implementation update — Chargeback reserve and terminal-outcome integrity
- Extended the existing chargeback posting integrity audit with reserve/terminal lifecycle correlation, including missing reserve, reserve-not-posted, amount/currency mismatch and conflicting won/lost terminal outcome diagnostics.
- Audit is read-only and tenant-scoped. GAP-139 remains PARTIAL; no gap count/status promotion is made. PostgreSQL/RLS, finance, API/UI, build and provider acceptance remain outstanding.


## P611 implementation update — Dispute-to-chargeback posting reconciliation
- Extended the chargeback integrity projection to audit provider dispute records directly, detecting missing/unposted expected terminal journals and terminal financial postings inconsistent with provider dispute status.
- Findings are returned by the existing tenant-scoped finance integrity endpoint. GAP-139 remains PARTIAL; no gap count/status promotion is made. PostgreSQL/RLS, finance, API/UI, build and provider acceptance remain outstanding.


## P612 implementation update — Superadmin dispute integrity finding identity
- Corrected Superadmin rendering for dispute-originated integrity findings with no outbox ID; the dispute ID is now shown with an explicit identifier type and stable React key.
- Corrected P611 source contract regex escaping and extended route/UI integration assertions. GAP-139 remains PARTIAL; no gap count/status promotion is made. Browser/API/database/finance acceptance remains outstanding.


## P613 implementation update — Scheduled commerce chargeback posting worker
- Added a dedicated worker process that scans active tenants and delegates due reserve/release/write-off events to the existing idempotent lease-fenced posting service. Added bounded configuration, one-shot execution, graceful shutdown, per-tenant error isolation, package commands and runbook.
- GAP-139 remains PARTIAL; no gap count/status promotion is made. Worker runtime, PostgreSQL/RLS, multi-worker concurrency, finance and provider acceptance remain outstanding.


## P614 implementation update — Commerce dispute evidence reconciliation governance
- Added durable tenant-scoped reconciliation leases and owner-token fencing for provider evidence status lookups. Added reconciliation attempt history fields, capped retry scheduling and a ten-attempt automatic ceiling; pending/unknown records remain available for manual review.
- GAP-139 remains PARTIAL; no gap count/status promotion is made. PostgreSQL/RLS, multi-worker, provider sandbox, API/build/browser and finance acceptance remain outstanding.


## P615 implementation update — Chargeback manual retry audit evidence
- Manual dead-lettered chargeback retry now requires a reason and atomically records an immutable tenant-scoped review event with actor and prior attempt count. Superadmin queue displays retry count and latest review evidence.
- GAP-139 remains PARTIAL; no gap count/status promotion is made. PostgreSQL/RLS, finance, provider sandbox, API/build/browser and runtime acceptance remain outstanding.


## P616 source delivery note — 2026-12-05
Commerce order disputes now have scheduled provider polling with expiring tenant-scoped leases, provider-read governance, bounded HTTPS responses, canonical webhook synchronization and retry/backoff diagnostics. This improves reconciliation coverage but does not independently resolve marketplace chargeback/seller-settlement or provider-certification gaps. No GAP status is changed by this phase; PostgreSQL/RLS, multi-worker concurrency, provider sandbox, build and browser acceptance remain owner-deferred.


## P617 source delivery note — 2026-12-05
Store dispute review now exposes provider polling recency, next schedule, retry count, lease expiry and last error for operational diagnosis. This is visibility, not a provider acceptance or functional-gap closure. No GAP status is changed; local build, API/browser and migration-backed runtime validation remain owner-deferred.


## P618 source delivery note — 2026-12-05
Provider polling adapter validation now consistently requires HTTPS, matching the append-only provider operation audit schema; Superadmin polling diagnostic fallback expressions were corrected. This hardening does not change global GAP classifications. Typecheck/build and provider/database/browser acceptance remain owner-deferred.


## P619 source delivery note — 2026-12-05
The commerce dispute poller claim query now uses PostgreSQL's bounded `LIMIT`/`FOR UPDATE SKIP LOCKED` ordering and numeric interval arithmetic for lease and retry scheduling. This is source-level hardening only; database/concurrency acceptance remains deferred and no GAP classification changes.


## P620 source delivery note — 2026-12-05
Commerce dispute provider snapshots are now checked against locally stored dispute/payment identity, amount and currency whenever the adapter returns those fields. Mismatches fail closed before synchronization. This source guard does not change GAP classifications; provider adapter certification remains deferred.


## P621 source delivery note — 2026-12-05
The commerce dispute poller now enforces the 64 KiB provider snapshot cap while streaming, rather than only after allocating the complete response body. This security hardening does not change GAP classifications; provider and runtime acceptance remain deferred.


## P622 source delivery note — 2026-12-05
Commerce dispute polling retry scheduling now adds bounded jitter to capped exponential backoff to reduce synchronized provider load. This operational hardening does not change GAP classifications; runtime/provider rate-limit acceptance remains deferred.


## P623 source delivery note — 2026-12-05
Provider poller adapter configuration now rejects embedded URL credentials, query/fragment components and malformed API tokens before requests are made. This configuration hardening does not change GAP classifications; deployment and provider acceptance remain deferred.


## P624 source delivery note — 2026-12-05
Commerce dispute polling adapter keys now match the provider governance layer's lowercase code grammar and fail fast otherwise. This configuration guard does not change GAP classifications; deployment/provider acceptance remains deferred.


## P625 source delivery note — 2026-12-05
Commerce dispute polling now rejects provider event timestamps more than five minutes ahead of local time to protect event ordering from clock skew. This source guard does not change GAP classifications; provider/runtime acceptance remains deferred.


## P626 source delivery note — 2026-12-05
The provider poller's executable adapter parser now enforces the previously documented provider-code, token and URL safety constraints. The source contract checks these guards. No GAP status changes; deployment/provider acceptance remains deferred.


## P627 source delivery note — 2026-12-05
Provider event identifiers are now validated against the dispute-event persistence constraints before synchronization. This prevents repeated database errors from blank or overlong provider IDs but does not change GAP classifications; provider acceptance remains deferred.


## P628 source delivery note — 2026-12-05
Commerce dispute provider polling now isolates claim/batch failures per tenant and continues with subsequent active tenants. Existing per-dispute lease fencing, retry/backoff and canonical event synchronization are preserved. This resilience improvement does not change GAP classifications; PostgreSQL/RLS, multi-tenant failure-injection and provider acceptance remain deferred.


## P629 source delivery note — 2026-12-05
Dispute evidence reconciliation now isolates candidate lookup and batch failures per tenant, logs/counts the affected tenant and continues processing subsequent tenants. Existing per-submission retry and lease eligibility remain unchanged. No GAP classifications change; database, concurrency and provider acceptance remain deferred.


## P630 source delivery note — 2026-12-05
Provider polling operational summaries now distinguish tenant-level claim/batch failures from per-dispute failures through a dedicated tenantErrors counter while retaining aggregate failure totals. No GAP classifications change; runtime/database acceptance remains deferred.


## P631 source delivery note — 2026-12-05
Corrected the tenant-level dispute evidence worker error log delimiter so diagnostics remain valid newline-delimited JSON records. No GAP classifications change; runtime/log-collector acceptance remains deferred.


## P632 source delivery note — 2026-12-05
Provider poll adapter configuration now enforces typed URL/token inputs, a 4,096-character token ceiling, and rejects surrounding whitespace and CR/LF. Existing HTTPS URL restrictions remain. The P628 contract now matches the P630 summary shape. No GAP classifications change; provider acceptance remains deferred.


## P633 source delivery note — 2026-12-05
Provider polling rejects responses without application/json or application/*+json content types before decoding/parsing snapshots. No GAP classifications change; adapter compatibility remains deferred.


## P634 source delivery note — 2026-12-05
Provider polling bounds occurredAt/evidenceDueAt strings to 64 characters and validates evidenceDueAt type before parsing. Existing invalid-date and future-skew protections remain. No GAP classifications change; provider compatibility remains deferred.


## P635 source delivery note — 2026-12-05
Provider polling validates Content-Length as a non-negative safe integer when present before applying the existing 64 KiB response limit. No GAP classifications change; provider acceptance remains deferred.


## P636 source delivery note — 2026-12-05
Provider event IDs must now be nonblank, trimmed, single-line and no longer than 180 characters before synchronization. No GAP classifications change; provider compatibility remains deferred.


## P637 source delivery note — 2026-12-05
Added a bounded provider request timeout setting (1–30 seconds, default 10 seconds) to commerce dispute polling. No GAP classifications change; production latency tuning remains deferred.


## P638 source delivery note — 2026-12-05
Provider polling now decodes snapshot bytes using fatal UTF-8 validation and rejects malformed encoding before JSON parsing. No GAP classifications change; provider compatibility remains deferred.


## P639 source delivery note — 2026-12-05
Provider polling now rejects arrays and primitive JSON payloads; only object snapshots are passed to event-field validation. No GAP classifications change; provider compatibility remains deferred.


## P640 source delivery note — 2026-12-05
Provider dispute timestamps now require explicit timezone offsets before parsing. No GAP classifications change; provider timestamp compatibility remains deferred.


## P641 source delivery note — 2026-12-05
Optional provider amount/currency fields are now format-checked and compared with the persisted dispute identity before synchronization. No GAP classifications change; provider compatibility remains deferred.


## P643 source delivery note — 2026-12-05
Added a focused regression contract for the P642 provider snapshot regex correction. This protects event-ID line-break, amount digit-bound and timestamp-offset validation from source-level regression. No GAP classifications change; execution and provider/runtime acceptance remain deferred.

## P644 source delivery note — 2026-12-05
Provider snapshot currency validation now rejects lowercase or mixed-case codes rather than normalizing them before format validation. Only canonical uppercase three-letter values proceed to stored-identity comparison. No GAP classifications change; provider compatibility and runtime acceptance remain deferred.


## P645 source delivery note — 2026-12-05
Provider event IDs now reject C0, DEL and C1 control characters before synchronization. Existing nonblank, trimmed and 180-character constraints remain. No GAP classifications change; provider compatibility and runtime acceptance remain deferred.

## P646 source delivery note — 2026-12-05
Provider amountMinor JSON numbers must be safe integers before format and stored-identity validation, avoiding acceptance of imprecise numeric representations. No GAP classifications change; provider compatibility and runtime acceptance remain deferred.


## P647 source delivery note — 2026-12-05
Provider responses with malformed/negative Content-Length or declared sizes above the 64 KiB cap are cancelled before validation errors are raised. No GAP classifications change; runtime acceptance remains deferred.

## P648 source delivery note — 2026-12-05
Non-successful provider HTTP response bodies are cancelled before the worker raises a bounded HTTP error. No GAP classifications change; provider/runtime acceptance remains deferred.

## P649 source delivery note — 2026-12-05
Provider response bodies rejected by media-type validation are cancelled before returning the content-type error. No GAP classifications change; provider/runtime acceptance remains deferred.

## P650 source delivery note — 2026-12-05
The bounded provider response reader lock is released in a finally block on all paths. No GAP classifications change; runtime acceptance remains deferred.


## P651 source delivery note — 2026-12-05
Added a consolidated source contract for HTTPS-only provider transport, redirect rejection, bearer authorization, operation correlation and bounded request timeout. No GAP classifications change; provider/runtime acceptance remains deferred.

## P652 source delivery note — 2026-12-05
Added a consolidated source contract for dispute/payment identity, amount/currency consistency, status allowlist and event timestamp-skew validation. No GAP classifications change; provider/runtime acceptance remains deferred.


## P653 source delivery note — 2026-12-05
Provider response cancellation is now best-effort and cannot replace the primary validation error. No GAP classifications change; provider/runtime acceptance remains deferred.

## P654 source delivery note — 2026-12-05
Provider response streams are cancelled on reader failures and oversized payloads, with reader locks released in finally. No GAP classifications change; runtime acceptance remains deferred.

## P655 source delivery note — 2026-12-05
Content-Length must now contain decimal digits and parse as a safe integer before response-size enforcement. No GAP classifications change; provider compatibility remains deferred.

## P656 source delivery note — 2026-12-05
Provider occurredAt/evidenceDueAt now pass strict explicit-offset timestamp structure and calendar/time validation before parsing. No GAP classifications change; provider compatibility remains deferred.

## P657 source delivery note — 2026-12-05
Provider timestamp calendar checks now apply Gregorian leap-year rules directly and reject year zero. No GAP classifications change; provider compatibility remains deferred.

## P658 source delivery note — 2026-12-05
Provider event IDs now reject Unicode line and paragraph separators in addition to ASCII control characters. No GAP classifications change; provider compatibility remains deferred.

## P659 source delivery note — 2026-12-05
Provider dispute endpoint resolution preserves configured adapter base-path prefixes. No GAP classifications change; provider sandbox acceptance remains deferred.

## P660 source delivery note — 2026-12-05
Provider dispute endpoint construction is centralized in a helper that encodes the dispute ID and preserves the adapter base path. No GAP classifications change; provider sandbox acceptance remains deferred.

## P661 source delivery note — 2026-12-05
Provider snapshot payload hashes now use a normalized explicit projection of consumed fields, avoiding key-order and irrelevant-extension differences. No GAP classifications change; provider compatibility remains deferred.

## P662 source delivery note — 2026-12-05
Malformed provider JSON now produces a stable bounded diagnostic rather than raw parser-specific text. No GAP classifications change; provider compatibility remains deferred.

## P663 source delivery note — 2026-12-05
Added a regression contract for canonical event hash coverage of all consumed snapshot fields. No GAP classifications change.

## P664 source delivery note — 2026-12-05
Added a regression contract ensuring unconsumed provider extension fields do not affect canonical event hashes. No GAP classifications change.

## P665 source delivery note — 2026-12-05
Added a regression contract for stable malformed-JSON diagnostics. No GAP classifications change.

## P666 source delivery note — 2026-12-05
Canonical provider event hashes now use persisted dispute/payment identity and financial values when optional provider fields are omitted. No GAP classifications change; provider compatibility remains deferred.

## P667 source delivery note — 2026-12-05
Optional provider amount/currency fields now require scalar JSON types before validation, rejecting array/object coercion. No GAP classifications change; provider compatibility remains deferred.

## P668 source delivery note — 2026-12-05
Aligned the provider Snapshot amount type with accepted string-or-number JSON values. No GAP classifications change; local typecheck remains deferred.

## P669 source delivery note — 2026-12-05
Added regression coverage for strict canonical currency validation. No GAP classifications change.

## P670 source delivery note — 2026-12-05
Added regression coverage for safe numeric and bounded decimal-string amount validation. No GAP classifications change.

## P671 source delivery note — 2026-12-05
Adjusted provider timestamp validator indexing for strict TypeScript indexed-access settings. No GAP classifications change; local typecheck remains deferred.

## P672 source delivery note — 2026-12-05
Added an aggregate package command for provider polling source contracts P643–P671. No GAP classifications change; execution remains deferred.

## P673 source delivery note — 2026-12-05
Added a regression contract verifying complete aggregate command coverage. No GAP classifications change.

## P674 source delivery note — 2026-12-05
Added secret-safe provider polling operations and recovery guidance. No GAP classifications change; runtime acceptance remains deferred.

## P675 source delivery note — 2026-12-05
Reconciled README's latest cumulative phase and provider polling operational entry points. No GAP classifications change.

## P700 source delivery note — 2026-12-05
Commerce dispute evidence submissions abandoned in dispatching are now surfaced by a tenant-scoped stale-dispatch recovery worker. Rows transition to unknown/manual provider review with append-only event evidence; no automatic resend is attempted without a declared provider idempotency guarantee and immutable request snapshot. No GAP classifications change; source contract execution and database/provider/Superadmin acceptance remain deferred.


## Section F — P701 delivered scope
- Provider evidence submission now persists a bounded immutable request snapshot and SHA-256 digest in the idempotency claim transaction; outbound provider I/O consumes that exact snapshot rather than reconstructing mutable evidence rows.
- Historical rows remain NULL-compatible; database shape/size constraint and immutable identity trigger added. Automatic resend remains disabled until adapter idempotency and lookup-by-key are proven.
- Source contract authored, not executed. Migration/rollback, PostgreSQL/RLS, typecheck/build, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P702.


## Section F — P702 delivered scope
- Provider dispatch reads back the persisted JSONB request snapshot and validates its canonical SHA-256 digest before outbound I/O. Integrity mismatch is quarantined as unknown/manual review with an append-only event; provider I/O is suppressed.
- Source contract authored, not executed. PostgreSQL/RLS, build/typecheck, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P703.


## Section F — P703 delivered scope
- Idempotent evidence-submission replay now verifies the stored request snapshot and canonical SHA-256 digest before returning a prior result. Corrupt snapshots fail closed; legacy submissions without snapshots are routed to manual review rather than silently treated as replay-safe.
- Source contract authored, not executed. PostgreSQL/RLS, typecheck/build, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P704.


## Section F — P704 delivered scope
- Stale-dispatch recovery events now include the immutable request snapshot SHA-256, or explicitly record that the digest is unavailable for a legacy row, improving manual-review correlation without exposing evidence payloads.
- Source contract authored, not executed. Worker runtime, PostgreSQL/RLS, concurrency and log/audit acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P705.


## Section F — P705 delivered scope
- Provider reconciliation now verifies any persisted request snapshot and digest before status lookup. Integrity mismatches are quarantined as unknown/manual review with an append-only event; provider lookup is suppressed. Historical legacy rows with both snapshot fields NULL remain eligible for provider-ID reconciliation.
- Source contract authored, not executed. PostgreSQL/RLS, build/typecheck, reconciliation concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P706.


## Section F — P706 delivered scope
- Provider response persistence is now fenced by the original dispatching state. If the recovery worker already moved the row to manual review, a late provider response is recorded as an append-only unknown event and cannot overwrite the recovered state or advance the dispute to evidence_submitted.
- Source contract authored, not executed. Race/failure injection, PostgreSQL concurrency, build/typecheck and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P707.


## Section F — P707 delivered scope
- Dispatch-start audit events now record the immutable request snapshot SHA-256, linking the original provider dispatch claim to subsequent recovery and reconciliation evidence without storing the request payload in the event stream.
- Source contract authored, not executed. Event persistence, audit retention, PostgreSQL/RLS and provider acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P708.


## Section F — P708 delivered scope
- Provider reconciliation outcome and error events now carry the original request snapshot SHA-256, or explicitly identify legacy rows without a digest, connecting provider lookup results to the exact submission request identity.
- Source contract authored, not executed. PostgreSQL/RLS, audit persistence/retention and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P709.


## Section F — P709 delivered scope
- Dispatch recovery worker summaries now distinguish legacy rows without immutable snapshots from snapshot-backed rows, alongside scanned and tenant-error counts, so operators can quantify which manual-review records have request-level forensic identity.
- Source contract authored, not executed. Worker runtime, PostgreSQL/RLS, log aggregation and operational dashboard acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P710.


## Section F — P710 delivered scope
- Dispatch recovery worker now emits a structured heartbeat on every poll, including zero-work cycles, with timestamp, poll interval, tenant count, stale dispatch count, legacy/snapshot-backed counts and tenant errors. Operators can distinguish a healthy idle worker from a silent/stalled process.
- Source contract authored, not executed. Scheduler/runtime, log collection/alerting, PostgreSQL/RLS and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P711.


## Section F — P711 delivered scope
- Dispatch recovery now emits a heartbeat even when active-tenant enumeration fails, explicitly surfacing the bounded error instead of producing a silent poll failure. Tenant processing remains isolated and is skipped safely when enumeration is unavailable.
- Source contract authored, not executed. Database outage/failure injection, worker runtime, alerting and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P712.


## Section F — P712 delivered scope
- Dispatch recovery now enumerates active tenants with a bounded, stable keyset cursor rather than loading the entire tenant population into memory. Page size is configurable and bounded; a mid-scan enumeration failure is reported in the heartbeat while already processed tenant results are retained.
- Source contract authored, not executed. Large-tenant runtime/performance, database pagination, failure injection and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P713.


## Section F — P713 delivered scope
- Added an authenticated, store-permission-scoped provider evidence manual-review queue for unknown submissions. It returns order/provider references, evidence deadline, provider submission reference, response code, reason, immutable request digest and timestamps, with a bounded limit and tenant transaction/RLS context.
- Source contract authored, not executed. API integration, PostgreSQL/RLS and Superadmin acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P714.


## Section F — P714 delivered scope
- Superadmin Commerce Disputes now has a store-scoped provider evidence manual-review queue showing unknown outcomes, order/provider identifiers, reason, HTTP response, evidence deadline, request snapshot digest and update time. The panel explicitly communicates that unknown outcomes are read-only and are never automatically resent.
- UI source contract authored, not executed. Browser/API integration, auth/MFA, PostgreSQL/RLS and visual acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P715.


## Section F — P715 delivered scope
- Dispute detail API and Superadmin now expose reconciliation attempt count, last/next reconciliation timestamps, lease expiry, last sanitized reconciliation error and immutable request snapshot digest for each evidence submission. Operators can distinguish due, leased, repeatedly failing and legacy cases without seeing stored request payloads.
- Source contracts authored, not executed. API/UI build, browser interaction, PostgreSQL/RLS and provider reconciliation acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P716.


## Section F — P716 delivered scope
- Manual-review queue API now returns aggregate counts for unknown submissions, overdue evidence deadlines, deadlines within 24 hours, legacy rows without snapshots, snapshot-backed rows and oldest unresolved update. Each row includes deadline-priority flags. Superadmin displays the triage metrics and flags overdue/legacy cases explicitly.
- Source contracts authored, not executed. PostgreSQL/RLS, API/UI builds, browser integration and operational acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P717.


## Section F — P717 delivered scope
- Provider evidence manual-review queue now supports bounded UUID keyset pagination with a look-ahead row, next cursor and has-more flag. Superadmin can append subsequent pages while retaining the summary metrics, avoiding silent truncation when the queue exceeds 100 submissions.
- Source contracts authored, not executed. API/UI builds, query-plan/performance, PostgreSQL/RLS and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P718.


## Section F — P718 delivered scope
- Added append-only manual-review event history for unknown dispute-evidence submissions. Store-scoped GET history and MFA-protected POST review notes support provider_contacted, awaiting_provider, evidence_corrected and escalated actions; submission state is not changed and no provider resend or outcome is inferred. Migration enforces tenant RLS and rejects UPDATE/DELETE, with rollback included.
- Source contract authored, not executed. Migration/rollback, PostgreSQL/RLS, MFA/API and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P719.


## Section F — P719 delivered scope
- Superadmin manual-review queue now lets store operators record provider-contact, awaiting-provider, evidence-corrected or escalated actions with a required reason, and inspect the append-only actor/time/note history. API enforces recent MFA for writes; review actions never mutate provider submission outcomes.
- UI source contract authored, not executed. Browser/MFA/API integration and PostgreSQL RLS acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P720.


## Section F — P720 delivered scope
- Manual-review queue now surfaces the latest append-only review action, note, operator identity and timestamp per unknown evidence submission, using a tenant-scoped lateral latest-event lookup. Operators can immediately see whether a case is already being handled without opening each history panel.
- Source contracts authored, not executed. Query-plan, PostgreSQL/RLS, API/UI build and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P721.


## Section F — P721 delivered scope
- Manual-review write actions now require a caller idempotency key and persist a SHA-256 request fingerprint under a tenant/submission-scoped unique index. Exact retries return the prior event; key reuse with a different action/note fails with a conflict. Superadmin retains the same key when a request fails and clears it only after success.
- Source contracts authored, not executed. Migration/rollback, concurrent duplicate submission, API/UI builds, PostgreSQL/RLS and browser/MFA acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P722.


## Section F — P722 delivered scope
- Manual-review queue analytics now distinguish reviewed vs untouched unknown submissions, escalated cases and cases awaiting provider response, alongside deadline and snapshot coverage. Superadmin exposes these operational totals so supervisors can spot unowned backlog rather than relying only on the latest event per row.
- Source contracts authored, not executed. PostgreSQL/RLS, aggregate query performance, API/UI builds and browser acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P723.


## Section F — P723 delivered scope
- Hardened manual-review audit storage: actor deletion is now RESTRICTED rather than attempting to mutate an append-only event, and the idempotency key/fingerprint pair must be either both NULL (legacy) or both populated. Includes forward migration and rollback.
- Source contract authored, not executed. PostgreSQL migration/rollback, FK behavior, RLS and existing-data acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P724.


## Section F — P724 delivered scope
- Corrected manual-review idempotency replay ordering: an exact prior request now returns its original immutable event even if the provider submission has since moved out of unknown status. A genuinely new review action still requires an unknown outcome; reused keys with changed payloads remain conflicts.
- Source contract authored, not executed. API transaction/concurrency and PostgreSQL acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P725.


## Section F — P725 delivered scope
- Superadmin retains a manual-review idempotency key until both history and queue refresh succeed. A successful POST followed by a UI refresh failure can be retried with the same key, preventing duplicate audit events.
- UI source contract authored, not executed. Browser/network-failure simulation and frontend build remain owner-deferred. No global GAP classifications promoted.
- Next phase: P726.


## Section F — P726 delivered scope
- Manual-review API now returns HTTP 201 for a newly recorded action and HTTP 200 for an exact idempotent replay, preserving a clear client contract for retries after network ambiguity.
- Source contract authored, not executed. HTTP integration, API build and end-to-end network replay acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P727.


## Section F — P727 delivered scope
- Manual-review history now supports bounded UUID keyset pagination, next cursor and has-more metadata. Superadmin can load older operator events instead of silently truncating long-lived review trails.
- Source contracts authored, not executed. API/UI build, PostgreSQL/RLS query performance and browser history acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P728.


## Section F — P728 delivered scope
- Dispatch recovery worker now drains multiple bounded stale-dispatch batches per tenant during each poll, stopping early when a tenant queue is empty. The maximum batches per tenant is configurable and clamped (1–20), and heartbeat output reports processed batches to improve backlog throughput without unbounded work.
- Source contract authored, not executed. Worker runtime, DB load, PostgreSQL/RLS and multi-tenant fairness acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P729.


## Section F — P729 delivered scope
- Added a hard global batch ceiling per dispatch-recovery poll in addition to per-tenant and per-tenant-page bounds. The worker stops cleanly at the ceiling and exposes the configured cap and limit-reached signal in its heartbeat, preventing a large tenant population from creating unbounded poll work.
- Source contract authored, not executed. Worker load/fairness, PostgreSQL/RLS and production scheduling acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P730.


## Section F — P730 delivered scope
- Dispatch recovery now carries a process-level keyset cursor across capped polling cycles, so later tenants are not starved when the global batch ceiling is reached. The cursor advances only after a tenant is processed and resets after a full pass; if the cap is reached before the current tenant receives work, that tenant remains next in line.
- Source contract authored, not executed. Multi-cycle fairness, worker restart behavior, database load and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P731.


## Section F — P731 delivered scope
- Replaced the process-only dispute-evidence recovery cursor with a PostgreSQL-backed checkpoint keyed to the worker. The worker restores its last tenant on startup and persists cursor advancement after each completed tenant, preserving fairness across process restarts.
- Added a nullable UUID cursor predicate so initial/full-cycle queries do not compare tenant UUIDs with an empty string. A full tenant pass persists a NULL cursor and increments the completed-cycle counter.
- Added forward/rollback migrations and focused source-contract coverage for durable restore, advancement, cycle reset and UUID-safe paging. The worker fails closed if its checkpoint row is missing or cannot be updated.
- Source contracts authored, not executed. Migration/rollback, PostgreSQL/service-role permissions, multi-worker concurrency, restart/fairness runtime, TypeScript build, worker load and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P732.


## Section F — P732 delivered scope
- Added a database lease to the durable dispute-evidence recovery checkpoint so only one active worker instance owns the recovery cursor. The lease is acquired/renewed at poll start and before each bounded batch; expired leases can be taken over after a crashed process.
- Cursor updates are fenced to the current unexpired lease owner, preventing a stale worker from advancing the shared checkpoint after losing ownership. Lease duration is configurable and bounded to 60–3,600 seconds.
- Corrected the P731 integration boundary by invoking checkpoint restoration before the first tenant query; P732 regression coverage asserts this startup ordering.
- Added lease migration/rollback and source contracts. Contracts authored, not executed. PostgreSQL locking/lease expiry, multi-instance races, migration/rollback, worker runtime, TypeScript build and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P733.


## Section F — P733 delivered scope
- Added graceful lease release for the commerce dispute-evidence recovery worker. On normal shutdown and one-shot completion, the process clears the checkpoint lease only when the stored owner still matches its unique instance ID; abrupt termination remains covered by lease expiry/takeover.
- Recovery heartbeat now reports the configured lease duration. Lease-release logic is guarded so a process that never acquired or has already lost the lease cannot clear another worker's ownership.
- Added P733 source-contract coverage and package test command. Contract authored, not executed. Signal/shutdown runtime, DB connectivity failure behavior, PostgreSQL concurrency, build and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P734.


## Section F — P734 delivered scope
- Lease contention is now an expected idle condition: a worker that cannot acquire the active database lease emits a structured heartbeat with leaseAcquired=false/leaseHeld=true and skips cursor loading and tenant scans instead of logging a worker failure.
- If ownership is lost between batches, the worker stops before claiming another batch. Checkpoint writes remain fenced to the current unexpired owner.
- Added P734 source-contract coverage and package test command. Contract authored, not executed. Multi-instance PostgreSQL race/failover, runtime heartbeat ingestion, build and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P735.


## Section F — P735 delivered scope
- Recovery-worker heartbeat now reports durable checkpoint health using a boolean cursor-present indicator and completed full-cycle count, without exposing tenant identifiers. The cycle count is restored from PostgreSQL at worker startup.
- Added P735 source-contract coverage and package test command. Contract authored, not executed. Operational dashboard ingestion, PostgreSQL/runtime behavior, worker build and production monitoring acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P736.


## Section F — P736 delivered scope
- Added a monotonic lease-generation fencing token to the durable recovery checkpoint. Ownership changes increment the generation; the worker captures it and requires both owner identity and generation on cursor writes, preventing stale owners from writing after lease takeover.
- Recovery heartbeat now exposes the current generation for operational correlation. Added forward/rollback migration and P736 source-contract coverage.
- Contract authored, not executed. PostgreSQL concurrent takeover/fencing, migration/rollback, worker runtime, build and production monitoring acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P737.


## Section F — P737 delivered scope
- Recovery lease acquisition now checks the durable checkpoint row when the conditional lease update returns no rows. A missing checkpoint raises the explicit `COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_MISSING` error instead of appearing as normal contention.
- Only a live lease held by another worker is treated as expected idle contention. Unexpected non-acquisition states fail with `COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_ACQUIRE_FAILED`; the worker does not scan tenants without a valid lease.
- Added P737 source-contract coverage and package command. Contract authored, not executed. PostgreSQL race/failure injection, migration state, worker runtime, TypeScript build and production scheduler acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P738.


## Section F — P738 delivered scope
- Recovery-worker failures now emit structured machine-readable diagnostics with stable failure codes, failure classes, retryability and action-required flags. Missing checkpoint and checkpoint-update failures are classified as integrity incidents; lease acquisition/loss are coordination incidents; unknown exceptions remain explicitly unexpected.
- Tenant-level failures are separately marked as tenant_failed while preserving per-tenant isolation. Expected live-lease contention remains a healthy idle heartbeat and is not counted as a worker failure.
- Added P738 source-contract coverage and package command. Contract authored, not executed. Log aggregation/alert routing, PostgreSQL failure injection, worker runtime, TypeScript build and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P739.


## Section F — P739 delivered scope
- Recovery poll heartbeats now include poll-local counts of tenant failures grouped by stable failure code, alongside the existing total tenant-error count. This gives log/metrics consumers a compact view of recurring checkpoint, lease-coordination and unexpected failure classes without parsing individual tenant error lines.
- Aggregation resets for each poll and preserves per-tenant isolation; expected lease contention remains outside the tenant-failure counters.
- Added P739 source-contract coverage and package command. Contract authored, not executed. Metrics ingestion/alert thresholds, PostgreSQL failure injection, worker runtime, TypeScript build and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P740.


## Section F — P740 delivered scope
- Dispatch-recovery poll heartbeats now expose a configurable tenant-failure alert threshold (default 5, clamped to 1–1,000) and a boolean alert signal when poll-local tenant failures meet or exceed it. The signal is monitoring-integration ready; no notification delivery or external alert routing is claimed.
- Corrected worker diagnostic line endings so structured failure records are emitted as separate log lines. Added P740 source-contract coverage and package command. Contract authored, not executed. Metrics ingestion/alert routing, PostgreSQL failure injection, worker runtime, TypeScript build and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Latest completed phase: P740. Parent commit: ce78f22368b2c89c14b704ca8fbc5526d876e1b3. Next phase: P741.


## Section F — P741 delivered scope
- Recovery heartbeat now distinguishes critical action-required tenant failures from threshold-based warning volume and healthy polls. Integrity-class failures (for example, missing or unwriteable durable checkpoints) elevate severity to critical; routine tenant failures become warning only when the configured P740 threshold is met.
- Added an independent action-required failure count while retaining poll-local per-code counts, tenant isolation and P740 threshold behavior. Added P741 source-contract coverage and package command. Contract authored, not executed. Alert routing, metrics ingestion, PostgreSQL failure injection, worker runtime, TypeScript build and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Latest completed phase: P741. Parent commit: 89761d2ca38d76a49c0a7955723d11b30badf7fd. Next phase: P742.


## Section F — P742 delivered scope
- Recovery poll heartbeat now includes action-required failure counts grouped by stable failure code, alongside the full tenant failure breakdown and severity. Operators can identify which integrity failure class is driving a critical signal without parsing per-tenant error lines.
- The action-required breakdown is populated only from classified failures whose policy explicitly requires intervention; ordinary coordination and unexpected failures do not inflate it. Added P742 source-contract coverage and package command. Contract authored, not executed. Alert routing, metrics ingestion, PostgreSQL failure injection, worker runtime, TypeScript build and production operations acceptance remain owner-deferred. No global GAP classifications promoted.
- Latest completed phase: P742. Parent commit: 953d37641d1044cd2084286d4ffb2d9a0ec560ab. Next phase: P743.


## P743 recovery operations note — 2026-12-05
- Tenant enumeration failures are now surfaced with the shared recovery failure classification in poll heartbeats. Action-required enumeration failures produce critical severity. No GAP status or register count is promoted by this observability-only change.


## P744 recovery alert consistency note — 2026-12-05
- Critical action-required tenant-enumeration failures now also set the heartbeat alert boolean. No GAP status or count is promoted by this monitoring correction.


## P745 recovery failure history note — 2026-12-05
- Added append-only poll-correlated worker failure history for tenant and tenant-enumeration failures. This is observability foundation only; no functional GAP status or register count is promoted.


## P746 recovery incident lifecycle note — 2026-12-05
- Added durable incident lifecycle foundation with recurrence aggregation and acknowledgement/resolution metadata. No functional GAP status or register count is promoted pending API, database and operational acceptance.


## P747 Superadmin recovery incident API note — 2026-12-05
- Added a platform-authorized read API and summary counts for recovery incidents. UI, permission provisioning and runtime acceptance remain open; no GAP status/count is promoted.


## P748 incident permission note — 2026-12-05
- Added role/permission migration for Superadmin recovery incident read access. Deployment and role acceptance remain open; no GAP count/status is promoted.


## P749 incident management note — 2026-12-05
- Added protected acknowledgement and resolution actions with reason and audit capture. Operational runtime acceptance remains open; no GAP status/count promoted.


## P750 recovery incident UI note — 2026-12-05
- Added Superadmin incident list and management actions. Browser and integrated acceptance remain open; no GAP status/count is promoted.


## Section F — P761 recovery access-audit review note — 2026-12-05
- Superadmin can now review bounded recovery access-audit entries by actor, action and time window; audit-history reads also generate access-audit records.
- This closes a platform observability/review capability slice only. It does not resolve commerce settlement, supplier statutory filing, delivery, returns/exchanges or other functional gaps, and no aggregate GAP count is recalculated by this change.


## Section F — P762 recovery audit UI note — 2026-12-05
- Superadmin recovery operations now expose an on-demand audit history view for recent access events. This is operational visibility; no commerce functional gap status or aggregate count is changed.


## Section F — P763 recovery audit filtering note — 2026-12-05
- Superadmin recovery audit view now supports actor/action filtering and incremental paging. No commerce functional gap status or aggregate count is changed.


## Section F — P764 recovery audit empty-state note — 2026-12-05
- Recovery audit filters remain accessible after zero-result queries. No commerce functional gap status or aggregate count is changed.


## Section F — P765 recovery audit migration rollback note — 2026-12-05
- Added an isolated rollback for the audit chronology index. No functional gap status or aggregate count is changed.


## Section F — P766 recovery audit test command note — 2026-12-05
- Added package scripts for the P761 API contract, P762–P764 Superadmin UI contracts and P765 index rollback contract. Registration does not imply execution or acceptance.


## P767 update — carrier shipment operations — 2026-12-05
- Added a tenant/store-scoped carrier shipment list endpoint and Store Admin operations UI for booking, ambiguous-outcome reconciliation, tracking refresh and authenticated label download. Existing provider credential isolation, idempotency and signed webhook safeguards are reused.
- GAP-196 remains PARTIAL: named carrier-specific connectors, rate shopping, carrier settlement and provider certification remain. GAP-198 remains PARTIAL: named carrier certification and exceptional manual release remain. No gap is marked RESOLVED by this Store Admin vertical slice.
- Test authored and registered, not executed. API/database/browser/provider/mobile acceptance remains owner-deferred.


## P768 — Carrier parcel data capture and booking contract
- Store Admin captures package weight, length, width, height and the exact pickup-location name configured in the carrier account; optional courier ID is validated. Package data is persisted on tenant/store-owned carrier shipment rows with database checks and dedicated rollback.
- Booking requests include immutable commerce order-line snapshots and captured package data, establishing the required provider input contract for the named Shiprocket adapter.
- P768 does not claim Shiprocket API authentication, AWB, pickup, labels, cancellation or tracking. Those remain P769 scope. Test authored and registered, not executed. Migration apply/rollback, API build, browser, carrier sandbox and production certification remain owner-deferred. GAP-196 and GAP-198 remain PARTIAL.


## Section F — P769 Shiprocket connector progress note
- A dedicated tenant-scoped Shiprocket client foundation now exists for server-side authentication, token caching, serviceability, adhoc order creation, AWB assignment, pickup generation, AWB tracking and cancellation. Provider credentials are server-side only.
- This is not yet an end-to-end carrier workflow: existing shipment booking, persistence of Shiprocket order/shipment/AWB identifiers, provider webhook normalization, Store Admin and customer tracking integration, and Superadmin monitoring remain open. GAP-196 and GAP-198 remain PARTIAL. No functional GAP status/count is promoted by this increment.
- Source-contract test is authored and registered, not executed. Build, database, provider sandbox, browser/mobile and production certification remain owner-deferred.


## P769 progress — Shiprocket native booking path
- Native booking is now connected to the existing carrier booking service and immutable order/customer/address/line snapshots. Provider order/shipment IDs are durably stored before AWB/pickup operations; courier, AWB and pickup milestones are also persisted.
- Provider reconciliation after partial failure, provider webhook and tracking synchronization, label download, Store Admin rate/courier experience, customer tracking and Superadmin monitoring are still open. Keep GAP-196 and GAP-198 PARTIAL; do not promote them to resolved.
- Migration and rollback are authored. Tests are authored but not executed. Database/build/provider sandbox/browser/mobile acceptance remain owner-deferred.


## P769 progress — Shiprocket tracking and provider events
- Native tracking refresh and webhook normalization now route carrier events into the existing tenant-scoped idempotent event application path. Status mapping covers pickup, transit, delivery, RTO, cancellation and undelivered cases; unknown statuses are ignored safely.
- Label download is restricted to HTTPS Shiprocket hosts and bounded content types/size. Real Shiprocket webhook samples, provider sandbox verification, Store Admin serviceability/rate selection and Superadmin provider health remain open. Keep GAP-196 and GAP-198 PARTIAL.
- Tests are authored and registered, not executed. Do not claim provider certification or full Section F closure.


## P769 progress — Store Admin courier discovery
- Store Admin can now request Shiprocket courier serviceability and compare available courier rates and estimated delivery windows, then select a courier ID for shipment booking. Provider order/shipment identifiers and courier status are visible in the shipment operations list.
- Serviceability is protected by the existing delivery.manage permission and tenant/store context. Provider response availability is account- and route-dependent. Keep carrier integration gaps PARTIAL pending Superadmin operations and provider certification.


## P769 progress — Superadmin carrier operations
- Superadmin can inspect tenant-level carrier shipment status aggregates and unresolved/unknown outcomes using a dedicated platform permission and tenant-scoped RLS reads. The UI exposes carrier health counts without customer personal data.
- Provider sandbox certification, retry-safe Shiprocket reconciliation, end-to-end mobile/customer tracking and operational alerting remain outstanding. GAP-196 and GAP-198 remain PARTIAL.


## P769 progress — Shiprocket partial-booking repair
- For bookings with a persisted provider shipment ID, reconciliation now confirms provider shipment/order identity and can repair missing AWB, pickup and label stages without issuing a second order-creation request.
- Ambiguous order-create outcomes without a persisted provider shipment ID remain manual-review cases. Do not retry creation automatically. Provider sandbox verification remains required.


## P769 — Shiprocket webhook authentication compatibility
- Shiprocket's documented webhook security token is delivered in the x-api-key header, not the generic HMAC x-carrier-signature header. The delivery webhook route now validates tenant-specific DELIVERY_SHIPROCKET_WEBHOOK_SECRETS_JSON secrets using constant-time comparison for Shiprocket while preserving HMAC SHA-256 validation for other carrier adapters.
- This prevents Shiprocket callbacks from being rejected by the generic signature contract. Provider callback samples and production webhook delivery confirmation remain deferred to sandbox acceptance.


## P769 — tenant-managed Shiprocket credentials (in progress)
- Added a tenant-scoped encrypted provider credential vault using AES-256-GCM with a mandatory 32-byte server master key (DELIVERY_CREDENTIALS_ENCRYPTION_KEY). Credentials and the Shiprocket webhook token are encrypted before persistence; ciphertext, nonce and authentication tag are stored under tenant RLS. Secret values are never returned by the configuration API.
- Added credential audit events, strict save/test/status endpoints protected by delivery.manage and recent-MFA step-up for writes and connection tests, and a Store Admin connection panel. The existing legacy environment credential map remains a migration fallback until each tenant saves its credentials in the vault.
- Shiprocket API authentication and webhook verification now read tenant vault credentials first. The browser only receives configured/last-updated metadata. Password and webhook token inputs are cleared after a successful save.
- Added cryptographic contract tests for round-trip, tamper detection, invalid master key and unsupported ciphertext version. Tests are authored/registered, not executed. Do not deploy until DELIVERY_CREDENTIALS_ENCRYPTION_KEY is provisioned securely and migration is applied.
- Follow-up fix preserves the existing webhook token when the account password is rotated without resubmitting it. Credential disable and explicit webhook-token rotation are now implemented. Outstanding: controlled master-key rotation; validate tenant RLS, API build, Store Admin browser flow and Shiprocket sandbox. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


## P769 — tenant-managed Shiprocket credentials (in progress)
- Added a tenant-scoped encrypted provider credential vault using AES-256-GCM with a mandatory 32-byte server master key (DELIVERY_CREDENTIALS_ENCRYPTION_KEY). Credentials and the Shiprocket webhook token are encrypted before persistence; ciphertext, nonce and authentication tag are stored under tenant RLS. Secret values are never returned by the configuration API.
- Added credential audit events, strict save/test/status endpoints protected by delivery.manage and recent-MFA step-up for writes and connection tests, and a Store Admin connection panel. The existing legacy environment credential map remains a migration fallback until each tenant saves its credentials in the vault.
- Shiprocket API authentication and webhook verification now read tenant vault credentials first. The browser only receives configured/last-updated metadata. Rotating the account password while omitting the webhook token preserves the existing encrypted token; vault decryption failures fail closed.
- Added cryptographic contract tests for round-trip, tamper detection, invalid master key and unsupported ciphertext version. Tests are authored/registered, not executed. Do not deploy until DELIVERY_CREDENTIALS_ENCRYPTION_KEY is provisioned securely and migration is applied.
- Outstanding: credential deletion/disable and explicit secret rotation workflow; documented master-key backup and controlled key rotation; validate tenant RLS, API build, Store Admin browser flow and Shiprocket sandbox. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


## P769 — credential disable and webhook-token rotation
- Added a tenant-controlled disable state for the Shiprocket integration. Disabled credentials are rejected before API token-cache use and webhook verification returns not-configured; encrypted credential material remains retained for safe re-enablement.
- Added an audited webhook-token rotation endpoint that re-encrypts the existing account credentials with the new token. Store Admin now supports explicit token rotation and connection disable; both operations require recent MFA and delivery.manage.
- Added migration/rollback for enabled/disabled metadata and source-contract coverage. Test authored and registered, not executed. API build, DB migration/RLS, MFA behavior, browser flow and provider webhook acceptance remain deferred. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


## P769 — Shiprocket shipment cancellation and NDR/RTO operations (in progress)
- Added provider-native AWB shipment cancellation using the documented Shiprocket endpoint and payload. The API first verifies the provider shipment/order identity and blocks cancellation after pickup, shipment movement, delivery or RTO has started. Cancellation requires an explicit confirmation, reason, recent MFA and a UUID idempotency key; provider acceptance is recorded as cancellation_requested because Shiprocket processes bulk cancellation asynchronously.
- Added tenant/store-filtered NDR listing by matching provider AWBs against the store's locally recorded Shiprocket shipments. Store Admin can request re-attempt or return-to-origin; RTO requires a second explicit confirmation and comments. The fake-attempt action is intentionally not exposed because it requires additional proof evidence.
- Added a tenant-RLS action history table with idempotency keys, operator, reason, provider result hash and outcome. Shipment operations now show recent cancellation/NDR actions. Added migration/rollback and source-contract tests; tests authored, not executed.
- P769 remains IN PROGRESS. PostgreSQL migration/RLS, API build, real provider payload compatibility, browser/MFA and Shiprocket sandbox acceptance are deferred. GAP-196/GAP-198 remain PARTIAL; no Section F gap is promoted.


## P769 — Superadmin carrier shipment drill-down and controlled recovery (in progress)
- Added a tenant-scoped shipment detail endpoint with pagination, carrier/status/search filters, order number, AWB/provider identifiers, failure reason and operator action history. It returns no recipient contact or address fields and sets tenant RLS context for each request.
- Superadmin Carrier Provider Operations now drills from tenant aggregates into individual shipment records and displays provider IDs, status, error and action history.
- Added a separate platform.delivery.carriers.manage permission. Controlled reconciliation requires recent MFA and a 10+ character operator reason, only accepts Shiprocket shipments with a persisted provider shipment ID, and writes a platform audit event. It reuses the existing identity-checked reconciliation flow; unknown initial order-create outcomes without a provider ID remain manual-review-only.
- Added permission migration/rollback and source-contract tests; tests authored, not executed. API build, permission/RLS, browser and Shiprocket sandbox acceptance remain deferred. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


## P769 — exchange replacement Shiprocket carrier convergence (in progress)
- The exchange replacement carrier booking path now supports native Shiprocket rather than routing Shiprocket through the generic carrier adapter. Store Admin captures package weight/dimensions, pickup location and optional courier ID; API validates and persists those details.
- Shiprocket order payloads are built from the exchange replacement fulfilment's reserved replacement lines, tax snapshots, replacement value and shipping address. Provider order/shipment IDs are persisted before AWB assignment, pickup scheduling and label generation. Successful bookings update exchange fulfilment tracking and append its carrier-booked event.
- Recovery reuses the existing identity-checked Shiprocket reconciliation path. Unknown create outcomes without a persisted provider shipment ID remain manual-review-only; local validation failures are marked failed rather than outcome_unknown. Added source-contract tests; tests authored, not executed.
- P769 remains IN PROGRESS. Verify package payload mapping, fractional quantities, customer contact/address completeness, Shiprocket sandbox order creation, exchange tracking/customer mobile convergence, and full builds/runtime. GAP-196/GAP-198 remain PARTIAL.


## P769 — versioned credential encryption key rotation
- Added a versioned AES-256-GCM keyring using DELIVERY_CREDENTIALS_ENCRYPTION_KEYS_JSON and DELIVERY_CREDENTIALS_ENCRYPTION_ACTIVE_KEY_ID, retaining backward compatibility with the original v1 DELIVERY_CREDENTIALS_ENCRYPTION_KEY configuration.
- Added tenant-transactional re-encryption with row locking, stored key IDs, audit events and a recent-MFA-protected Store Admin action. Existing credentials can be decrypted with their recorded key ID and re-encrypted under the active key without changing account/webhook secrets.
- Added migration/rollback, multi-key crypto tests and an operator rotation runbook. Tests authored, not executed. API build, DB migration/RLS and two-key deployment rollout remain deferred. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


## P769 — Shiprocket channel-reference recovery
- The provider channel order reference is persisted before Shiprocket order creation for both normal deliveries and exchange replacements. Reconciliation uses the documented orders filter by channel_order_id to recover the provider order and shipment IDs after an ambiguous create response.
- Exact-one-match, identity and required-ID checks are enforced before resuming AWB/pickup/label repair. Zero/multiple/incomplete matches remain manual review and do not trigger a second create request. Store Admin and Superadmin can reconcile by channel reference; platform recovery remains MFA-protected and audited.
- Migration/rollback and source-contract tests are included. Tests authored, not executed. Shiprocket sandbox response-shape/indexing validation, API build and PostgreSQL/RLS verification remain deferred. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


## P769 — ambiguous booking retry path correction
- Corrected the standard Store Admin carrier-booking retry path to invoke Shiprocket reconciliation before returning manual review. The earlier path short-circuited known Shiprocket shipments before the channel-order lookup could run; it now shares the same exact-reference recovery path used by exchange replacement bookings.
- Provider order lookup now requires one exact channel-order match, exactly one shipment in that provider order and a positive numeric shipment ID before recovery proceeds. Multi-shipment/ambiguous responses remain manual review. No duplicate order creation is used as a fallback.
- Updated the source-contract test. Test authored, not executed. Sandbox/API/database/browser acceptance remains deferred; P769 remains IN PROGRESS and GAP-196/GAP-198 remain PARTIAL.


## P769 — Shiprocket account statement and carrier settlement ledger
- Added native Shiprocket account statement and billing discrepancy API calls. Statement pages are imported into tenant/store-scoped batches; debit/credit, charge, balance, entered/applied/charged/billed/volumetric weight, AWB, provider order and channel order references are normalized and hashed. Empty amount strings are retained as zero informational lines; provider transaction IDs are deduplicated across pages.
- Statement lines auto-match only against the selected store's Shiprocket shipments. Unmatched/ambiguous entries require a manual shipment link with reason/evidence. Journal posting is not automatic: a different operator from the importer selects debit/credit account codes, supplies narration/evidence and passes recent MFA; if manually resolved, the poster must also differ from the resolver. Balanced store-tagged journal and audit event are committed transactionally.
- Added RLS-protected batch/entry/event tables, Store Admin settlement UI, maker-checker controls, runbook and source-contract tests. Tests authored, not executed. Provider statement/discrepancy payload shape, financial mapping, INR functional currency, DB/RLS, API build and sandbox acceptance remain deferred. P769 remains IN PROGRESS; GAP-196 remains PARTIAL pending provider certification and additional connector coverage.


### P770 exceptional multi-store manual release
- Implemented platform-only request/approval endpoints and Superadmin workflow. A release request is accepted only for a `ready_for_dispatch` run without provider run/tracking identifiers and with all child deliveries queued, unassigned, without external carrier claims/status, and without any active carrier shipment.
- Approval requires a distinct operator with recent MFA and revalidates the stored proof hash inside the transaction across the parent user and each child tenant. A changed proof blocks release. Success marks the parent run cancelled and writes append-only audit events.
- GAP-198 remains PARTIAL. Carrier sandbox/provider certification, DB/RLS and concurrency validation, API build and browser acceptance are owner-deferred; no production certification is claimed.


## P771 — Delhivery native connector progress (working branch; not resolved)
- Native Delhivery B2C source is being implemented across tenant-encrypted credentials, Store Admin, customer-mobile and storefront web carrier/AWB tracking, Superadmin, serviceability, shipment manifestation, waybill persistence, tracking, PDF labels, pickup requests, cancellation, supported NDR actions and scan-push webhook authentication.
- The connector enforces seller GSTIN and order-line HSN snapshots, serializes one HSN per order unit as a comma-separated field, and requires an e-waybill above ₹50,000. Confirm multi-HSN field interpretation with the merchant's Delhivery staging account before production.
- Manifestation ambiguity remains manual-review only when no waybill was durably captured. No blind rebooking is allowed.
- Source contract tests are registered but not executed. PostgreSQL migration/RLS, API typecheck/build, Store Admin/Superadmin browser acceptance and Delhivery staging/webhook UAT remain owner-deferred.
- GAP-196 remains PARTIAL. P771 is not complete, merged or production-certified.

## P772 — Native Delhivery exchange replacement fulfilment
- Adds native Delhivery exchange replacement manifestation through the tenant credential vault, with recipient/address, prepaid serviceability, replacement value, package and per-unit HSN/quantity validation before provider calls.
- Persists provider reference before manifestation; after acceptance waybill, carrier shipment, exchange fulfilment and append-only carrier-booked event converge. Ambiguous outcomes remain manual-review-only; pickup is a separate explicit warehouse action.
- Source-contract tests authored, not executed. API build, PostgreSQL/RLS, browser/mobile and Delhivery staging acceptance remain owner-deferred. GAP-196 remains PARTIAL pending further carrier coverage and provider certification.

## P775 — Delhivery cancellation outcome recovery
- Added a store/tenant-scoped recovery operation for Delhivery cancellation requests left in started, requested or outcome-unknown states. It performs a read-only provider tracking lookup and never resubmits cancellation.
- A provider-confirmed cancelled status settles the carrier action, updates the shipment provider state, routes the corresponding carrier status through the existing idempotent delivery/exchange webhook lifecycle, and records an exchange cancellation-confirmed event. Evidence of dispatch/delivery marks cancellation as rejected after dispatch; inconclusive tracking remains outcome-unknown and retrySafe=false.
- Added a Store Admin recovery action and a focused API/UI source-contract suite. Tests are authored and registered, not executed. TypeScript build, PostgreSQL/RLS, concurrency, browser and Delhivery staging acceptance remain deferred. No GAP is promoted to resolved on source-only evidence.
- Latest completed phase: P775. Next phase: inspect the remaining carrier lifecycle gaps and complete the next end-to-end feature slice.

## P776 — Delhivery carrier action recovery hardening
- Corrected P775's generated waybill and status regex literals so numeric waybills and cancellation/dispatch status matching operate on the actual provider strings. Added explicit regression assertions for these cases.
- Persist the Delhivery NDR UPL/provider action identifier before subsequent local action-state writes. If a later local write leaves the shipment in an unknown state, the existing status poll can still query the exact provider operation and now settles both submitted and outcome-unknown local states.
- Added focused P776 source-contract coverage and registered the API test command. Tests are authored, not executed. API typecheck/build, PostgreSQL/RLS, concurrent action polling, Store Admin browser and Delhivery staging acceptance remain owner-deferred. GAP-196/GAP-198 remain PARTIAL; no production certification or gap closure is claimed.
- Latest completed phase: P776. Next phase: inspect the remaining Section F carrier connector and operational gaps for the next complete feature slice.

## P777 — Customer-facing carrier tracking convergence
- Customer order detail now returns the selected carrier, booking/provider state, courier name, tracking number, pickup request time and a bounded carrier-status event timeline from the tenant/order-owned delivery record. Guest order detail inherits the same ownership-checked service response. This addition exposes no carrier credentials, private provider payloads, recipient address or phone fields.
- Customer mobile renders carrier tracking status and timestamped updates for single-store order detail and each child of a multi-store marketplace order. Existing delivery-event history remains visible.
- Added focused API/mobile source-contract coverage and package command. Tests are authored and registered, not executed. API/mobile builds, live tenant RLS, database query verification, device/browser acceptance and real carrier event progression remain owner-deferred. GAP-196/GAP-198 remain PARTIAL; no production certification or gap closure is claimed.
- Latest completed phase: P777. Next phase: inspect remaining carrier and Section F functional gaps and complete the next end-to-end feature slice.

## P778 — Shiprocket cancellation outcome recovery
- Shiprocket cancellation now persists a started state before the provider mutation. Any transport/provider failure after the request begins records an outcome-unknown state instead of leaving the shipment apparently eligible for another cancellation attempt.
- Added tenant/store-scoped, read-only recovery using the exact persisted provider shipment/order identifiers. Provider identity is checked before interpreting status. Confirmed cancellation is converged through the idempotent carrier event path; provider evidence of pickup/transit/delivery/RTO rejects cancellation and converges the delivery state. Cancellation-pending or inconclusive provider results remain unresolved with retrySafe=false. No second cancellation request is issued.
- Store Admin exposes the recovery action for ambiguous Shiprocket cancellation states. Added focused API/route/UI source-contract tests and package command. Tests authored and registered, not executed. API build, PostgreSQL/RLS, concurrency, browser and Shiprocket sandbox acceptance remain owner-deferred. GAP-196/GAP-198 remain PARTIAL; no carrier production certification or gap closure is claimed.
- Latest completed phase: P778. Next phase: inspect remaining carrier/Section F gaps and complete the next end-to-end feature slice.


## P779 — Shiprocket exchange replacement NDR action lifecycle
- Shiprocket NDR mutations persist a started state before provider mutation, reject overlapping cancellation/NDR operations, and move post-submit transport failures into outcome-unknown rather than leaving shipments apparently retryable.
- Exchange replacement shipments append idempotent submitted and unknown-outcome NDR events. A tenant/store-authorized read-only status endpoint re-reads Shiprocket NDR details, settles only recognized provider terminal states, and leaves ambiguous results unresolved with retrySafe=false; it never resubmits the action.
- Store Admin exposes NDR outcome reconciliation alongside Delhivery action polling. Focused source-contract coverage and an API package command are added. Tests are authored but not executed; API typecheck/build, PostgreSQL/RLS, concurrency, browser and Shiprocket sandbox acceptance remain owner-deferred. GAP-196/GAP-198 remain PARTIAL; no production certification or gap closure is claimed.
- Latest completed phase: P779. Next phase: continue the Section F carrier and operational lifecycle review with a single end-to-end feature slice.


## P780 — Shiprocket pickup request recovery lifecycle
- Standard delivery and exchange replacement booking now claim pickup submission atomically and persist `pickup_request_started` before the provider mutation. Transport/provider failures persist `pickup_request_outcome_unknown`; duplicate and concurrent submissions are blocked.
- Carrier reconciliation no longer resubmits pickup for started/unknown states. Added tenant/store-scoped read-only recovery that verifies Shiprocket shipment/order identity and converges only provider-confirmed pickup evidence. Exchange replacement confirmation is appended idempotently to fulfilment event history.
- Store Admin exposes recovery for ambiguous pickup outcomes. Focused source-contract tests and an API package command are registered but not executed. TypeScript build, PostgreSQL/RLS/concurrency, browser and Shiprocket sandbox acceptance remain owner-deferred. GAP-196/GAP-198 remain PARTIAL; no production certification or gap closure is claimed.


## P781 — Delhivery pickup concurrency and recovery lifecycle
- Delhivery warehouse pickup requests claim the complete eligible shipment batch inside the tenant/store transaction, using a warehouse-scoped transaction advisory lock before locking the shipment and batch rows. Concurrent requests for the same pickup location serialize; partial conditional claims abort. Any post-claim failure is conservatively persisted as `pickup_request_outcome_unknown`, and retries are blocked.
- Added a store-authorized, read-only recovery endpoint using Delhivery waybill tracking. It accepts only explicit pickup-related status/scan evidence, otherwise preserves unknown state with `retrySafe:false`. Confirmed exchange replacement pickup is appended idempotently and requested pickup actions are reconciled.
- Store Admin exposes recovery for started/unknown pickup requests. Focused source-contract tests and an API package command are registered but not executed. TypeScript build, PostgreSQL/RLS/concurrency, browser and Delhivery staging acceptance remain owner-deferred. GAP-196/GAP-198 remain PARTIAL; no production certification or gap closure is claimed.


## P782 — Delhivery warehouse pickup batch recovery
- Added a bounded Store Admin action and tenant/store-scoped API to reconcile up to 50 unresolved Delhivery pickup-request shipments in one operation. It reuses the existing waybill evidence-only single-shipment reconciler sequentially, isolates per-shipment errors, and reports confirmed, unresolved and failed counts.
- The batch path never resubmits a pickup request or fabricates a provider pickup ID. Store Admin exposes it only when unresolved Delhivery pickup requests are present. Source contract authored, not executed; runtime/provider acceptance remains owner-deferred. No gap status promotion.


## P783 — Shiprocket warehouse pickup batch recovery
- Added a bounded Store Admin action and tenant/store-scoped API to reconcile up to 50 unresolved Shiprocket pickup requests in one operation. It reuses the existing provider-order/shipment identity-checked recovery sequentially, isolates per-shipment errors and reports confirmed, unresolved and failed counts.
- The batch path never calls pickup creation or retries an unknown request. Source contract authored, not executed; runtime/provider acceptance remains owner-deferred. No gap status promotion.


## P784 — Delivery checkout slot timezone validation correction
- Fixed the delivery quote slot-calendar query to join the tenant's store row before evaluating special-hours and recurring-holiday dates with the store timezone. Previously the query referenced `st.timezone` without defining alias `st`, causing slot-based delivery quotes to fail at SQL execution.
- Retained tenant/store scoping, open-slot capacity checks, blackout/special-hours/recurring-holiday exclusion and preparation/cutoff checks. Added focused source-contract coverage. GAP-178 remains PARTIAL for the other address/serviceability and acceptance scope; tests authored, not executed.


## P785 — Delivery address validation before serviceability pricing
- Added server-side delivery quote validation for city, 2–3 character state code, country-aware postal code syntax (six numeric digits for India; bounded alphanumeric format for other countries), and complete/range-valid latitude/longitude pairs. Validation runs before zone matching and quote database work.
- GAP-170 remains PARTIAL: this implements postal/address input validation, but does not claim full checkout orchestration or delivery capacity completion. GAP-172 remains OPEN for address geocoding, customer location permission and verified distance accuracy. Source contract authored, not executed.


## P786 — GAP-170 authoritative delivery checkout source closeout
- Source audit confirmed `quoteCartDelivery` and final `checkoutCart` both call the server-side `quoteDelivery`; checkout recomputes fees/tax/serviceability and does not accept client-supplied quote totals. Final order creation calls `reserveDeliveryInTransaction` inside the same tenant transaction; slot capacity increments only while `reserved_count<capacity`, so failure rolls back order/stock/payment setup.
- Added cross-service regression contracts covering quote-to-checkout serviceability and atomic slot capacity reservation. GAP-170 is RESOLVED in source; PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred and is not claimed.
