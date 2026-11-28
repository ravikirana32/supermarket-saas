# Gap Remediation History

This history is cumulative. Resolved rows are retained; no gap is deleted when completed. Runtime/E2E/dependency/CI validation remains separately deferred for the user's later local execution.

## Baseline after P30 + RH-01 + RH-02 + RH-03

| Status | Count |
|---|---:|
| OPEN | 116 |
| PARTIAL | 112 |
| RESOLVED | 0 |
| Outstanding | 228 |
| Total register rows | 228 |

## GR-01 — Identity, Security, RBAC and Multi-tenancy

**Status: COMPLETE (source implementation).** Runtime and E2E verification is deferred and remains separately tracked.

### Delivered history
- Refresh-token generation history, transactional rotation and replay-triggered session revocation (GAP-231).
- Tenant suspension/closure now revokes only affected tenant-session access; other tenant sessions remain valid (GAP-028, GAP-232).
- MFA TOTP enrollment, encrypted seeds, hashed single-use recovery codes, mandatory login challenge, MFA assurance through refresh and sensitive RBAC step-up (GAP-012, GAP-233).
- Tenant, platform and store role administration and persisted permission enforcement (GAP-014, GAP-022, GAP-025).
- Atomic PostgreSQL-backed distributed authentication throttling and append-only security events (GAP-015, GAP-030).
- One-time platform administrator bootstrap with transaction advisory lock, plus explicit tenant-owner bootstrap for pre-existing tenants. New tenant provisioning assigns the supplied owner automatically.

### Migration history
- `202611250031-auth-session-hardening.sql`
- `202611250032-user-mfa-recovery.sql`
- `202611250033-gr01-security-completion.sql`
- `202611250034-gr01-audit-immutability.sql`
- `202611250035-tenant-scoped-session-revocation.sql`

### Register position after GR-01
- 231 unique gap entries.
- 114 OPEN, 107 PARTIAL, 10 RESOLVED.
- 221 outstanding entries remain across all remediation phases.
- GR-01 functional source items above are resolved. Database apply/rollback, semantic typecheck, integration tests, RLS tests and E2E remain deferred and are not represented as completed.

### Next
GR-02 — Organization, stores and catalogue lifecycle.

## Register reconciliation and GR-02 — Organization, Stores and Catalogue Lifecycle

The conversational RH-03/GR-01 summaries previously reported 228/231 entries. Parsing the current retained master register during GR-02 found 224 unique GAP rows. The current file is authoritative for current counts; historical reported counts are retained above for audit context.

| Status | Current count |
|---|---:|
| OPEN | 108 |
| PARTIAL | 104 |
| RESOLVED | 12 |
| Outstanding | 212 |
| Total register rows | 224 |

### GR-02 initial source delivery
- GAP-021 RESOLVED: store profile, address and operating-hours APIs delivered.
- GAP-035 RESOLVED: product activation preconditions delivered for tax code, active variant, active category/brand and active base UOM.
- GAP-020 remains PARTIAL: organization lifecycle and member assignment/status/removal delivered; external tenant invitations and acceptance remain.
- GAP-029 remains PARTIAL: member workflow residuals include external invitation delivery/acceptance.
- GAP-031 remains PARTIAL: product/category/brand lifecycle APIs delivered; variant/bulk and full UI lifecycle remain.
- GR2-001 through GR2-003 are source-resolved; GR2-004 remains partial (see master register remediation history).

Migration: `202611250036-gr02-organization-store-lifecycle.sql`.

Validation: 111 TS/TSX files passed syntax transpilation; documentation check passed (61 files); static release preflight passed (31 ordered transactional migrations); gap register uniqueness passed (224 IDs). Semantic TypeScript typecheck was attempted and blocked by missing `@types/node` (TS2688). PostgreSQL, API integration, RLS and E2E remain deferred.


## GR-02 — Increment 2 (2026-11-25)
- GR2-005 RESOLVED: Organization invitation create/list/revoke and authenticated email-matched acceptance; SHA-256 token storage, expiry, tenant-safe token lookup and atomic tenant/organization membership provisioning. Outbound delivery remains GAP-234.
- GR2-006 RESOLVED: Product variant create/read/update/archive/reactivate and typed multi-barcode aliases; last-active-variant protection and tenant uniqueness. Bulk import/export and complete UI remain GAP-235.
- GR2-007 RESOLVED: Store lifecycle transitions block on open cash shifts or active commerce orders; reopening requires active parent organization.
- GAP-234 OPEN: outbound invitation email, retry/bounce handling and approval notification workflow.
- GAP-235 OPEN: complete administration UI, bulk catalogue operations and tax/pricing activation integration.


## GR-02 final closeout — 2026-11-25

| ID | Severity | Status | Resolution / remaining boundary | Phase |
|---|---|---|---|---|
| GR2-010 | High | RESOLVED | Organization invitation email is queued transactionally; generic worker uses leases, provider idempotency, exponential retries and max-attempt terminal handling | GR-02 |
| GR2-011 | High | RESOLVED | Signed provider delivery callbacks are timestamp-bounded, replay-protected and record delivered/bounced/complaint status | GR-02 |
| GR2-012 | High | RESOLVED | Superadmin UI supports store onboarding and invitation administration; APIs remain tenant-authorized | GR-02 |
| GR2-013 | High | RESOLVED | Bounded category and variant bulk import plus category and variant CSV exports delivered | GR-02 |
| GR2-014 | High | RESOLVED | Product CSV upload supports fixed-header mapping, dry-run validation preview and commit with per-row results | GR-02 |
| GR2-015 | High | RESOLVED | Product activation checks active tax code, effective tax rate and active price-list coverage for every active variant | GR-02 |

GAP-020, GAP-029, GAP-031, GAP-234 and GAP-235 were moved to RESOLVED with source evidence. GAP-236 is a newly identified optional approval-policy workflow, assigned to GR-12; current invitation sending is restricted to authorized managers and is not an approval bypass. Provider secrets, email delivery execution, PostgreSQL migration execution and API/E2E remain deferred for local validation.


## GR-02 closeout reconciliation

- GR2-008: RESOLVED — administration UI includes store onboarding and invitation lifecycle.
- GR2-009: RESOLVED — product/category/variant bulk imports and product/category/variant CSV exports; product CSV preview/commit added.
- GR2-010 through GR2-015: RESOLVED — invitation outbox delivery, retry worker and provider callbacks; store/invitation UI; bulk category/variant workflows; product CSV validation; tax/rate/price activation eligibility.
- GAP-020, GAP-029, GAP-031, GAP-234 and GAP-235 moved to RESOLVED.
- GAP-236 OPEN — optional organization invitation approval policy workflow, assigned GR-12.


## Gap remediation history — GR-03 / GR3-01 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR3-001 | High | RESOLVED | Tax code lifecycle, GST treatment metadata, state-specific effective-dated tax-rate governance, overlap prevention, immutable tax-rate versions, transactional audit and quote fail-closed behavior delivered | GR-03 |

GAP-042 moved OPEN → PARTIAL: tax-rate overlap is complete, while price-list overlap/precedence remains. GAP-038 remains PARTIAL. GAP-041 remains OPEN for finance-approved tax-vector verification. GAP-237 was added for server-derived place-of-supply and interstate determination. PostgreSQL/runtime/E2E verification remains deferred.


## GR-03 final closeout — 2026-11-25

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR3-002 | High | RESOLVED | Effective-dated price-list lifecycle, future activation, store-specific precedence, channel matching, priority, overlap prevention, price history actor attribution and bounded bulk/CSV preview-commit-export delivered | GR-03 |
| GR3-003 | High | RESOLVED | Fixed/percentage promotions, coupon codes, product/channel scope, minimum/cap, usage and per-customer limits, approval and up to three stackable coupon codes delivered | GR-03 |
| GR3-004 | High | RESOLVED | POS and single-store commerce checkout use shared server pricing/tax and promotion logic; POS quote preview controls cash tender amount; supplier/place-of-supply tax snapshots are captured | GR-03 |
| GR3-005 | High | RESOLVED | Monthly outward GST/HSN summary for POS and commerce orders includes tax component rates/values, tax treatment, reverse-charge flag and supplier/place-of-supply states; JSON/CSV exports delivered | GR-03 |
| GR3-006 | Medium | PARTIAL | Source calculation contracts delivered; finance-approved GST vector execution and statutory professional review deferred to local validation | GR-03 |

GAP-039, GAP-042 and GAP-237 moved to RESOLVED. GAP-041, GAP-099, GAP-104, GAP-141 and GAP-215 moved to PARTIAL with residual statutory, advanced promotion and web/multi-store checkout limitations described in the master register. GR-03 is COMPLETE at source level. GR-04 is the next remediation phase.


## Gap remediation history — GR-04 / GR4-01 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-001 | Medium | RESOLVED | Tenant-scoped stocktake/cycle-count snapshots, count entry, variance review and transactional reconciliation posting delivered; stale snapshot and protected-stock conflicts fail closed | GR-04 |

GAP-049 moved OPEN → RESOLVED at source level. GR-04 remains IN PROGRESS. Reservation fulfillment/expiry, adjustment governance, warehouse workflow recovery and runtime verification remain outstanding.

## Gap remediation history — GR-04 / GR4-04 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-004 | High | RESOLVED | Partial transfer receipt, in-transit damage/loss accounting, idempotent transfer event ledger and audit APIs delivered at source level | GR-04 |

GAP-043, GAP-052 and GAP-055 moved to RESOLVED at source level. Runtime/database/concurrency verification remains open as a release gate.

## Gap remediation history — GR-04 / GR4-05 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-005 | High | RESOLVED | Batch-level propagation through put-away/transfers and quality-required GRN inspection with accepted/rejected quantities delivered at source level | GR-04 |

GAP-053 and GAP-060 moved to RESOLVED at source level. Runtime/database/concurrency verification remains a release gate.

## Gap remediation history — GR-04 / GR4-06 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-006 | High | RESOLVED | Durable warehouse stock-operation outbox, retry/dead-letter recovery, operational APIs and tenant-admin control tower delivered at source level | GR-04 |

GAP-048 and GAP-069 moved to RESOLVED at source level. GAP-046 and GAP-057 moved from OPEN to PARTIAL: tenant/RLS and concurrency/idempotency foundations are present, while live PostgreSQL integration validation remains outstanding.

## Gap remediation history — GR-04 / GR4-07 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-007 | High | PARTIAL | Fenced stale outbox worker finalization/retry by current lease owner and attempt number; expanded PostgreSQL acceptance suite for inventory RLS, cross-tenant visibility, composite tenant FKs and stale-owner rejection | GR-04 |

No gap status was promoted to RESOLVED: GAP-046 and GAP-057 still require execution against a live PostgreSQL environment.


## Gap remediation history — GR-04 / GR4-08 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-008 | High | PARTIAL | Added PostgreSQL integration cases for concurrent outbox claims, exhausted stale-lease dead-letter handling, and strict tenant fixture validation | GR-04 |

No master gap status changed. GAP-046 and GAP-057 remain PARTIAL pending actual execution on migrated PostgreSQL.

## Gap remediation history — GR-04 / GR4-10 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-010 | High | PARTIAL | Tightened inventory RLS/FK acceptance assertions and added immutable outbox payload/attempt-history regression cases | GR-04 |

No master gap status changed. GAP-046 and GAP-057 remain PARTIAL pending execution against a migrated PostgreSQL database.


## Gap remediation history — GR-04 / GR4-11 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-011 | High | PARTIAL | Added concurrent idempotency-key payload-conflict and cross-tenant key namespace integration cases | GR-04 |

No master gap status changed. GAP-046 and GAP-057 remain PARTIAL pending execution against a migrated PostgreSQL database.


## Gap remediation history — GR-04 / GR4-12 (2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GR4-012 | High | PARTIAL | Revalidated concurrent receipt replay identity/fingerprint under advisory lock and protected completed put-away replay against payload mismatch | GR-04 |

No master gap status changed. GAP-046 and GAP-057 remain PARTIAL pending live PostgreSQL execution.


## GR-04 remediation history — GR4-14
- Transfer dispatch now applies a second conditional state predicate (`status='approved'`) in the write itself and verifies a row was transitioned before queuing stock issue. Cancellation remains conditional on `draft`/`approved`, so the competing transitions fail closed under row-lock serialization.
- Added source-contract assertions for transfer dispatch/cancel mutual exclusion and reconciliation reservation/fingerprint wiring. GAP-046 and GAP-057 remain PARTIAL pending runtime evidence.

## GR-05 consolidated remediation — GR5-01 (2026-11-25)

| Gap ID | Previous status | New status | Resolution |
|---|---|---|---|
| GAP-050 | OPEN | RESOLVED | Batch/lot and expiry foundations extended with serial-unit registry, lifecycle events, sale/return serial handling and trace history. |
| GAP-051 | OPEN | RESOLVED | FIFO cost layers, append-only consumption, transfer/return cost propagation and finance valuation journal posting delivered. |
| GAP-054 | PARTIAL | RESOLVED | GR-04 durable outbox recovery now covers warehouse receipt, inspection, put-away, picking and transfer posting; runtime verification remains separately tracked. |
| GAP-056 | OPEN | RESOLVED | FEFO allocation and expiry-aware split pick tasks delivered. |
| GAP-061 | PARTIAL | RESOLVED | Atomic FEFO reserve/release/fulfil APIs and batch-specific pick task flow delivered. |
| GAP-062 | PARTIAL | RESOLVED | Batch-aware damage, quarantine, write-off and adjustment flows delivered. |
| GAP-063 | OPEN | RESOLVED | Recall impact tracing, reservation release, serial recall and customer notification outbox delivered. |
| GAP-064 | OPEN | RESOLVED | Scheduled expiry worker, warehouse thresholds, repeat intervals and notification outbox delivered. |
| GAP-065 | OPEN | RESOLVED | POS/ecommerce batch reservations and issues plus POS return-to-origin-batch handling delivered. |

Register after GR5-01: 235 unique IDs — 96 OPEN, 98 PARTIAL, 2 DEFERRED, 39 RESOLVED (196 outstanding). GAP-066 remains OPEN pending actual PostgreSQL/runtime verification. GAP-046 and GAP-057 remain DEFERRED by user decision.


## GR-06 consolidated remediation — GR6-01 (2026-11-25)

| Gap ID | Previous status | New status | Resolution |
|---|---|---|---|
| GAP-067 | PARTIAL | RESOLVED | Supplier price effective-window overlap is serialized by advisory lock and rejects overlapping effective ranges for the same quantity tier; price-tier quote comparison is available. |
| GAP-068 | PARTIAL | RESOLVED | Threshold-based multi-level approvals require distinct approvers; PO amendments capture immutable revision snapshots and re-enter approval. |
| GAP-070 | PARTIAL | RESOLVED | Supplier returns support supplier acknowledgement, credit/debit-note references and capped partial/full settlement through an append-only idempotent settlement ledger. |
| GAP-071 | PARTIAL | RESOLVED | Expanded supplier performance reports fill rate, on-time delivery, rejection rate and purchase-price variance. |
| GAP-075 | OPEN | RESOLVED | Scheduled replenishment, bounded polling, stale-worker recovery, retry and notification outbox delivery added. |
| GAP-077 | OPEN | RESOLVED | Inter-warehouse surplus/shortage proposals can be reviewed and converted to draft warehouse transfer orders. |
| GAP-085 | OPEN | RESOLVED | Supplier quality, on-time and price-variance analytics added. |

GR-06 remaining limitations: GAP-072 (supplier portal/binary document handling), GAP-074 (forecast backtesting and advanced seasonality), GAP-076 (landed cost/contract tiers/delivery calendars), GAP-078 (further automated procurement workflow), GAP-080 (supplier outage calendar/advanced policy actions), and runtime gates GAP-073/GAP-079 remain outstanding. No runtime test is claimed as passed.


## GR-07 increment 1 — billing/refund/cash idempotency governance (2026-11-25)
- Added migration 049 for request fingerprints on bills, adjustments, refund intents and cash movements. Historical rows remain NULL and fail closed when replay validation is required.
- POS checkout idempotency now binds the key to store/warehouse/location/terminal, customer, promotion codes, lines and tenders. Same key with changed request returns `CHECKOUT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST`.
- Return/void/exchange adjustment idempotency now binds key to bill, adjustment type, reason, line quantities/dispositions and supervisor.
- Refund intents require a confirmed tender from the original bill, with matching method/currency and independent cumulative caps against original tender and adjustment. Refund replay keys are fingerprint-bound.
- Cash movement replay keys are fingerprint-bound to shift, movement type, amount, reason and actor. Legacy movement rows without fingerprints fail closed.
- Added source contract tests. No gap status changed; runtime tests and provider integration remain pending.


## GR-07 — consolidated final increment (2026-11-25)

| ID | Severity | Status | Delivered / remaining boundary | Phase |
|---|---|---|---|---|
| GR7-02 | High | PARTIAL | Added immutable tenant/store/terminal-bound held-sale snapshots and create/list/resume/void APIs; bill history and receipt reprint lookup; POS customer lookup; server-requoted quantity edits and split-cart staging/merge-back UI. | GR-07 |

- GAP-090 moved OPEN → PARTIAL: checkout/tender/stock/receipt source workflow exists; advanced exchange and runtime acceptance remain.
- GAP-100 moved OPEN → PARTIAL: quantity editing, held sales, split-cart staging/merge-back, customer lookup and receipt history delivered; split checkout and advanced customer profile management remain.
- GAP-105 moved OPEN → PARTIAL: cart/hold/customer/history workflow delivered; separate split checkout, exchange receipt and production printer integration remain.
- GAP-094 and GAP-102 remain PARTIAL: original-tender allocation and cumulative caps were delivered in GR7-01; provider adapters/retry/reconciliation/disputes remain.
- No gap was promoted to RESOLVED. PostgreSQL migration execution, RLS/concurrency, API integration, Electron build/E2E and provider callback tests remain unexecuted in this environment.

## GR-07 consolidated cash-control extension — GR7-03 (2026-11-25)

| ID | Previous status | New status | Delivered / remaining boundary |
|---|---|---|---|
| GAP-112 | OPEN | PARTIAL | Tenant-RLS-protected denomination-level shift counts (closure amount is checked against the denomination total), fingerprint-idempotent closed-source/open-target same-drawer cashier handover, bank deposit recording and unique one-time bank-reference matching delivered. Blind close, safe custody reconciliation, evidence/variance workflows and multi-drawer handover remain. |

- Migration 051: `202611250051-gr07-cash-denomination-handover-deposits.sql`.
- Added APIs: `PUT /cash/shifts/:shiftId/denomination-count`, `POST /cash/drawers/handover`, `POST /cash/bank-deposits`, `POST /cash/bank-deposits/:depositId/match`, and `GET /cash/shifts/:shiftId/z-report`.
- No PostgreSQL execution or RLS integration result is claimed; the migration and endpoints require local runtime validation.

- Reconciled retained master register after GR7-03: 194 unique gaps — 81 OPEN, 80 PARTIAL, 2 DEFERRED, 31 RESOLVED; 163 outstanding. Only GAP-112 changed status in this extension.


## GR-07 — Increment GR7-04 (2026-11-25)
- Refund confirmation now writes the matching balanced accounting journal in the same transaction. Journal entries are idempotent by `source_type='pos_refund'` and refund intent ID. The posting reverses net sales and output GST proportionally and credits cash or bank clearing according to the original tender method.
- Late provider payment captures for failed tenders or non-pending bills are recorded in a tenant-isolated reconciliation case instead of being silently accepted or lost. Review/list and MFA-protected resolution APIs record outcome, note, actor and provider reference.
- GAP-107 moved OPEN → PARTIAL: refund accounting journal delivered; customer credit-note/account balance remains.
- GAP-108 moved OPEN → PARTIAL: late-capture reconciliation delivered; scheduled expiry and complete reservation reconciliation remain.
- Validation remains source/static only until PostgreSQL, finance account mappings, fiscal periods, provider callbacks and API integration tests are run in the target environment.


## GR-07 — Increment GR7-05 (2026-11-25)
- Added configurable POS pending-payment reservation TTL (`POS_PENDING_PAYMENT_TTL_MINUTES`, default 15, bounded 1–120 minutes).
- Added a dedicated pending-payment expiry worker. Fully unpaid expired bills are cancelled through the existing transaction path, releasing stock/batch/serial reservations and marking pending tenders failed.
- Generic inventory expiry now excludes POS bill reservations; billing owns the complete bill/tender/stock transition.
- Expired partially-paid pending bills are recorded in `billing.pending_payment_recovery_cases`; tenant-isolated list and MFA-protected resolution endpoints were added.
- GAP-095 and GAP-108 remain PARTIAL. Provider automated settlement/refund recovery and customer notification are still missing.


## GR7-06 — Provider refund failure recovery (2026-11-25)
- Added authenticated provider refund failure webhook handling using raw-body HMAC verification.
- Added idempotent immutable failure event recording and strict rejection of event-ID reuse across intents or payloads.
- Added failure reason/timestamp persistence and an indexed failed-intent recovery query path. Retry semantics preserve the failed attempt and require a new intent/idempotency key.
- GAP-102 remains PARTIAL; no gaps were promoted to RESOLVED. Status counts unchanged pending runtime validation.


## GR7-07 — blind cash closure evidence
- Added explicit blind-close mode requiring denomination-level count evidence whose total exactly equals the separately submitted counted cash amount.
- Enforced shift-owner denomination entry and a single counter identity; existing supervisor approval for non-zero variance remains in force.
- Added immutable, tenant-isolated `cash.shift_closure_evidence` snapshots, inserted atomically with shift closure and surfaced in shift reports.
- Migration `202611250055-gr07-cash-blind-close-evidence.sql`.
- GAP-112 remains PARTIAL; safe custody and live database/runtime acceptance remain outstanding. No gap promoted to RESOLVED.


## GR7-07 — blind cash closure evidence
- Blind-close mode requires a cashier-owned denomination breakdown whose sum exactly matches the separately submitted cash count.
- Immutable closure evidence is inserted atomically with shift closure and is tenant-isolated; shift reports include the closure snapshot. Corrected over-escaped minor-unit validators for denomination, handover and deposit API/service paths and added positive/negative contract assertions.
- Migration `202611250055-gr07-cash-blind-close-evidence.sql`. GAP-112 remains PARTIAL; safe custody and runtime acceptance remain outstanding. No gap status changed.


## GR7-08 — exchange quote and settlement preview (2026-11-25)
- Added `POST /billing/exchanges/quote` to validate original bill/return quantities, net of prior posted adjustments, and quote replacement items through the established POS pricing/tax engine.
- Return value is allocated proportionally with integer minor-unit half-up rounding. The response shows customer due/refund/even settlement and replacement subtotal/discount/tax totals.
- The API is explicitly non-mutating: no return adjustment, replacement bill, stock movement, tender, refund or receipt is created. The legacy adjustment API now rejects exchange type rather than committing only the return leg.
- GAP-101 remains PARTIAL; atomic exchange execution and customer-facing receipt remain. No gap status changed; register counts remain 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED.
- Validation performed: TypeScript transpile syntax diagnostics passed for the changed service, route and contract test files. Semantic typecheck, Vitest, PostgreSQL migration/RLS and API runtime tests were not run.

## GR7-09 — safe custody dual-control intake (2026-11-25)
- Safe-drop cash movements now create a linked custody intake row atomically; idempotent replay returns the same intake identity.
- Added a receiver acknowledgement endpoint requiring a different user from the dropper. Acceptance requires exact amount reconciliation; rejection records the received amount and a mandatory explanation.
- Added immutable decision events, tenant-forced RLS, and Z-report safe custody details. Migration `202611250056-gr07-safe-custody-dual-control.sql`.
- GAP-112 remains PARTIAL because runtime acceptance, full deposit evidence/variance and multi-drawer handover are not complete. No statuses promoted; counts remain 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED.


## P31 / GR7-10 — atomic exchange transaction-boundary assessment (2026-11-25)
- Re-inspected the cumulative billing implementation before attempting exchange execution.
- Confirmed exchange quote is non-mutating and legacy adjustment creation rejects exchange type.
- Confirmed checkout and return-adjustment services each own independent Sequelize transactions. Sequential composition would allow one leg to commit without the other; this is explicitly rejected as unsafe.
- Defined the required refactor: transaction-aware checkout and return primitives, one shared exchange transaction, original tender settlement, linked receipt, idempotent replay and PostgreSQL concurrency/RLS/accounting tests.
- This increment is an implementation-readiness pass, not completed atomic exchange functionality. GAP-101 remains PARTIAL and no gap status changed.
- Recorded register counts unchanged: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding of 194).


## P32 / GR7-10 — transaction-composable return posting primitive (2026-11-25)
- Refactored `createAdjustment` to accept an optional caller-owned Sequelize transaction. When supplied, all adjustment approval, adjustment rows, serial returns, stock balances and stock movement writes use that transaction; the function does not commit or roll it back.
- Existing callers remain backward-compatible: without a supplied transaction, `createAdjustment` continues to create its own tenant-scoped transaction through `withTenantTransaction`.
- The exchange type remains explicitly rejected. This primitive is a prerequisite, not an atomic exchange workflow: `createCheckout` still owns its own transaction and original-tender settlement/receipt linkage are not integrated.
- No gap status changed. GAP-101 remains PARTIAL. Register counts remain 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding of 194).
- Validation is limited to source inspection and patch-level structural checks; TypeScript typecheck, Vitest, PostgreSQL rollback/concurrency/RLS tests and API runtime tests were not run in this environment.

## P33 / GR7-10 — transaction-composable checkout posting (2026-11-25)
- Refactored `createCheckout` to accept an optional caller-owned Sequelize transaction for its posting block. Bill header/lines, tenders, promotion redemptions and stock issue/reservation writes now participate in the supplied transaction.
- Existing route callers remain backward-compatible: when no transaction is supplied, checkout continues to own a tenant-scoped transaction. A supplied transaction is neither committed nor rolled back by `createCheckout`.
- Preflight store/assortment/pricing reads continue to use their established tenant-scoped read transactions; the caller-owned transaction governs the posting mutations. Higher-level exchange orchestration must establish the tenant context and share the same transaction with both posting primitives.
- No combined exchange orchestration, tender/refund settlement, exchange journal, linked receipt, or runtime atomicity proof is delivered. GAP-101 remains PARTIAL; no gap status changed.
- Register counts remain 194 unique gaps: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding).


## P34 / GR7-10 — transaction-composable refund intent creation
- `createRefundIntent` now accepts an optional caller-owned Sequelize transaction. Its refund intent, original tender validation, amount caps, cash-shift validation and idempotency replay check can participate in a higher-level transaction.
- The tenant-scoped advisory transaction lock and request fingerprint replay protection are retained. A supplied transaction is not committed or rolled back by the refund service; existing callers continue using the service-owned tenant transaction.
- This is a composable refund-intent primitive only. It does not confirm a provider refund or implement atomic exchange settlement, additional customer tender, journal/receipt linkage or outbox dispatch. GAP-101 remains PARTIAL; no gap status changed.
- Register counts remain 194 unique gaps: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding).


## P35 / GR7-10 — atomic database posting orchestrator
- Added `createAtomicExchange`, which composes the return adjustment, replacement checkout and optional pending refund intent under one tenant-scoped transaction and exchange advisory lock. Child idempotency keys are derived from the exchange key; child service fingerprint checks remain active.
- The shared transaction covers database posting mutations. A thrown error aborts the outer transaction. Pending refund intent is not a completed refund.
- No route/UI, persisted exchange aggregate, quote-to-post equivalence check, exchange-specific journal/receipt, or live PostgreSQL/RLS/rollback/concurrency proof is included. GAP-101 remains PARTIAL.
- No gap status changed. Register remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding).


## P36 / GR7-10 — exchange API route
- Added `POST /billing/exchanges` with Zod validation for return, replacement checkout and optional refund intent. The route requires adjustment, supervisor, checkout, terminal-use and refund-management permissions, enforces same-store legs and injects the authenticated user as approver.
- The route calls the P35 atomic database orchestrator. Contract coverage added for same-store validation, deterministic child idempotency keys and pending refund semantics.
- Parent exchange aggregate/fingerprint, quote-to-post equivalence, settlement reconciliation, exchange receipt and live PostgreSQL/RLS/API/rollback/concurrency validation remain outstanding. GAP-101 remains PARTIAL; counts unchanged at 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding of 194).


## GR7-10 / P38 — net exchange credit, journals and linked receipt
- Reconciled the actual P37 archive contents before proceeding: migration 057 existed but the service did not persist the exchange aggregate, and the source still rejected exchange adjustments. P38 repairs the implementation against the supplied archive.
- Added durable parent exchange idempotency and quote-to-post checks. Return adjustment, replacement checkout, exchange credit, return journal and parent aggregate now share one tenant-scoped transaction.
- Replacement checkout accepts only the net due amount as customer tender; the applied return value is recorded separately in `billing.exchange_bill_credits`. Even exchanges require no tender. Customer-refund exchanges create a pending intent for only the residual amount, allocated to a confirmed original tender.
- Finance posting now debits applied exchange credit against customer refunds payable on the replacement sale, posts the return leg to sales returns/GST reversal and customer refunds payable, and settles confirmed exchange refunds against that liability.
- Added linked exchange receipt API with original/replacement bill receipts, adjustment lines/dispositions, exchange credit, refund state and source-linked journal references. Migration 058 adds the tenant-RLS exchange credit ledger.
- GAP-101 remains PARTIAL pending PostgreSQL migration/runtime, provider settlement, full semantic build and E2E verification. No status count is promoted. Existing register count snapshots are inconsistent and are called out in P38-DELIVERY-REPORT.md.


## P39 / GR7-10 — provider callback replay integrity (2026-11-25)
- Payment confirmation now looks up the unique provider event before returning a replay result. Exact replays must match tender ID, provider reference, payload hash and event type. A changed payload/owner under the same provider event ID fails with HTTP 409 semantics.
- Refund confirmation now follows the same exact replay contract. A different event ID arriving after the tender/refund is already confirmed is not silently treated as a replay; the service returns `reconciliationRequired` for operational review. Provider code mismatches fail closed.
- Added `provider-event-contract.ts` and contract tests covering exact replay and mismatched event identity.
- No external capture/refund call is made by these callbacks. No migration is needed because the existing payment/refund event tables already enforce tenant/provider/event uniqueness.
- GAP-101 remains PARTIAL pending executed migrations, live provider callback integration, PostgreSQL/RLS/rollback/concurrency tests and end-to-end acceptance. No gap status or counts are promoted.


## P40 / GR7-10 — durable provider callback reconciliation (2026-11-25)

- Added migration 059 for tenant-isolated `billing.provider_callback_reconciliation_cases`, unique by tenant/provider/event identity, with append-only event identity and explicit open/resolved/rejected review status.
- Payment and refund callbacks that arrive with a new event identity after the underlying tender/refund is already confirmed now persist a reconciliation case before returning `reconciliationRequired`.
- Added tenant-scoped listing/filtering and recent-MFA-protected resolution endpoints. Resolution records actor, note, optional provider reference and timestamp; it does not mutate confirmed financial state or post duplicate journals.
- Added contract coverage for durable late-event disposition and controlled review outcomes.
- GAP-101 remains PARTIAL. Migration execution, semantic typecheck, Vitest, PostgreSQL/RLS/rollback/concurrency, provider integration and end-to-end acceptance remain unverified. No gap status/count is promoted.

## P41 / GR7-10 — provider settlement statement reconciliation
- Added tenant-scoped statement batches and line-level evidence with forced RLS (migration 060). Imports require recent MFA, a dedicated permission, unique line numbers and idempotency fingerprint checks.
- Provider statement credit lines are matched to confirmed tenders; debit lines to confirmed refund intents. Unique candidates are checked for exact amount and currency; unmatched, ambiguous, amount mismatch and currency mismatch outcomes remain explicit review states.
- Added statement batch retrieval and contract tests. Import/matching is read-only against financial ledgers: no tender/refund status, cash balance or journal is changed.
- Provider-specific statement fetch/CSV parsing, payout-fee/net settlement support, controlled correction posting and live database/provider/E2E acceptance remain outstanding. GAP-101 remains PARTIAL; no gap status/count is promoted.


## GR7-10 / P42 — provider statement adapters and net payout preview
- Added a strict normalized CSV adapter and Stripe balance-transaction CSV adapter. Both produce line-level preview evidence and calculate gross credits, refunds/debits, fees, fee tax and net payout in integer minor units. Stripe row net is validated against signed amount and fee; unsupported transaction types fail closed.
- Added a permission-protected preview endpoint. Preview is non-persistent and does not post journals or mutate confirmed tenders/refunds. Provider-native export fixtures, payout-to-bank verification, controlled correction posting and database/provider/E2E acceptance remain outstanding. GAP-101 remains PARTIAL; no gap status or counts promoted.

## GR7-10 / P43 — atomic provider payout-to-finance reconciliation
- Added migration 061: finance settlement batches now separate gross confirmed captures from confirmed refund debits and calculate payout as gross minus refunds, fees and fee tax. Settlement allocation constraints validate both gross payment and refund totals.
- Added a single tenant-scoped transaction for statement reconciliation. It locks the provider statement, revalidates each matched tender/refund against current confirmed source identity, amount, currency and provider reference, validates provider-reported and operator-attested bank deposit amounts against calculated net, creates/links finance settlement allocations, posts a balanced journal, and marks both settlement records reconciled atomically. Unmatched/ambiguous lines can be resolved only to a confirmed same-provider, exact-amount/currency source with recent MFA, operator note and evidence reference; immutable resolution records preserve the original statement line. Amount/currency mismatches remain blocked.
- Exact replay returns the existing finance settlement; altered payout/bank evidence fails closed. Reconciliation requires all statement lines matched and an active bank asset account distinct from cash/processor clearing.
- Bank evidence is an operator-attested account/reference/amount, not a live bank feed. Provider SDK/file retrieval, migration execution, PostgreSQL/RLS/rollback/concurrency, full typecheck, API/E2E and live bank/provider acceptance remain release gates. GAP-101 remains PARTIAL; no gap status/count is promoted.


## P44 / GR-07 — governed refund recovery (2026-11-25)
- Added tenant-isolated retry scheduling for failed refund intents. Each retry creates a fresh pending intent tied to the same original tender and adjustment; the failed attempt remains immutable. Retry timing is bounded exponential backoff (15/30/60/120/240 minutes) with a maximum of five attempts and idempotent scheduling.
- Added provider dispute case intake, duplicate provider dispute protection, constrained status transitions and append-only evidence/audit events.
- Retry scheduling and dispute management require recent MFA and dedicated permissions. They do not make external provider calls or mutate confirmed refund state.
- GAP-102 remains PARTIAL pending provider-specific execution adapters, automated worker dispatch, external dispute synchronization and runtime acceptance. No status promotion.


## P45 / GR-07 — refund provider dispatch worker (2026-11-25)
- Added a configurable provider HTTPS adapter contract using bearer credentials, request timeout, redirect rejection and provider idempotency key. Provider 2xx responses require a provider reference and mark the retry as submitted, not financially confirmed; signed provider callbacks remain authoritative for confirmation.
- Added a tenant-aware dispatch worker that promotes due jobs, claims ready jobs with `FOR UPDATE SKIP LOCKED`, leases them, dispatches outside the DB transaction and appends immutable outcomes. Expired leases and network/5xx ambiguous outcomes become `outcome_unknown` and are never automatically resent. Definitive 4xx/configuration rejections can be requeued by an MFA-protected operator action using the same provider idempotency identity.
- Corrected the dynamic tenant RLS policy SQL in migration 062 and added migration 063 for dispatch lifecycle fields, event evidence and tenant isolation.
- GAP-102 remains PARTIAL: native provider SDK-specific adapters, external dispute/chargeback synchronization and PostgreSQL/provider/E2E runtime acceptance remain. No gap status promoted.


## P46 — GR-07 register integrity audit (2026-11-25)
- Recounted the retained master register row-by-row: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. Outstanding including deferred is 163; active OPEN + PARTIAL is 161.
- Historical GR5-01 snapshot records 235 IDs and 39 RESOLVED; later GR7-03 records reconciliation to 194 IDs and 31 RESOLVED. The eight-row reduction occurred in that earlier reconciliation, not in P44/P45. P45 does not retain the missing eight row definitions or an ID-level disposition ledger.
- The conversational count of 37 is not supported by a row-level snapshot in the P45 archive. No P44/P45 phase changed a RESOLVED status. Current count remains 31 until earlier source rows are recovered and individually reconciled.
- P46 makes no gap status changes and introduces no application source or migration changes. Future transitions must include exact GAP IDs, prior/new status and evidence.


## P47 / GR-07 — provider dispute synchronization and evidence (2026-11-25)
- Added migration 064 for provider event identity/status/occurrence time on append-only dispute events, tenant-unique provider event IDs and dispute timeline indexing.
- Added authenticated MFA-protected provider snapshot synchronization with explicit status mapping and exact event replay identity. State changes must satisfy the existing dispute transition graph.
- Added evidence-reference append endpoint and dispute event timeline retrieval. Evidence references are metadata only; no binary evidence upload or provider-native evidence submission is claimed.
- Provider snapshots are supplied by an authenticated caller; native provider webhook signature verification and API polling remain outstanding. No refund/tender/journal mutation occurs.
- GAP-102 remains PARTIAL pending native provider integrations, signed event ingestion, evidence lifecycle/submission, deadline automation and runtime acceptance. No status promoted.


## GR7-11 / P48 — signed provider dispute webhooks and replay integrity
- Added a public provider dispute webhook endpoint that verifies an HMAC-SHA256 signature over the exact raw HTTP request body using a dedicated `REFUND_DISPUTE_WEBHOOK_SECRET`; signature comparison is constant-time, malformed signatures fail closed, and the endpoint is rate-limited. The webhook is mounted before authenticated billing routers and uses the existing JSON raw-body capture.
- The signed payload binds tenant, provider, provider dispute ID, provider event ID, mapped provider status and provider occurrence timestamp. The handler resolves the dispute only within the supplied tenant and provider identity, then applies the existing dispute transition graph.
- Added provider payload SHA-256 persistence and strengthened event replay checks to compare dispute identity, status, occurrence time, provider reference and payload hash. Reusing an event ID with altered content fails closed. Migration 065 adds the payload-hash evidence column.
- P48 adds signed webhook ingestion only; provider polling, native provider SDK clients, binary evidence storage/submission and deadline notification delivery remain outstanding. GAP-102 remains PARTIAL. No gap status or summary count is promoted.


## P49 — GR7-11 refund dispute deadline alert queue
- Added tenant-isolated `billing.refund_dispute_deadline_alerts` with one alert identity per dispute and threshold (`due_72h`, `due_24h`, `overdue`), plus an index for operational queue reads. Migration 066 enables and forces tenant RLS and adds read/acknowledge permissions.
- Added a tenant-aware worker (`npm run billing:refund-dispute-deadline-alert-worker`) that scans active tenants and idempotently creates alerts for open/evidence-submitted disputes whose evidence deadlines fall within 72 hours or are overdue.
- Added a permission-protected alert inbox and MFA-protected acknowledgement endpoint. Acknowledgements record operator identity, note and an append-only dispute timeline event.
- This is an in-app durable alert queue only. Email/SMS delivery, provider polling/native SDK clients, binary evidence storage/provider-native evidence submission and runtime PostgreSQL/RLS/concurrency/API/E2E acceptance remain outstanding. GAP-102 remains PARTIAL; no gap status is promoted.


### P50 / GR7-11 — dispute deadline notification outbox
- Newly created 72-hour, 24-hour and overdue refund-dispute alerts enqueue idempotent email/SMS notification records for active tenant owners and store managers with an available destination, within the same tenant transaction.
- Delivery remains delegated to the existing notification outbox infrastructure; actual provider delivery is not claimed.
- GAP-102 remains PARTIAL because provider-native polling, binary evidence storage/submission and runtime acceptance remain incomplete. No status-count changes.


### P51 / GR7-11 — email and SMS deadline notification dispatch
- Shared notification outbox worker now supports email and SMS channels with separate provider URL/API-key configuration. It only claims channels that are configured, retains row-level idempotency keys, leases, bounded retries and max-attempt handling.
- The worker's successful HTTP response records provider acceptance (`sent` in the existing outbox state model); it is not evidence of final recipient delivery.
- Deadline alert service reports the actual count of newly inserted outbox notification rows. No duplicate notification row is created for an existing idempotency key.
- GAP-102 remains PARTIAL. Provider-native dispute polling, evidence storage/submission and runtime acceptance are still outstanding. No status-count changes.

### P52 / GR7-11 — provider polling and evidence storage
- Added a configurable provider dispute polling worker using the existing tenant-scoped idempotent snapshot service.
- Added a secure evidence-storage gateway adapter and authenticated, MFA-protected upload endpoint for PDF/JPEG/PNG evidence up to 640 KiB. File signatures and SHA-256 are validated; metadata is append-only and tenant isolated.
- GAP-102 remains PARTIAL pending native provider adapter verification, deployed storage gateway acceptance, provider-native evidence submission and full runtime/E2E validation. No status-count changes.


### P53 / GR7-11 — provider evidence submission orchestration
- Added `POST /billing/refund-disputes/:disputeId/evidence/submit` and a read endpoint for submission history. The service fingerprints the exact evidence set, obtains short-lived HTTPS download URLs from the configured storage gateway, and sends a normalized submission request using a stable provider idempotency key.
- Provider acceptance is persisted with the provider submission ID and moves an open dispute to `evidence_submitted`; definitive rejection is `failed`; timeouts/5xx/ambiguous results are `outcome_unknown` and require provider reconciliation rather than blind resend.
- Added tenant-forced RLS for submission records and append-only submission events. GAP-102 remains PARTIAL pending provider-specific API certification and deployed runtime acceptance. No status-count changes.


### P54 / GR7-11 — evidence submission outcome reconciliation
- Added provider status lookup for ambiguous and in-progress evidence submissions.
- Provider acceptance/rejection/pending/not-found results are recorded as append-only events; identity mismatch fails closed.
- Reconciliation never blindly resends evidence and does not modify financial records.
- GAP-102 remains PARTIAL pending provider certification and runtime acceptance. No status-count changes.

## P55 — GR7-11 notification delivery callback completion (2026-11-25)

- Extended notification delivery callbacks from email-only to both email and SMS channels, with channel-specific HMAC secrets and signature headers.
- Signed canonical payload now binds channel, provider event ID, outbox ID, delivery status, event timestamp and provider message ID.
- Added immutable callback payload hashes. Replayed event IDs are accepted only when the original channel, outbox, status and payload hash match; conflicting reuse returns HTTP 409.
- Callback processing locks and verifies the target outbox row and channel before applying the delivery result. Older provider events are retained as evidence but cannot overwrite a newer delivery state.
- Added migration 071 and contract tests for channel separation, HMAC verification, tamper rejection and payload identity.
- GAP-102 remains PARTIAL. Provider-native SDK/contract certification, deployed provider/storage acceptance, refund dispatch certification and PostgreSQL/RLS/concurrency/API/E2E runtime acceptance are still outstanding. No status promotion.
- Register snapshot remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding (161 active OPEN + PARTIAL).

## P56 — GR7-11 ambiguous refund dispatch reconciliation (2026-11-25)

- Added an optional provider `statusEndpoint` to the existing generic refund adapter configuration. It is a read-only GET endpoint; the adapter supplies the original provider idempotency key and refund intent ID.
- Added `reconcileRefundRetryJob` and the MFA-protected `POST /api/billing/refund-retries/:jobId/reconcile` endpoint using the existing `billing.refund.retry` permission.
- Reconciliation is permitted only for `outcome_unknown` jobs whose linked refund intent remains pending. Provider results map to `submitted` (accepted), `dispatch_failed` (definitively rejected), or remain `outcome_unknown` (processing/not_found).
- Provider acceptance only means submitted for processing; it does not confirm settlement or mutate refund intent financial status. A later authenticated provider confirmation remains required.
- The status lookup never reissues the POST refund instruction. Provider lookup errors are recorded as append-only dispatch events and remain ambiguous.
- Added provider adapter contract tests and environment configuration examples.
- GAP-102 remains PARTIAL pending native provider SDK/contract certification, provider callback integration and PostgreSQL/RLS/concurrency/API/E2E runtime acceptance.
- Register snapshot remains 194 unique gaps: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding (161 active OPEN + PARTIAL).


## P57 — GR7-11 refund callback and retry-job integration (2026-11-25)

- Authenticated provider refund confirmation and failure callbacks now synchronize the linked `billing.refund_retry_jobs` row in the same tenant transaction as the refund-intent state change. Confirmation maps eligible jobs to `submitted`; definitive failure maps eligible jobs to `dispatch_failed`, persists provider reference/error detail, and clears any active lease.
- Retry-dispatch callback events are appended to the existing append-only `billing.refund_retry_dispatch_events` history. Callback event identity is retained in event detail so exact callback replays do not append duplicate retry-history events.
- Exact provider callback replays also run the retry-job synchronization path, allowing a previously processed callback to repair a job that predates P57. Conflicting provider event reuse remains rejected by the existing provider-event identity checks.
- A late callback does not reopen a cancelled retry job. Refund financial confirmation and journal posting remain controlled by the existing authenticated confirmation callback transaction.
- Added contract coverage for confirmation/failure status mapping and cancelled-job protection. No migration was required.
- GAP-102 remains PARTIAL pending provider-specific SDK/contract certification, deployed provider/storage acceptance, and PostgreSQL/RLS/concurrency/API/E2E runtime acceptance.
- Register snapshot remains 194 unique gap IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding (161 active OPEN + PARTIAL).


## P58 — GR7-11 refund retry lifecycle consistency (2026-11-25)

- Requeue now requires both `dispatch_failed` job status and a linked child refund intent still in `pending`; the service re-reads that intent under row lock before updating the job.
- Worker claim processing cancels ready retry jobs whose child refund intent is no longer pending and records `retry_cancelled_non_pending_intent` in append-only dispatch history. The dispatch claim query requires a pending child intent.
- Added contract tests for eligible and ineligible requeue states.
- GAP-102 remains PARTIAL. PostgreSQL/RLS/locking and provider/API E2E acceptance were not executed; no status/count promotion.
- Register snapshot remains 194 unique gap IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding (161 active OPEN + PARTIAL).


## P59 — GR7-11 refund recovery reconciliation hardening (2026-11-25)

- Reconciliation finalization now locks the linked refund intent first and the retry job second, matching the authenticated callback lock order. Both states are rechecked after the external provider lookup; a refund that is no longer pending or a retry job that is no longer `outcome_unknown` cannot be overwritten by a stale provider snapshot.
- A provider status response whose non-empty provider reference conflicts with the reference already recorded on the retry job or refund intent is not applied. The job remains `outcome_unknown`, a `provider_reference_conflict` append-only event is recorded, and the response indicates that manual review is required.
- Authenticated refund callbacks also fail closed on conflicting non-empty provider references rather than replacing existing evidence.
- Added a shared provider-reference conflict contract and unit coverage for absent, matching and conflicting references. No schema migration was required.
- GAP-102 remains PARTIAL. Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox and full API E2E acceptance were not executed in this environment; no status/count promotion.
- Register snapshot remains 194 unique gap IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding (161 active OPEN + PARTIAL).


## P60 — GR-07 closure assessment (2026-11-25)

- Audited all rows explicitly assigned to GR-07 in the master register. Nine rows remain PARTIAL: GAP-090, GAP-094, GAP-095, GAP-100, GAP-102, GAP-105, GAP-107, GAP-108 and GAP-112.
- Recounted the full register by unique gap ID: 194 total — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding including deferred.
- GAP-102's P44–P59 source increments are not provider certification or deployed runtime acceptance. Named provider contract/sandbox validation, storage gateway deployment, PostgreSQL/RLS/rollback/concurrency and API/E2E evidence remain required.
- No gap status or count changed. GR-07 remains open.
- P60 is a source/documentation audit; application tests, database tests, provider sandbox and API/E2E were not run.


## P61 — GR-07 GAP-090 exchange integrity and settlement recovery (2026-11-25)

- Atomic exchange posting now verifies that exactly one exchange-credit ledger row was linked to the new exchange aggregate and that its amount, currency and exchange ID match the server-calculated values. A missing or mismatched row fails inside the transaction, rolling back the composed exchange.
- Exchange receipt now exposes replacement tender status, open payment reconciliation cases, refund retry jobs and provider-reference conflict evidence, with a read-only derived settlement status.
- Added contract coverage for even, customer-due and customer-refund exchanges, pending/confirmed/failed/ambiguous outcomes, and credit-linkage mismatch.
- No provider settlement call was added; the receipt projection is not proof of external settlement. GAP-090 remains PARTIAL pending PostgreSQL/RLS/rollback/concurrency and provider/API E2E acceptance.
- Register snapshot remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. No status/count promotion.


## P62 — GR-07 GAP-094 partially paid pending-bill recovery (2026-11-25)

- Implemented an MFA- and permission-protected resume action for partially paid pending POS bills after reservation expiry.
- Eligibility checks require matching confirmed-tender-plus-exchange-credit paid totals, no open provider payment reconciliation case, positive remaining balance, and a fully expired active reservation set.
- Expired stock, batch and serial reservations are released and all bill lines are re-reserved within one tenant transaction. The recovery case is resolved only after renewal succeeds.
- Bill/payment state is not fabricated or posted; remaining tender confirmations continue through the existing payment adapter flow.
- GAP-094 remains PARTIAL. Register snapshot: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P63 — GR-07 GAP-102 refund callback reference integrity (2026-11-25)

- Authenticated refund confirmation and failure callbacks now lock the refund intent's existing provider reference and reject conflicting non-empty callback references before mutating event, intent, journal or retry-job state.
- Callback persistence uses `COALESCE` so a callback without a provider reference cannot erase previously recorded provider evidence.
- Added contract coverage for absent incoming references preserving an existing reference. No migration required.
- GAP-102 remains PARTIAL pending provider-specific certification, deployed provider/storage integration and PostgreSQL/RLS/rollback/concurrency/API/E2E runtime acceptance.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL). No status promotion.


## P64 — GR-07 GAP-102 retry-worker provider-reference integrity (2026-11-25)

- Asynchronous retry dispatch completion now locks the child refund intent first and retry job second, matching callback and reconciliation lock ordering.
- A worker response carrying a non-empty provider reference that conflicts with either the retry job or child refund intent is not applied as a successful/failed dispatch result. The job is moved to `outcome_unknown`, the lease is cleared, existing provider references are preserved, and an append-only `provider_reference_conflict` event records the manual-review requirement.
- A worker response without a provider reference now preserves any previously bound retry-job reference using `COALESCE`; stale worker results continue to be recorded as superseded without overwriting state.
- Added contract coverage for conflicts against both authoritative reference locations. No migration required.
- GAP-102 remains PARTIAL. Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox and live API/E2E acceptance were not run; no status/count promotion.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL).


## P65 — GR-07 GAP-102 final refund dispatch authorization (2026-11-25)

- Added a final transactionally locked dispatch gate immediately before each provider refund request. It locks the child refund intent first and retry job second, matching callback/reconciliation lock ordering.
- A provider request is permitted only when the retry job is still `dispatching`, the child refund intent remains `pending`, and the dispatch lease is still live.
- If the child intent became terminal while a claimed job was waiting to dispatch, the worker cancels the job, clears its lease, records an append-only `dispatch_cancelled_terminal` event, and suppresses the provider call. Other stale/non-authorized claims are recorded as `dispatch_suppressed_stale`.
- Added pure contract coverage for all authorization conditions. No migration required.
- This narrows the claim-to-send race but cannot hold a database lock across a provider network request; provider idempotency and authenticated callbacks remain necessary for races after the final gate.
- GAP-102 remains PARTIAL. Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox and live API/E2E acceptance were not run; no status/count promotion.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL).


## P66 — GR-07 GAP-102 provider reconciliation convergence (2026-11-25)

- Centralized read-only provider reconciliation status mapping in the refund recovery contract: `accepted` maps to retry-job `submitted`, `rejected` maps to `dispatch_failed`, and `processing` / `not_found` remain `outcome_unknown`. None of these lookup outcomes confirms the financial refund; only the authenticated refund callback can confirm and post the refund journal.
- Centralized the final snapshot-application predicate: the retry job must still be `outcome_unknown` and the child refund intent must still be `pending` after the external lookup. A stale snapshot is rejected when either state changes.
- Retained the post-lookup provider-reference conflict check and manual-review evidence path. No provider request is resent and no database migration was required.
- Added contract coverage for all provider statuses and state-change rejection.
- GAP-102 remains PARTIAL. Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox and live API/E2E acceptance were not run; no status/count promotion.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL).


## P67 — GR-07 GAP-102 bounded provider dispatch attempts (2026-11-25)

- Enforced the existing persisted `dispatch_attempts` ceiling (10) as a workflow invariant, not only a database column bound. The worker now excludes exhausted jobs from claims and cancels any exhausted `ready` job with a durable append-only `dispatch_attempt_limit_reached` event.
- Operator requeue now rejects jobs whose dispatch-attempt counter has reached the ceiling, preventing a manual action from returning an exhausted job to the worker queue.
- Added a shared contract and test coverage for the allowed claim range and invalid counters. No schema migration required; existing `dispatch_attempts` column and 0–10 check constraint are reused.
- The limit is a provider-dispatch safety ceiling; exhaustion does not imply refund failure or provider rejection. The refund intent remains unchanged and requires operator/provider reconciliation.
- GAP-102 remains PARTIAL. Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox and live API/E2E acceptance were not run; no status/count promotion.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL).


## P68 — GR-07 GAP-102 refund retry operator recovery visibility (2026-11-25)

- Extended the existing tenant-scoped refund retry list API with dispatch attempt count, maximum and remaining attempts, exhaustion flag, last dispatch error, provider reference, lease/dispatched timestamps, child refund-intent status, provider/amount/currency context, and latest append-only dispatch event type/time.
- Added a shared informational recovery-action projection distinguishing scheduled, dispatching, ambiguous, definitive failure, exhausted pending and terminal states. Ambiguous outcomes direct operators to provider reconciliation; exhausted pending refunds require manual recovery. The projection never triggers a resend, requeue, refund confirmation or refund failure.
- Reused existing persisted columns and the existing `occurred_at` event timestamp; no schema migration or new mutation endpoint was added. Existing tenant scope and MFA/permission-protected mutation routes remain unchanged.
- TypeScript syntax checks PASS; runtime projection probe PASS (9/9); static schema/integration checks PASS. Vitest, PostgreSQL/RLS/query execution, API integration, concurrency and provider sandbox/E2E were not run.
- GAP-102 remains PARTIAL pending deployed runtime acceptance and provider-specific certification.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL). No status/count promotion.


## P69 — GR-07 GAP-102 refund retry event history (2026-11-26)
- Added tenant-scoped `GET /billing/refund-retries/:jobId/events`, requiring the existing `billing.refund.retry` permission and a valid job UUID.
- The read path confirms tenant ownership through the job and child refund-intent join, then returns at most 200 latest events ordered chronologically.
- Safe event projections expose event type/category/summary, occurrence time, HTTP status and provider reference, including authenticated callback outcomes. Raw event detail is excluded to avoid leaking provider response text, exception details or operator notes. Unknown event types are rendered generically.
- Existing append-only trigger and forced tenant RLS are reused; no migration or write path was introduced. Provider acceptance is not represented as financial confirmation.
- Node TypeScript syntax checks PASS; runtime projection assertions PASS; static route/query/privacy checks PASS. Vitest, PostgreSQL/RLS execution, API integration, concurrency and provider sandbox/E2E were not run.
- GAP-102 remains PARTIAL; no gap status or register count changed.


## P70 — GR-07 GAP-102 refund retry admin workspace (2026-11-26)
- Added a Superadmin `Refund retries` tab backed by the existing tenant-scoped refund retry list API, with status filtering and dispatch-attempt/max/remaining/exhaustion/recovery guidance.
- Added a per-job history panel using the P69 event-history API, displaying only safe event summary/type/category, occurrence time, HTTP status and provider reference.
- The UI is read-only; it does not add dispatch, requeue, reconciliation or financial refund mutation controls. Tenant isolation and `billing.refund.retry` permission remain enforced by the API.
- JSX/TypeScript transpilation syntax check and static UI/API integration assertions PASS. Superadmin production build/typecheck, browser/API integration, PostgreSQL/RLS/permission acceptance, concurrency and E2E were NOT RUN because dependencies/runtime were unavailable.
- GAP-102 remains PARTIAL; no status/count promotion. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P71 — GR-07 GAP-102 controlled refund retry operator actions (2026-11-26)

- Superadmin now exposes `Requeue` only when the API recovery projection says `review_dispatch_failure`, and `Reconcile` only when it says `reconcile_provider_outcome`. Both actions require an operator note and explicit browser confirmation.
- Requeue reuses the existing recent-MFA and `billing.refund.retry` protected endpoint. Its service requires a definitive `dispatch_failed` retry job, a still-pending child refund intent, and dispatch attempts below the persisted 10-attempt ceiling; it returns the job to `ready` for normal worker processing rather than directly calling the provider.
- Reconciliation reuses the existing recent-MFA and permission-protected endpoint and performs a read-only provider status lookup. The service rechecks both records after the external lookup, retains provider-reference conflict evidence, and does not confirm or post a financial refund.
- UI refreshes retry-job state after a successful action. Tenant ID remains server-derived; no new API endpoint or database migration was introduced.
- GAP-102 remains PARTIAL. Full Superadmin dependency-backed build/typecheck, Vitest, browser/API, PostgreSQL/RLS/concurrency and provider sandbox/E2E acceptance remain outstanding.
- Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163 (161 active OPEN + PARTIAL). No status promotion.


## P72 — GR-07 GAP-102 refund retry operator outcome handling (2026-11-26)
- Added a focused Superadmin UI contract for safe operator-facing error and result messages covering attempt exhaustion, stale requeue state, terminal child refund state, reconciliation races, provider unavailability and provider-reference conflicts.
- Provider `accepted` / retry `submitted` remains distinct from authenticated financial refund confirmation. `processing` and `not_found` remain ambiguous and the UI explicitly advises against requeue.
- The action flow refreshes retry state after success/failure and loads the latest event history after success; the selected job remains available even if the active status filter excludes it.
- Syntax and Node built-in contract tests PASS (8/8); dependency-backed build, backend Vitest and live PostgreSQL/provider/browser E2E were not run. GAP-102 remains PARTIAL.
- Register unchanged: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## P73 — GR-07 GAP-102 refund provider adapter configuration hardening (2026-11-26)
- Provider configuration now rejects reserved prototype-sensitive provider keys, non-plain entries and unknown fields; parsed configuration uses a null-prototype map.
- Dispatch and status endpoints are normalized and validated: HTTPS is required remotely, HTTP is limited to explicit loopback hosts, and URL credentials/fragments are rejected.
- Timeout must be a numeric integer within 1,000–60,000 ms; bearer token must be trimmed and 16–4,096 characters.
- Worker startup emits a structured, secret-safe provider configuration summary and warns when no provider adapters are configured.
- Runtime contract probe PASS (9/9); static integration/privacy assertions PASS (15/15); TypeScript syntax checks PASS. Vitest, dependency-backed build, PostgreSQL/RLS, worker runtime and provider sandbox/E2E were not run.
- GAP-102 remains PARTIAL. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163. No status promotion.


## P74 — Refund provider adapter response conformance
- Added a shared bounded JSON response reader (8 KiB) for dispatch and read-only status reconciliation. It requires JSON media types, strict UTF-8 and a plain JSON object; malformed, primitive, array and oversized responses fail closed.
- Enforced provider-reference shape and 180-character maximum consistently. Accepted dispatch/status responses cannot be accepted without a usable reference; values are rejected rather than truncated.
- Validated dispatch request identifiers, positive integer minor-unit amount and uppercase three-letter currency before making a provider call. Non-2xx dispatch bodies are cancelled/ignored and never retained as raw provider error payloads.
- TypeScript syntax checks PASS; direct runtime probes PASS (8/8). Vitest, dependency-backed typecheck/build, PostgreSQL/RLS/rollback/concurrency, live worker/API, provider sandbox/native SDK and E2E acceptance were not run.
- GAP-102 remains PARTIAL. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; no status/count promotion.


## P75 — Refund provider capability and status conformance
- Added validated provider capability profiles for dispatch and status lookup, including strict provider-code, capability and status-alias validation.
- Added explicit provider status alias normalization for accepted, rejected, processing and not-found. Unknown/future and non-string statuses remain `unknown`; no implicit success or rejection inference is allowed.
- Shared refund-intent/idempotency identity validation across dispatch and read-only reconciliation. The exact same idempotency key is sent in the dispatch header and used for status lookup.
- Added deterministic fixtures for all canonical outcomes, aliases, unknown statuses, malformed profiles, duplicate normalized aliases and invalid idempotency identities.
- TypeScript syntax checks and strict standalone TypeScript compile PASS; direct runtime contract probes PASS (12/12). Vitest, PostgreSQL/RLS/rollback/concurrency, provider sandbox/native SDK and deployed API/E2E acceptance were not run.
- GAP-102 remains PARTIAL. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163. No status/count promotion.


## P76 — GR-07 GAP-102 provider-specific capability routing (2026-11-26)
- Added provider-specific dispatch/status-lookup capability flags and status aliases to refund provider configuration. Each validated profile is bound to its configured provider code.
- Enforced capability and provider-code checks at dispatch/reconciliation boundaries before network access. Reconciliation now uses the selected provider's alias map; unknown statuses remain unknown.
- Added endpoint requirements by capability, including support for status-only providers without dispatch endpoints.
- Strict standalone TypeScript compile PASS; TypeScript syntax checks PASS; compiled adapter runtime probes PASS (10/10). Vitest, PostgreSQL/RLS/concurrency, provider sandbox/native SDK and E2E acceptance were not run.
- GAP-102 remains PARTIAL. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163. No status/count promotion.


## P77 — GR-07 GAP-102 provider HTTP outcome safety and conformance harness (2026-11-26)
- Found and corrected an unsafe classification boundary: the worker previously treated every non-2xx response below HTTP 500 as a definitive dispatch failure. HTTP 408, 409, 425 and 429 can represent timeout, prior idempotent processing/conflict, early-data rejection or throttling where a generic adapter cannot prove the refund was not processed.
- Added a three-way adapter result (`accepted`, `rejected`, `unknown`). HTTP 2xx is accepted only with a valid provider reference; 408/409/425/429 and all 5xx/other unclassified statuses remain unknown; only other 4xx are treated as definitive rejection. The worker now maps `unknown` to `outcome_unknown`, requiring read-only provider reconciliation before any requeue.
- Dispatch now validates provider code and rejects control characters/invalid original provider references before network access.
- Added a dependency-free Node/TypeScript conformance probe runnable through `npm run test:refund-provider-contract`; it compiles the real adapter and lifecycle contracts and executes 84 assertions covering provider capability combinations, idempotency propagation, response validation, HTTP classification, status aliases, callback/retry lifecycle, retry authorization, attempt ceiling and operator recovery projections.
- Validation: conformance probe 84/84 PASS; strict standalone TypeScript compile PASS for adapter/conformance/recovery/event contracts; TypeScript syntax checks PASS for adapter, worker and Vitest suite; repository documentation check PASS (109 Markdown files).
- Not run: Vitest/full dependency-backed API build, PostgreSQL/RLS/rollback/concurrency, live worker/API, named provider SDK/sandbox, deployed callback delivery and end-to-end refund acceptance.
- GAP-102 remains PARTIAL because no named provider or credentials were supplied and deployed database/provider acceptance gates cannot be executed in this workspace. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163. No status promotion.

## P78 — GR-07 GAP-102 dispute evidence storage response hardening (2026-11-26)
- Added a streamed bounded JSON-object reader for storage gateway responses, enforcing media type and a 16 KiB byte ceiling even when content-length is absent, malformed or inaccurate; invalid UTF-8/JSON, arrays and primitives fail closed.
- Evidence upload now validates exact tenant/dispute object-key scope, rejects dot/traversal and encoded path separators, and requires exact SHA-256 and safe-integer byte-size equality before persisting evidence metadata.
- Presigned download URL responses now use an 8 KiB bounded reader and require HTTPS, exact configured storage origin (including port), no URL credentials or fragment, and the existing short expiry window.
- Dependency-free runtime probe PASS (15/15); strict standalone TypeScript compile for the pure contract PASS; changed TypeScript transpilation syntax checks PASS. Vitest/full API build, PostgreSQL/RLS/rollback/concurrency, live storage gateway, provider integration and E2E were not run.
- GAP-102 remains PARTIAL pending live storage/provider certification and deployed PostgreSQL/API/E2E acceptance. Register counts unchanged: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P79 — GR-07 GAP-102 provider evidence-submission adapter hardening (2026-11-26)
- Added strict provider-specific evidence submission adapter configuration, bounded tokens, HTTPS/loopback rules, safe provider maps, explicit status aliases and unknown-status handling.
- Replaced unbounded provider submission/reconciliation response reads with the shared streamed bounded JSON-object parser (16 KiB submission, 8 KiB status lookup). Evidence is marked submitted only for explicit normalized provider acceptance plus a valid submission ID.
- Pending outcomes are persisted as `provider_processing`; rejected outcomes are definitive `failed`; malformed, missing, future and ambiguous outcomes remain `outcome_unknown`. HTTP 408/409/425/429, 5xx and redirects do not authorize a resend. Reconciliation 404 remains non-terminal.
- Added provider submission ID validation, safe reason sanitization, provider-processing reconciliation gating and a 10-attempt ceiling for definitive failed submissions.
- Dependency-free evidence submission probe PASS (22/22); existing storage probe PASS (15/15); strict standalone TypeScript compile and syntax checks PASS. Vitest, PostgreSQL/RLS/rollback/concurrency, live provider/storage and E2E acceptance were not run.
- GAP-102 remains PARTIAL. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; no status/count promotion.

## P80 — GR-07 GAP-102 local provider HTTP integration harness (2026-11-26)
- Extracted evidence-submission and read-only provider lookup HTTP transport into a pure client module. Database transactions, tenant scope, attempt counters, status transitions and append-only events remain in the service.
- Added a dependency-free local HTTP mock harness that compiles and calls the real refund adapter, evidence provider client, bounded storage response reader and provider status contracts. It exercises dispatch accepted/rejected/ambiguous responses, stable idempotency, reconciliation aliases, evidence accepted/pending/rejected/unknown/conflict/malformed outcomes, provider submission identity mismatch, storage response bounds and tenant object-key validation.
- Local HTTP integration probe PASS (61/61); refund provider conformance probe PASS (84); evidence submission contract probe PASS (33); evidence storage contract probe PASS (15); strict standalone TypeScript compile and changed-file syntax checks PASS.
- Vitest/full API build, PostgreSQL forced-RLS/rollback/concurrency, live provider/native SDK/sandbox, deployed storage gateway, webhook delivery and E2E refund/dispute acceptance were not run.
- GAP-102 remains PARTIAL. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; outstanding 163. No status/count promotion.


## P81 — GR-07 GAP-102 PostgreSQL acceptance harness (2026-11-26)
- Added an isolated disposable PostgreSQL 16/PostGIS compose profile with a dedicated non-superuser, non-`BYPASSRLS` application role; migrations run separately using the migration/admin connection.
- Added a repeatable migration command and a database integration suite for forced tenant RLS across refund retry/dispute/evidence lifecycle tables, cross-tenant read/write isolation, tenant-composite dispute references, append-only evidence submission events, transaction rollback, concurrent same-fingerprint idempotency and the persisted 10-attempt evidence submission constraint.
- Test setup refuses superuser/BYPASSRLS connections so RLS assertions cannot silently pass under a privileged role. Fixtures use unique IDs in the disposable database; append-only event history is not deleted for cleanup.
- Static/syntax validation is performed in this environment. The live PostgreSQL suite was NOT run because Docker/PostgreSQL and API dependencies are unavailable here. The documented compose procedure must be executed to establish runtime database acceptance.
- GAP-102 remains PARTIAL. No gap status/count promotion; register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## P82 — GR-07 GAP-102 dispute operator workspace and permission completion (2026-11-26)
- Added Superadmin dispute operations for registration, filtering, status transitions, verified provider snapshot synchronization, deadline-alert acknowledgement, secure evidence upload, provider evidence submission/reconciliation and append-only event history.
- Added tenant/dispute/evidence-bound evidence metadata listing and short-lived download URL endpoints. Download lookup requires all three IDs in the active tenant scope and never returns raw object keys.
- Added migration 071 granting the existing GR-07 refund retry, dispute, sync, evidence and deadline permissions to `tenant-owner`; corrected binary upload to require its dedicated `.evidence.upload` permission.
- UI contract tests PASS (3/3); static integration/security assertions PASS (14/14); changed source syntax/transpilation PASS. Vite build/typecheck, PostgreSQL/RLS, live storage, browser/provider sandbox and E2E remain deferred to the user's final local validation cycle.
- GAP-102 remains PARTIAL pending those deferred acceptance gates. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; no status/count promotion.

## P83 — GR-07 GAP-102 evidence submission lifecycle history (2026-11-26)
- Added tenant/dispute/submission-scoped event-history API using the existing evidence submission read permission and tenant RLS. Response uses a fixed safe projection, bounded operator notes, provider reference and timestamp; raw provider payloads, tokens, storage object keys and internal exceptions are excluded.
- Added bounded pagination and chronological event pages. Superadmin now displays the latest submission timeline, supports selecting each submission and loading older events, and refreshes history after actions.
- Added append-only events for controlled retry starts, pre-dispatch preparation failures, reconciliation starts and reconciliation failures. Unknown provider status is recorded as ambiguous, not not-found.
- Fixed pre-dispatch evidence preparation failures to become retryable `failed` submissions because provider dispatch has not begun; failures after dispatch begins remain `outcome_unknown`. Provider lookup errors preserve the current state and add a reconciliation-failed event.
- Added migration `202611260072-gr07-evidence-submission-event-history.sql` to extend allowed append-only event types and index history access.
- Evidence history probe PASS (20); submission contract PASS (33); storage contract PASS (15); refund provider conformance PASS (84); local provider HTTP integration PASS (61); Superadmin UI contract tests PASS (4/4); strict standalone history contract compile and changed-source transpilation PASS.
- Full dependency-backed build/Vitest, migration execution, PostgreSQL/RLS/rollback/concurrency, live storage, named provider sandbox/native SDK, browser/webhook and financial E2E remain low-priority final local/deployed validation as requested. GAP-102 remains PARTIAL; register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. No status/count promotion.


## GR-07 — P98 Late-capture refund recovery and historical finance reconciliation
- Added the controlled finance backfill worker for missing historical `late_capture_refund_liability` journal entries, dated on the source obligation date and serialized by transaction-scoped advisory lock. It does not modify existing journals or create settlement entries.
- Added provider read-only status polling for submitted/unknown dispatches and append-only reconciliation snapshots. Lookup outcomes remain evidence only; signed callbacks remain authoritative for terminal outcomes.
- Runtime database, finance fiscal-period, provider sandbox and full E2E acceptance remain deferred. GAP-108 remains PARTIAL; global gap counts unchanged.


## P99 — GR-07 controlled late-capture refund retry — 2026-11-26
- Definitive failed/rejected dispatches can be retried by an operator with recent MFA and explicit permission. Each retry requires a reason and creates immutable audit evidence plus a fresh provider idempotency key. Unknown outcomes cannot be retried.
- Maximum ten total attempts; provider acceptance remains unconfirmed until a signed callback. GAP-108 remains PARTIAL; no status promotion pending deployed runtime acceptance.

## P100 — GR-07 customer refund status convergence — 2026-11-26
- Extended the authenticated customer refund-history API to include late-capture refund obligations alongside standard POS refunds. Ownership is still derived from the signed-in tenant customer record and bill customer reference.
- Customer history now exposes late-capture provider reference, dispatch attempt count, confirmed/failed timestamps and a chronological activity timeline assembled from append-only dispatch and operator retry evidence.
- Updated the customer mobile Orders screen to distinguish payment-capture refunds from standard returns and display provider reference, attempt count and refund activity. This is status visibility only; customers cannot initiate or retry provider refunds.
- Added source verification for authentication, tenant/customer ownership, union pagination, timeline evidence and signed-callback authority. PostgreSQL/RLS and mobile runtime acceptance remain deferred. GAP-108 remains PARTIAL; no global gap status promotion.


## P102 — GR-07 notification delivery operations (2026-11-26)
- Added append-only per-attempt delivery evidence, forced tenant RLS and dead-letter state after the configured bounded retry policy. Worker records successful/failed/dead-letter outcomes transactionally with outbox state and preserves the same provider idempotency key across lease recovery.
- Added permission-gated platform tenant delivery status endpoint and Superadmin read-only delivery history. Destination and message payload are excluded.
- GAP-108 remains PARTIAL pending PostgreSQL/RLS/concurrency and actual email/SMS provider delivery acceptance. No global gap status promotion; counts unchanged.

## P107 — GR-07 notification lifecycle convergence — 2026-11-26
- Linked parent and fallback delivery history for Superadmin operations and exposed sanitized notification activity to the authenticated customer mobile timeline.
- Added age-bounded `outcome_unknown` marking for provider-accepted notifications without signed callbacks. The worker is evidence-only and never resends; signed provider callbacks remain the only authority for delivery outcomes.
- Deterministic fallback child idempotency, event replay protection, tenant isolation and immediate pre-dispatch contact/policy validation are retained. GAP-108 remains PARTIAL pending final local runtime/provider/E2E acceptance.

## P108 — 2026-11-26 — GR-07 notification lifecycle aggregation
- Added deterministic lifecycle projection for primary/fallback notification chains and tenant-level Superadmin attention summary. Contract and source integration probes pass; no global status promotion. GAP-108 remains PARTIAL.

### P109 history — notification delivery SLA monitoring and alerting (2026-11-26)
- Added tenant-scoped delivery SLA metrics, fallback effectiveness reporting and Superadmin visibility for the notification operational health summary.
- Added immutable, tenant-RLS protected alert events with time-bucket deduplication for aged pending, unknown provider outcomes, provider failure spikes and fallback failure spikes. Alert worker is evidence-only and never dispatches or retries.
- Contract 7/7 and source integration 13/13 pass. PostgreSQL/RLS, scheduled worker execution, concurrency, provider sandbox and full E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P110 history — notification alert acknowledgement and resolution workflow (2026-11-26)
- Added tenant-RLS protected alert workflow records and append-only event history; existing P109 alerts are backfilled and future alert events automatically open workflows.
- Added recent-MFA protected Superadmin acknowledgement/assignment and resolution with mandatory operator notes, plus per-tenant bounded escalation policy and row-locking escalation worker.
- Escalation updates the operator queue only; no customer notification is sent and no delivery retry is initiated. Source/contract verification only; PostgreSQL/RLS, concurrent scheduler and complete E2E acceptance remain deferred. GAP-108 remains PARTIAL; global counts unchanged (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


### P112 history — notification alert on-call coverage management (2026-11-26)
- Added tenant-RLS protected, time-bounded primary/backup operator schedules with IANA timezone metadata, schedule conflict rejection, and append-only schedule audit history.
- Added recent-MFA and permission-gated Superadmin schedule management and explicit alert handover to the active scheduled operator. Both primary and backup must be active members of the configured team role with notification delivery management permission.
- Escalation worker now prefers eligible scheduled primary, then backup, then existing severity routing; existing alert owners are preserved.
- Contract 11/11 and source integration 16/16 PASS; changed-source transpilation 3/3 PASS. PostgreSQL/RLS/concurrency/DST/browser and live worker acceptance deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P113 — 2026-11-26 — GR-07 notification on-call coverage health
- Added operational reconciliation for upcoming coverage gaps, unassigned alerts without eligible on-call operators, alert ownership surviving shift expiry and overlapping shifts; durable tenant-scoped findings and append-only opened/refreshed/resolved events.
- Added read-only Superadmin coverage health and active-shift workload visibility. The worker does not dispatch/retry customer messages or change alert ownership. Source contract 9/9 and integration 14/14 PASS; PostgreSQL/RLS/concurrency/DST/browser/E2E remain deferred. GAP-108 remains PARTIAL; no global count/status promotion.


## P114 — 2026-11-26 — GR-07 notification on-call automatic shift handover
- Added bounded tenant-scoped worker that hands unresolved alerts from an expired on-call primary/backup to the next currently active authorized shift primary, then backup. Unassigned role-scoped workflows are also picked up when a matching next shift begins.
- Explicit manual assignments and resolved workflows are preserved. Deterministic append-only `handover` and `handover_uncovered` events support retry-safe processing and no-coverage recovery.
- Added tenant-scoped Superadmin handover history and a recent-MFA manual recovery action for uncovered unresolved alerts. Contract 11/11 and source integration 14/14 PASS; PostgreSQL/RLS/concurrency/shift-boundary/DST/browser/E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


### P115 history — notification on-call handover acknowledgement and continuity assurance (2026-11-26)
- Added tenant-RLS handover receipts with acknowledgement deadlines and immutable accepted/rejected/overdue/re-escalated/superseded event history. Incoming operator responses require current ownership and a mandatory reason.
- Added a bounded worker to sync recent handovers, record overdue receipts idempotently and optionally re-escalate to an active authorized alternate. Re-escalation is disabled by default and manual ownership overrides are preserved.
- Superadmin exposes acknowledgement queues and receipt history. Contract 14/14 and source integration 18/18 PASS. PostgreSQL/RLS/concurrency/scheduler/operator E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P116 history — notification handover SLA analytics and operator continuity (2026-11-26)
- Added a read-only tenant-scoped analytics API for handover acknowledgement SLA, response rate, average/P95 acceptance duration, daily trends, operator/team performance, live pending ageing and event distribution.
- Superadmin now provides reporting date filters, KPI cards, daily/operator/team tables and aggregate CSV export. CSV excludes response notes and notification destinations/payloads.
- Source/contract verification only; PostgreSQL query execution, RLS/cross-tenant isolation, query performance, date/timezone acceptance and browser E2E remain deferred. GAP-108 remains PARTIAL; global gap counts unchanged (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P117 history — GR-07 capacity-aware on-call routing (2026-11-26)
- Added tenant-scoped per-team operator capacity policies (1–100 open alerts; default 5 when no enabled override), forced RLS and non-delete guard; Superadmin updates require recent MFA and permission and produce an audit event.
- Automatic shift handover and acknowledgement-timeout re-escalation now select the least-loaded eligible active operator below capacity, with user-row locks to reduce concurrent over-assignment. Events retain open count, capacity, utilization and selection strategy. No eligible capacity produces deterministic uncovered evidence.
- Superadmin displays utilization and capacity and provides team capacity controls. Contract 7/7, source integration 13/13, P116/P115/P114 regression checks pass. PostgreSQL/RLS/concurrency/capacity race, full build and E2E acceptance deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P118 history — GR-07 on-call capacity selection hardening (2026-11-26)
- Capacity ranking now uses normalized workload and capacity values consistently with its eligibility gate; zero/negative/non-finite policy values cannot skew candidate ordering. Blank operator IDs are excluded, and deterministic tie-break behavior is preserved.
- Added 16 contract cases and source integration assertions. No schema or worker transaction changes; live PostgreSQL concurrency, RLS, full build and operator E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

### P119 history — GR-07 concurrent on-call capacity assignment protection (2026-11-26)
- Both automatic shift handover and acknowledgement-timeout re-escalation now use a shared tenant/team transaction-scoped PostgreSQL advisory lock before aggregate workload reads and capacity selection. The shared lock serializes capacity-consuming decisions across both worker paths while allowing independent tenants and teams to proceed.
- Existing row locks, `SKIP LOCKED`, manual assignment protection and capacity rules are preserved. Source integration 10/10 PASS. Live PostgreSQL probe and real multi-worker stress remain unexecuted; GAP-108 remains PARTIAL and no global gap status/count promotion is made.


## P126 remediation history (2026-11-26)
- P126 adds durable GR-07 on-call worker run, tenant batch and retry history; forced tenant RLS on batch/event tables; a permission-protected monitoring API; and Superadmin operational history views. Stale run/batch records can be reconciled as interrupted on subsequent worker activity.
- P126 persistence contract 10/10 and source integration 9/9 PASS; P114–P125 source regressions PASS. Live PostgreSQL, RLS, API, worker crash/restart and browser acceptance remain outstanding.
- No gap status/count promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED. GAP-108 remains PARTIAL.

### P133 — GR-07 recovery ownership controls (2026-11-26)
- Implemented severity-specific recovery claim warning/stale policies, auditable ownership transfer, explicit stale reclaim using database time and row locking, and recovery SLA/operator workload reporting.
- Source verification passed; PostgreSQL/runtime/API/browser acceptance remains deferred to the final local validation window. No global gap promotion. GAP-108 remains PARTIAL; register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

### P135 history — GR-07 recovery breach escalation and resolution governance (2026-11-26)
- Added configurable two-level, severity-specific breach escalation with independent escalation owners, bounded delays, active-user/permission validation, idempotent event history and concurrent-safe worker locking.
- Added owner-only acknowledgement/rejection with mandatory reason, recent MFA and platform audit; rejection makes the next level eligible, while acknowledgement remains distinct from recovery completion and incident resolution. Superadmin exposes the escalation queue and owner decision actions.
- Source contracts and P114–P134 historical regressions pass. PostgreSQL apply/rollback, live authorization, concurrency, scheduler, full builds and browser E2E remain deferred. No global gap status promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.

### P141 history — GR-07 recovery progress cycle outcomes (2026-11-26)
- Added a cycle outcome projection keyed by durable recovery-progress cycle identity, with distinct in-progress, recovered, verified, exhausted and reopened states. Recovery completion is attached to the active cycle; historical completion events are backfilled to the latest preceding cycle when possible.
- Added severity-based recovery/verified-closure rates, P50/P95 time-to-recovery and time-to-verified-closure, operator activity and Superadmin cycle outcome reporting. Source contract 13/13, source integration 14/14 and P114–P140 historical regression verification pass. PostgreSQL apply/rollback, legacy backfill reconciliation, concurrent trigger/idempotency, full build and browser acceptance remain pending. No gap status/count promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.

### P144 history — GR-07 cycle reconciliation policy governance and repair approval (2026-11-26)
- Added versioned reconciliation policy, bounded approval expiry, durable dry-run-bound repair requests, immutable approval evidence, configurable two-person approval, MFA/permission-protected policy and decision APIs, and append-only approval audit.
- Scheduler requires the approved request, current policy version, policy/environment gates and exact findings fingerprint/repair-count match. The P142 worker repeats the fingerprint check within its repair transaction before commit; changed findings cause rollback and invalidate the approval.
- Source contract 16/16 and source integration 15/15 PASS; P143/P114–P142 source regression chain passes. PostgreSQL migration 115, live MFA/API, scheduler/approval race, apply rollback, full builds and browser acceptance remain pending. No global status promotion: 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.

### P145 history — GR-07 post-apply verification (2026-11-26)
- Added post-apply read-only verification after successful approved repairs, with a durable immutable outcome ledger that distinguishes verified, partial and failed outcomes using exact repair counts and residual discrepancy classes.
- Added append-only operator recovery reviews and Superadmin outcome visibility. Follow-up dry-run requests cannot bypass the existing apply approval gates. Source contract 12/12 and source integration 16/16 PASS; live PostgreSQL, scheduler, MFA/API, full build and browser acceptance remain deferred. No global gap promotion; 194 unique IDs remain 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED; GAP-108 remains PARTIAL.
