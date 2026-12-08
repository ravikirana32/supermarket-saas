## P774 — Delhivery exchange replacement cancellation and NDR lifecycle
- Implemented exchange-aware cancellation history and safe replay handling for existing Delhivery shipment cancellation operations.
- Completed the Delhivery NDR action and provider-result APIs already referenced by the delivery router: reattempt, edit details, defer delivery, persisted provider action IDs, exact waybill outcome correlation and exchange fulfilment event history. Unknown post-submit outcomes remain manual-review states; no blind retry.
- Store Admin shipment list distinguishes exchange replacement fulfilments. Added focused P774 source-contract coverage and an API package script. Tests are authored, not executed; runtime/build/database/provider/browser/device acceptance remains owner-deferred. No gap status promotion.

## P773 — Delhivery exchange replacement tracking convergence
- Extended the existing Store Admin carrier tracking refresh path to load the exchange replacement fulfilment identity and persist Delhivery scan history directly to the exchange fulfilment event stream. This makes carrier scans visible to the existing replacement-order history consumers instead of sending exchange-only shipments through the delivery-only webhook resolver.
- Scan history writes are tenant/fulfilment/tracking scoped and suppress exact repeated status/note observations. The carrier shipment provider status and tracking code are refreshed while in-flight NDR, pickup and cancellation operation states are protected from stale tracking overwrites.
- Added a focused P773 source-contract suite. Tests are authored but not executed. TypeScript build, API integration, PostgreSQL/RLS, event replay/concurrency and Store Admin/customer mobile browser/device acceptance remain owner-deferred. No GAP status is promoted from source-only evidence.

# Phase Tracker — SUPERMARKET-SAAS-001

| Phase | Focus | Delivery status | Main scope |
|---|---|---|---|
| P01 | Project foundation | Source delivered - runtime pending | Repository structure, architecture and baseline |
| P02 | Identity and security | Source delivered - runtime pending | Authentication and session foundation |
| P03 | Multi-tenancy | Source delivered - runtime pending | Tenant context, RBAC and RLS foundation |
| P04 | Organization and stores | Source delivered - runtime pending | Organization, stores, warehouses and memberships |
| P05 | SaaS administration | Source delivered - runtime pending | Platform roles, plans, tenant provisioning and audit foundation |
| P06 | Product catalogue | Source delivered - runtime pending | Categories, brands, products, variants and assortment |
| P07 | Tax and pricing | Source delivered - runtime pending | Tax categories/rates, price lists and quote foundation |
| P08 | Inventory foundation | Source delivered - runtime pending | Stock balances, movements, reservations and transfers |
| P09 | Warehouse operations | Source delivered - runtime pending | Receiving, put-away, picking, dispatch and warehouse transfers |
| P10 | Batch and expiry | Source delivered - runtime pending | Batch master, batch-aware GRN, FEFO recommendation, expiry reports and trace |
| P11 | Supplier management | Source delivered - runtime pending | Supplier master/catalogue/prices, purchase orders, partial GRN, returns and fill rate |
| P12 | Replenishment | Source delivered - runtime pending | Policies, stock/open-PO calculations, supplier-aware proposals, approval and draft PO conversion |
| P13 | Inventory reporting | Source delivered - runtime pending | Stock position/movements, expiry/aging, estimated valuation, replenishment summary, CSV and stocktake variance posting |
| P14 | POS foundation | Source delivered - runtime pending | Electron/React POS shell, secure IPC, terminal registration, staff/store-bound terminal auth, product lookup and shared price quote |
| P15 | Billing engine | Source delivered - runtime pending | Server-priced checkout, GST/discount snapshots, immutable bills, cash/external tenders, signed adapter confirmation, stock issue/hold and JSON receipt |
| P16 | POS advanced | Source delivered - runtime pending | Supervisor-approved voids/returns, append-only adjustments, return dispositions, refund intents and signed refund confirmation |
| P17 | Cash management | Source delivered - runtime pending | Cash drawers, cashier shifts, opening float, cash-in/out, safe drops, cash tender/refund assignment and supervisor-approved variance closure |
| P18 | Hardware integration | Source delivered - runtime pending | Secure Electron IPC, USB discovery, local device registry, keyboard-wedge barcode lookup and OS print-dialog receipt output; direct hardware adapters remain partial |
| P19 | Offline synchronization | Source delivered - runtime pending | Terminal event inbox, cursor/conflict schema, authenticated sync transport, JSONL local journal and POS queue UI; domain settlement and dataset deltas remain partial |
| P20 | Store ecommerce | Source delivered - runtime pending | Storefront settings/publishing, public catalogue/category discovery, pricing/availability display and separate React storefront; checkout/media delivery/custom domains remain open |
| P21 | Commerce engine | Source delivered - runtime pending | Persistent customer carts, server-priced checkout, order/reservation lifecycle, signed payment callback and store fulfilment APIs; guest, PSP SDK, delivery fees/slots and UI integration remain open |
| P22 | Customer mobile app | Source delivered - runtime pending | Expo customer app, tenant-aware sign-in, published store selection, catalogue, persistent cart, server-priced delivery COD checkout and order tracking |
| P23 | Branded mobile | Source delivered - native build pending | Dynamic Expo tenant identity, brand themes, unique app IDs, build profiles and store deep links |
| P24 | Customer experience | Source delivered - runtime pending | Invite-only customer registration, password reset token flow, profile/address APIs, preferences, versioned consent, data export/deletion requests and notification outbox foundation |
| P25 | Store discovery | Source delivered - runtime pending | Cross-tenant published store discovery, search/filter by city/state/postal/type/fulfilment, optional geo-radius ordering, open-now/hours summary, store detail, configurable discovery profiles and mobile store selection |
| P26 | Marketplace ordering | Source delivered - runtime pending | Existing-identity tenant linking, marketplace discovery-to-cart flow, stable checkout idempotency, COD checkout and order tracking; PSP session and authoritative delivery remain open |
| P27 | Multi-store ordering | Source delivered - runtime pending | User-scoped marketplace parent orders, tenant-scoped child orders, per-store COD delivery checkout/reservations, saga compensation tracking, consolidated mobile basket and parent-order tracking; online split payments and delivery coordination remain open |
| P28 | Delivery platform | Source delivered - runtime pending | City/postal/GPS-radius serviceability, server delivery fees, capacity-managed slots, per-order delivery legs, store-member driver assignment, lifecycle events, COD delivery enforcement, mobile fee preview and customer tracking; admin UI, driver app and carrier automation remain open |
| P29 | Integrated finance | Source delivered - runtime pending | Functional-currency ledger, chart of accounts, fiscal periods, balanced journals/reversals, POS/commerce source posting, GST component ledgers and delivery GST, supplier AP, PSP settlement allocations, inventory valuation snapshots, marketplace commissions, trial balance and finance reports; automatic posting, FX, FIFO/COGS, admin UI and statutory filings remain open |
| P30 | SaaS commercialization | Source delivered - runtime pending | Plan catalogue/entitlements, usage metering, subscription invoices/credit notes, signed provider payment confirmation, grace/suspension/trial expiry lifecycle, tenant domains/flags and initial superadmin overview; proration, automated renewals/dunning, PSP initiation, platform GL/tax and full runtime validation remain open |

| P146 | GR-07 follow-up repair lifecycle | Source delivered - runtime pending | Durable deduplicated follow-up dry-run queue, outcome-to-review-to-scheduler correlation, discrepancy cases and evidence-based closure, Superadmin monitoring; P145 approval/apply gates preserved |\n\n**Source/documentation phases delivered:** 30 / 30.

## Verification status
P01–P29 source and cumulative archives have been packaged. This is not evidence of runtime readiness. PostgreSQL migrations, dependency installation, TypeScript builds, Jest/API integration, security tests and production deployment remain release gates.

## Current cumulative baseline
- Latest feature phase: P30
- Latest gap remediation phase: GR-04 IN PROGRESS (GR4-01 source increment)
- Roadmap status: P01–P30 source/documentation delivered
- Latest cumulative archive: `supermarket-saas-P30-GR4-cumulative.zip`
- Current remediation: GR-04 — Inventory and warehouse operations (GR4-01 through GR4-03 delivered; continue remaining GR-04 scope). Runtime hardening and production-readiness remain separate validation gates.
- Cumulative-only delivery policy: preserve all prior phases and documentation; do not produce phase-only archives.


## Post-P30 hardening status — RH-01 and RH-02

- Source hardening delivered: P30 plan permission inheritance corrected, CI aligned to pnpm 10, static release preflight added, payment secret example repaired.
- Static verification: syntax, JSON, Markdown, docs checker and release preflight passed.
- Runtime verification: blocked by missing dependencies and unavailable Docker/PostgreSQL/Redis in the execution environment.
- RH-02: dependency preflight, exact pnpm 10.0.0 CI pin, frozen-lockfile install, least-privilege workflow permissions, concurrency cancellation and expanded API/web/POS/mobile CI commands delivered. A real pnpm lockfile could not be generated because registry DNS was unavailable; CI intentionally fails closed until it is committed. GAP-228 remains OPEN; GAP-229 is PARTIAL.
- Current next step: generate and commit the lockfile in a network-enabled environment, then run CI and provision PostgreSQL/Redis integration services. No P31 feature phase is assumed.


## RH-02 delivery update — 2026-11-25

- Source/configuration changes delivered on top of RH-01.
- Dependency preflight now validates package manager/workspace metadata and requires a committed pnpm lockfile.
- CI installs with `--frozen-lockfile` and checks API typecheck/tests/build, storefront build, superadmin typecheck/build, POS build, customer mobile typecheck/brand validation, docs and release preflight.
- Environment blocker: Corepack download of pnpm 10.0.0 failed due to registry DNS `EAI_AGAIN`; no lockfile or runtime results are claimed.


## Post-P30 hardening status — RH-03

- Added a checksum-aware, transactionally recorded PostgreSQL migration runner and structural verifier.
- Added a GitHub Actions database integration job with PostgreSQL 16/PostGIS and Redis 7, clean migration application, schema verification and migration rerun/idempotency check.
- The runner is for clean databases. Existing unmanaged databases require an explicitly reviewed baseline process; never infer or fabricate historical migration records.
- Local SQL execution remains unverified because PostgreSQL/Docker/Redis binaries and services are unavailable in the current execution environment.
- Next: resolve GAP-228 lockfile, execute CI, fix migration/runtime failures, and add tenant RLS/immutable-ledger/rollback/concurrency tests.


## Gap remediation phases

| Phase | Focus | Status | Notes |
|---|---|---|---|
| GR-01 | Identity, security, RBAC and multi-tenancy | COMPLETE (SOURCE) | MFA login/step-up, tenant/platform/store RBAC administration, secure superadmin bootstrap, shared distributed rate limiting, append-only security events, refresh-token replay protection and tenant-scoped session revocation delivered. Runtime/E2E validation deferred. |
| GR-02 | Organization, stores and catalogue lifecycle | COMPLETE (SOURCE) | Organization/store/member/invitation lifecycle; transactional email outbox worker with retries and signed delivery/bounce callbacks; store onboarding and invitation UI; product/category/variant/barcode lifecycle; bounded bulk imports/exports; CSV preview/commit; active tax/rate/price-list activation eligibility. GAP-236 optional approval workflow moved to GR-12. Runtime/provider validation deferred. |
| GR-03 | Tax, pricing and promotions | COMPLETE (SOURCE) | Tax/rate governance, server-derived place-of-supply, POS/commerce tax snapshots, price-list lifecycle/precedence/overlap, actor-attributed price history, bulk price CSV/JSON preview/commit/export, multi-code promotions/coupons, approval, POS/mobile checkout integration and outward GST/HSN reports delivered. Statutory/runtime/web checkout limitations remain in the gap register. |
| GR-04 | Inventory and warehouse operations | SOURCE COMPLETE — GR4-01 through GR4-14; runtime gates DEFERRED | Stocktake, reservation fulfilment/expiry, adjustment governance, transfer/receiving/picking, batch quality, durable warehouse outbox, lease fencing, workflow quantity reservations, replay fingerprint hardening and transfer transition fencing delivered at source. GAP-046 and GAP-057 are DEFERRED (not resolved) for later live PostgreSQL RLS/concurrency acceptance. GR-05 is authorized to proceed; production release remains gated on these validations. |
| GR-05 | Batch, expiry, recalls and valuation | SOURCE IMPLEMENTATION COMPLETE — GR5-01 | All eight GR-05 functional gaps (GAP-050, 051, 056, 061–065) resolved at source level in one cumulative phase. GAP-066 remains an independent runtime verification gate; GAP-046 and GAP-057 remain DEFERRED by user decision. |
| GR-06 | Suppliers, procurement and replenishment | SOURCE IMPLEMENTATION COMPLETE — GR6-01 | Price governance, PO approvals/amendments, return credits, supplier performance, sales-driven scheduled replenishment and transfer balancing delivered. GAP-072/074/076/078/080 remain PARTIAL; GAP-073/079 runtime gates remain OPEN. |
| GR-07 | POS billing, returns, refunds and cash | PLANNED |  |
| GR-08 | Hardware, payments, offline POS and store edge | PLANNED |  |
| GR-09 | Ecommerce storefront and checkout | PLANNED |  |
| GR-10 | Customer mobile and marketplace | PLANNED |  |
| GR-11 | Delivery and fulfilment | PLANNED |  |
| GR-12 | Finance, SaaS commercialization and operations | PLANNED |  |


## GR-01 final closeout

- Status: COMPLETE (source implementation).
- Security/RBAC implementation: MFA login and step-up, tenant/platform/store role administration, secure superadmin bootstrap, shared distributed rate limiting, append-only security events, refresh-token replay protection and tenant-scoped session revocation.
- Migrations 033–035 added.
- Master gap register: 231 entries — 114 OPEN, 107 PARTIAL, 10 RESOLVED.
- Runtime, database, semantic typecheck, integration tests, RLS and E2E remain deferred.
- Next: GR-02 — Organization, stores and catalogue lifecycle.


## GR-02 initial delivery (2026-11-25)

- Status: IN PROGRESS.
- Migration 036 adds organization lifecycle status, tenant-scoped organization-member status/RLS and new lifecycle permissions.
- Organization APIs: list/create/update/archive; member list/assign/status/remove. External invitations for identities not yet in the tenant remain outstanding.
- Store APIs: profile update; address list/upsert; full seven-day operating-hours replacement; store member suspension.
- Catalogue APIs: category and brand list/create/update/archive; product update/archive/reactivation with activation validation for tax code, active variant, active category/brand and active base UOM.
- Resolved: GAP-021 and GAP-035. GAP-020, GAP-029 and GAP-031 remain PARTIAL for their explicitly documented residual scope.
- Current master register: 224 unique entries — 108 OPEN, 104 PARTIAL, 12 RESOLVED (212 outstanding).
- Runtime/database/E2E validation remains deferred.


## GR-02 increment 2 (2026-11-25)
- Added organization invitation create/list/revoke and authenticated email-matched acceptance without requiring pre-existing tenant membership.
- Added hashed one-time invitation tokens, expiry, tenant RLS token lookup gate and atomic membership provisioning. Email delivery remains deferred (GAP-234).
- Added product variant lifecycle and multiple typed barcode aliases with tenant-wide uniqueness.
- Added store lifecycle dependency guards for open cash shifts and active commerce orders.
- Remaining: email delivery/approval, full admin UI, bulk import/export and tax/pricing activation integration. See GAP-234/GAP-235.

## GR-02 increment 3 (2026-11-25)

- Added organization/store/catalogue administration workspace.
- Added bounded product JSON bulk import and CSV export APIs.
- GAP-235 moved OPEN → PARTIAL.
- Current register: 233 unique entries — 114 OPEN, 107 PARTIAL, 12 RESOLVED (221 outstanding).
- Runtime/build/database/E2E validation remains deferred by user request.


## GR-02 final closeout — 2026-11-25

- Status: COMPLETE (source implementation).
- Added migrations 038–039 for notification outbox retry/lease/idempotency metadata and replay-protected provider delivery events.
- Organization invitations now enqueue email delivery in the same transaction; generic provider worker supports idempotency, retry/backoff, lease recovery and max-attempt handling. Signed callbacks record delivered, bounced and complaint outcomes.
- Superadmin UI now supports store onboarding and invitation management. Catalogue UI supports product CSV preview/commit, category and variant bulk imports, and CSV exports.
- Product activation validates active tax code, currently effective tax rate and active price-list coverage for every active variant, in addition to prior category/brand/UOM/variant checks.
- GAP-020, GAP-029, GAP-031, GAP-234 and GAP-235 resolved at source level. GAP-236 (optional invitation approval workflow) is assigned to GR-12.
- Current remediation phase: GR-04 — Inventory and warehouse operations.
- Runtime, semantic typecheck, migration execution, provider credentials/delivery and E2E remain deferred by user request.


## GR-03 increment 1 — GR3-01 Tax Governance (2026-11-25)
- Source implementation complete: tax code lifecycle; HSN/SAC, goods/services, taxable/nil-rated/exempt/non-GST and reverse-charge metadata; state-specific CGST/SGST/IGST/cess rate versions; overlap prevention via transaction advisory lock; immutable tax rate versions; transactional audit events; taxable quote fails closed without active effective rate.
- Migration 040 added. Tax code/rate APIs extended. Source contract tests added.
- GAP-042 moved OPEN → PARTIAL (tax rate overlap resolved; price-list overlap remains). GAP-038 remains PARTIAL. GAP-041 remains OPEN for finance-approved test vectors. GAP-237 added for server-derived place-of-supply.
- Verification: docs check, static preflight (35 migrations), and syntax transpilation (114 files) passed. Database execution, semantic typecheck, test execution and E2E deferred.
- Next: GR3-02 price-list lifecycle, effective-date conflict prevention and store/channel precedence.

## GR-03 final closeout — 2026-11-25

- Status: COMPLETE (source implementation).
- Added migration 041 (migration 040 delivered GR3-01); cumulative migration count is 36.
- Delivered tax governance, derived place-of-supply, POS/commerce tax snapshots, price-list lifecycle and scope precedence, bulk price JSON/CSV operations, promotions and coupons with approval/stacking/usage controls, POS quote preview, customer mobile coupon entry, and outward GST/HSN reporting.
- Current master register: 235 unique rows — 107 OPEN, 105 PARTIAL, 23 RESOLVED (212 outstanding) after GR4-03.
- GR-04 is IN PROGRESS — GR4-01 through GR4-03 delivered; remaining inventory/warehouse gaps are in execution.
- Runtime, semantic typecheck, PostgreSQL execution, finance-approved GST vectors and E2E remain deferred.

## GR-04 progress — GR4-04 — 2026-11-25
- GR4-04 delivered source-level partial transfer receipt, transit damage/loss reconciliation, immutable event history, idempotency and audit APIs.
- GAP-043, GAP-052 and GAP-055 resolved at source level.
- Register after GR4-04: 235 unique rows — 106 OPEN, 103 PARTIAL, 26 RESOLVED (209 outstanding).
- Next within GR-04: batch balance propagation, receipt quality inspection, durable posting recovery/outbox and warehouse operational UI. Runtime verification remains a release gate.

## GR-04 progress — GR4-05 — 2026-11-25
- Delivered batch-aware transfer/put-away movements, batch damaged/quarantined balances, FEFO availability corrections and quality-required receiving inspection.
- GAP-053 and GAP-060 resolved at source level.
- Register after GR4-05: 235 unique rows — 105 OPEN, 102 PARTIAL, 28 RESOLVED (207 outstanding).
- Remaining GR-04: durable warehouse posting recovery/outbox, operational reconciliation UI and runtime verification.

## GR-04 progress — GR4-06 — 2026-11-25
- Durable tenant-scoped warehouse outbox now covers receipt, inspection, put-away, picking, transfer dispatch/receipt and partial transfer reconciliation.
- Added retry/dead-letter recovery, worker command, operational dashboard/outbox APIs and tenant-admin control tower.
- GAP-048 and GAP-069 resolved at source level. GAP-046 and GAP-057 partial pending runtime RLS/concurrency validation.
- Register after GR4-06: 235 unique rows — 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding).

## GR-04 progress — GR4-07 — 2026-11-25
- Hardened durable outbox lease ownership with `locked_by` plus attempt-number fencing. A stale worker cannot finalize warehouse state or overwrite the status of a reclaimed event.
- Expanded the optional PostgreSQL suite to inspect forced RLS/policies across all inventory tables, verify cross-tenant invisibility and tenant-composite foreign keys, and reject stale-owner completion.
- Register remains 235 unique rows — 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding).
- GAP-046 and GAP-057 remain PARTIAL until the database suite and live task-level concurrency/failure-injection tests are executed.


## GR-04 progress — GR4-08 and GR4-09 — 2026-11-25
- GR4-08 expanded concurrent outbox claim and exhausted stale-lease dead-letter acceptance coverage.
- GR4-09 added PostgreSQL failure injection for receipt-domain finalization failure, asserting no false completion, current-lease release and append-only retry history.
- Current register baseline remains 235 unique rows — 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding). These counts are unchanged by test-only hardening.
- GAP-046 and GAP-057 remain PARTIAL pending live PostgreSQL execution; GR-04 remains IN PROGRESS.


## GR-04 progress — GR4-11 — 2026-11-25
- Added concurrent same-tenant idempotency-key reuse with different payloads; the database acceptance test asserts one winner and one conflict.
- Added cross-tenant idempotency namespace coverage for identical keys.
- Register remains 235 unique rows — 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding).
- GAP-046 and GAP-057 remain PARTIAL pending live PostgreSQL execution.


## GR-04 progress — GR4-12 — 2026-11-25
- Corrected a concurrent receipt idempotency race: the second lookup, after acquiring the tenant/key advisory lock, now revalidates receipt-line identity and request fingerprint before replay.
- Corrected completed put-away replay to compare the persisted outbox fingerprint against the expected operation/finalization payload.
- Pick replay continues through the shared outbox fingerprint check.
- Register remains 235 unique rows — 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding). GAP-046 and GAP-057 remain PARTIAL pending live PostgreSQL execution.


## GR-04 progress — GR4-14 — 2026-11-25
- Hardened transfer dispatch with a conditional approved-state write and affected-row check under the transfer row lock; cancellation remains restricted to draft/approved.
- Added contract assertions for dispatch/cancel race guards and bounded, fingerprint-bound reconciliation.
- Register remains 235 unique rows — 102 OPEN, 103 PARTIAL, 30 RESOLVED (205 outstanding). GAP-046 and GAP-057 remain PARTIAL pending live PostgreSQL execution.


## GR-04 to GR-05 transition decision — 2026-11-25
- GR-04 source increments GR4-01 through GR4-14 are complete.
- GAP-046 and GAP-057 are explicitly deferred for a later PostgreSQL runtime-validation window; they remain outstanding and are not counted as resolved.
- GR-05 is authorized to begin. First GR-05 activity must reconcile existing P10/GR-04 batch/expiry functionality against remaining recall, traceability and valuation gaps to avoid duplicate implementation.

## GR-05 — GR5-01 — 2026-11-25
- Consolidated the functional GR-05 work into one phase as requested.
- Delivered batch/serial traceability, FEFO reservation and batch pick tasks, POS/ecommerce batch movement integration, POS return-to-source-batch handling, FIFO cost layers, transfer/return cost propagation, finance valuation posting, batch recall notifications, scheduled expiry alerting and tenant-admin UI.
- GAP-050, GAP-051, GAP-054, GAP-056, GAP-061, GAP-062, GAP-063, GAP-064 and GAP-065 moved to RESOLVED at source level.
- GAP-066 remains OPEN pending runtime acceptance. GAP-046 and GAP-057 remain DEFERRED by user decision.
- Register: 235 unique IDs — 96 OPEN, 98 PARTIAL, 2 DEFERRED, 39 RESOLVED (196 outstanding).
- Next phase: GR-07; preserve deferred/runtime validation items in the master register.

## GR-05 — GR5-01 completion — 2026-11-25
- Delivered the complete functional GR-05 scope in one cumulative increment. GAP-050, GAP-051, GAP-056 and GAP-061 through GAP-065 are RESOLVED at source level.
- GR-05 runtime acceptance remains separate: GAP-066 is OPEN because PostgreSQL migrations, RLS, concurrency, worker delivery and full E2E were not executed in this environment.
- GAP-046 and GAP-057 remain DEFERRED (not resolved) by user decision.


## GR-06 — GR6-01 — 2026-11-25
- Extended P11/P12 supplier and replenishment foundations without recreating supplier master, PO, GRN or policy functionality.
- GAP-067, GAP-068, GAP-070, GAP-071, GAP-075, GAP-077 and GAP-085 moved to RESOLVED at source level.
- GAP-072, GAP-074, GAP-076, GAP-078 and GAP-080 remain PARTIAL for portal/document, forecast, landed-cost, workflow and exception-policy extensions.
- GAP-073 and GAP-079 remain OPEN pending PostgreSQL migration/RLS/concurrency/API runtime acceptance.
- Master register: 235 unique IDs — 93 OPEN, 94 PARTIAL, 2 DEFERRED, 46 RESOLVED (189 outstanding).
- Next: GR-07 POS billing, returns, refunds and cash.


## GR-07 increment 1 — 2026-11-25
- Status: IN PROGRESS.
- Migration 049 adds request fingerprints for checkout bills, adjustments, refunds and cash movements.
- Replayed idempotency keys are validated against the original request. Refunds require a confirmed original tender and enforce tender-level and adjustment-level caps.
- No gap status promoted; this increment is source hardening, not full GR-07 completion.

## GR-07 consolidated final increment — GR7-02 (2026-11-25)
- Delivered held-sale snapshot lifecycle, POS customer lookup, bill history/receipt reprint lookup, quantity re-quote/edit and split-cart staging/merge-back.
- Migration 050 added after GR7-01 migration 049.
- GAP-090, GAP-100 and GAP-105 moved OPEN → PARTIAL; no gap marked RESOLVED.
- GR-07 remains PARTIAL pending the residual requirements documented in `GR7-02-DELIVERY-REPORT.md` and live runtime release gates.

## GR-07 — P83 — 2026-11-26
- Added tenant-scoped evidence-submission event history API with safe projection and bounded pagination.
- Added append-only retry/reconciliation/pre-dispatch lifecycle events and corrected retry-safe handling for failures before provider dispatch.
- Added per-submission history viewing and older-event pagination in Superadmin.
- GAP-102 remains PARTIAL; local/deployed database, storage, provider and financial E2E acceptance remains low priority until implementation phases are complete, per user instruction.


## GR-07 — P92 — Payment reconciliation operations UI — 2026-11-26
- Added POS desktop queues for provider-capture conflicts and expired partial-payment recovery, with status filters, bill/tender/provider snapshot evidence, audited resolution actions, reservation resume and audit-history views.
- Enriched tenant-scoped queue projections without exposing raw provider payloads or secrets. Existing backend permission and recent-MFA gates remain authoritative.
- P92 source-contract probe passes 11/11; TypeScript syntax transpilation and package JSON checks pass. Full dependency-backed builds and PostgreSQL/provider/E2E validation remain deferred to the final validation cycle.
- GAP-095 and GAP-108 remain PARTIAL; no gap status promotions. Register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.


## GR-07 — P93 — Payment reconciliation decision guardrails — 2026-11-26
- Provider capture closure is blocked unless terminal failure evidence, provider/event/reference identity, and tender amount/currency are consistent; confirmed or ambiguous outcomes remain open.
- Partial-payment recovery closure is blocked while the bill remains pending, tenders remain pending, or stock reservations remain active.
- Sanitized evidence snapshots are appended with operator decisions and exposed in the POS audit history.
- P93 contract probe passes 14/14. PostgreSQL/RLS/concurrency, dependency-backed builds, provider certification and full financial E2E remain deferred to final validation. GAP-095/GAP-108 remain PARTIAL; totals unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P94 — POS settlement finance convergence — 2026-11-26
- Final authenticated tender callback now posts the balanced POS sales journal in the same transaction as final bill posting and stock issue, using idempotent `pos_bill` source identity and exact minor-unit reconciliation.
- GAP-108 remains PARTIAL pending PostgreSQL/RLS/concurrency, provider certification and complete POS/stock/finance E2E acceptance.

## GR-07 — P95 — Late provider capture refund liability — 2026-11-26
- Authenticated late captures against cancelled/closed bills or expired stock reservations now create idempotent tenant-scoped refund-liability records linked to payment reconciliation cases.
- POS desktop exposes the captured amount and provider evidence while explicitly showing that stock was not issued and no sale journal was posted. No refund is dispatched or confirmed by this phase.
- GAP-108 remains PARTIAL pending actual refund dispatch/confirmation and final PostgreSQL/provider/financial runtime acceptance.


## GR-07 — P96 — Late-capture refund dispatch — 2026-11-26
- Added one deterministic provider refund dispatch per P95 late-capture liability, tenant-isolated dispatch state, append-only dispatch events and a bounded worker using the existing provider adapter.
- Provider acceptance is recorded as `submitted`, not confirmed; ambiguous outcomes and expired leases become `outcome_unknown` and are never automatically resent. Providers without configured dispatch capability remain queued.
- POS recovery cards now show dispatch state, attempt count, provider refund reference and submitted/confirmed timestamps.
- P96 contract probe 10/10, source verification 11/11, P95/P94/P93 regressions PASS, changed TS/TSX syntax transpilation 4/4. PostgreSQL/RLS, provider sandbox, signed refund callback and full finance E2E remain deferred. GAP-108 remains PARTIAL; counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P97 — Signed late-capture refund confirmation & finance accounting — 2026-11-26
- Added dedicated signed confirm/fail callbacks with exact amount/currency/provider/reference checks, immutable callback events, idempotent replay and contradictory outcome rejection.
- Confirmed refunds transactionally post liability-recognition and settlement journals; failed refunds post the liability recognition journal and remain payable. Customer status notification is queued in the same transaction.
- Corrected composite FK uniqueness in P95/P96 migrations and the P96 dynamic RLS policy SQL.
- P97 callback contract 12/12 and source verification 12/12; P96/P95 regression probes PASS. PostgreSQL/RLS, provider sandbox, notification delivery, finance runtime and full E2E remain deferred. GAP-108 remains PARTIAL; counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## GR-07 — P98 — Late-capture refund recovery & historical finance reconciliation — 2026-11-26
- Added an idempotent historical liability-journal backfill worker. It posts balanced recognition entries using the obligation's original date, source identity and per-obligation advisory locking; uninitialized finance, missing accounts, currency mismatch or closed fiscal periods are reported and skipped safely.
- Added read-only provider status reconciliation for submitted/unknown late-capture refunds, with tenant-scoped append-only lookup evidence. Provider lookup never resends a refund and never substitutes for the signed confirm/fail callback.
- Added migration 082, worker scripts, package commands and contract/source verification probes.
- GAP-108 remains PARTIAL pending actual PostgreSQL/RLS/concurrency, finance-period and provider sandbox execution, plus end-to-end customer/operator recovery acceptance. Counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## GR-07 — P99 — Failed late-capture refund operator recovery — 2026-11-26
- Added controlled operator retry for definitively failed/rejected dispatches, recent-MFA and permission enforcement, mandatory reason, append-only retry history, fresh idempotency key and bounded attempt counter. POS exposes the recovery action.
- Unknown/submitted outcomes remain blocked; signed provider callback remains authoritative. Source and contract probes added. PostgreSQL/MFA/provider/E2E acceptance deferred. GAP-108 remains PARTIAL; register counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P100 — Customer refund status convergence — 2026-11-26
- Customer refund history now includes late-capture obligations and standard POS refunds in one paginated tenant/customer-owned response. It exposes provider reference, dispatch attempts, terminal timestamps and chronological dispatch/operator retry activity.
- Customer mobile Orders UI distinguishes payment-capture refunds and renders the recovery timeline. No customer-side retry/dispatch authority is introduced.
- P100 source verification 13/13 PASS; database/RLS/mobile runtime checks remain deferred. GAP-108 remains PARTIAL and gap counts are unchanged.

## GR-07 — P101 — Late-capture refund customer notifications & recovery guidance — 2026-11-26
- Controlled operator retry now queues an idempotent customer notification in the same tenant transaction, including the retry attempt and clear reassurance that no customer action is required.
- Signed confirm/fail callbacks now use attempt-scoped notification identities, so a later retry failure can notify the customer again without colliding with an earlier failure notification. Terminal notifications include provider-confirmed or merchant-review guidance.
- Customer mobile refund history now shows recovery guidance and labels the operator retry event as “Refund retry queued”.
- P101 notification contract 10/10 and source verification 12/12 PASS; P100-P95 regression probes and changed-source syntax checks PASS. Outbox delivery, PostgreSQL/RLS, provider sandbox and mobile runtime remain deferred. GAP-108 remains PARTIAL; global counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## GR-07 — P102 — Notification delivery operations — 2026-11-26
- Added append-only, tenant-isolated notification delivery attempt history and an explicit `dead_letter` state after bounded retries or exhausted expired leases.
- Updated the shared worker to retain stable outbox-ID provider idempotency, bounded exponential retry and `FOR UPDATE SKIP LOCKED`; status changes and outcome evidence are transactional.
- Added permission-gated tenant delivery summary/history API and a read-only Superadmin screen that excludes destinations and payloads.
- P102 notification contract 12/12 and source verification 16/16 PASS; worker syntax PASS. PostgreSQL/RLS/concurrency and real provider delivery remain deferred. GAP-108 remains PARTIAL; counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P103 — Notification dead-letter recovery — 2026-11-26
- Added recent-MFA and permission-gated operator recovery for dead-letter notifications, with a mandatory reason, three-recovery cap and bounded additional attempts. Requeue retains the original outbox ID/provider idempotency key; delivered/cancelled/non-dead-letter items are rejected.
- Added append-only tenant-isolated recovery events with actor, reason and attempt-budget evidence, plus a Superadmin reviewed requeue action and recovery history in the delivery API.
- P103 recovery contract and source verification probes added. PostgreSQL/RLS, concurrent operator action, provider sandbox and actual message delivery remain deferred. GAP-108 remains PARTIAL; global counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P104 — Notification provider delivery confirmation & reconciliation — 2026-11-26
- Extended signed email/SMS delivery callbacks with configured provider identity and mandatory provider message reference. Added a separate outbox provider-delivery state (`pending`, `delivered`, `bounced`, `complained`, `permanently_failed`) so provider HTTP acceptance remains distinct from actual delivery.
- Callback evidence is append-only and tenant-RLS protected. Exact event replay is idempotent; event-ID payload reuse and contradictory terminal outcomes are rejected, while stale/conflicting evidence is retained with a resolution marker.
- P104 contract/source probes added. PostgreSQL/RLS, provider sandbox, concurrency and actual email/SMS delivery remain deferred. GAP-108 remains PARTIAL; global counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P105 — Notification delivery failure recovery & channel fallback — 2026-11-26
- Added transient/permanent failure classification to the outbox worker. Network errors, HTTP 401/403/408/409/425/429 and 5xx are transient and retain bounded retry; other 4xx failures are permanent and stop same-channel retry.
- Added a one-shot deterministic alternate-channel child outbox for verified fallback destinations, including provider bounce/permanent-failure callback handling. Complaints, delivered messages, unverified destinations and already-dispatched fallback records are blocked. Provider-terminal outcomes also block operator requeue.
- Superadmin delivery history exposes provider outcome, failure class and fallback queue state without destinations or payloads. The current identity schema has no verified-contact enrollment flow, so fallback is intentionally disabled until a trusted verification workflow populates the verified fallback fields; no self-attestation endpoint was added.
- P105 policy/source probes and P104-P102 regressions pass. PostgreSQL/RLS/concurrency, provider sandbox and real channel delivery remain deferred. GAP-108 remains PARTIAL; global counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## GR-07 — P106 — Verified notification contacts — 2026-11-26

- Added tenant-isolated OTP challenge and verified alternate contact enrollment with explicit transactional fallback opt-in and revocation.
- Added authenticated customer APIs, per-user/IP rate limits, HMAC OTP hashes, 10-minute expiry, five-attempt limit, outbox delivery and immutable consent/replacement/revocation events.
- P104/P105 provider callback now resolves only a verified, opted-in, active alternate contact before creating the one-shot fallback outbox.
- Static contract/source checks pass; PostgreSQL/RLS/concurrency, provider delivery and full customer/mobile E2E remain deferred. GAP-108 remains PARTIAL; global counts unchanged (194: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P107 — GR-07 notification lifecycle convergence — 2026-11-26
- **Status:** implementation complete; source-level validation passed; local PostgreSQL/provider/mobile E2E deferred.
- **Delivered:** customer-safe notification activity endpoint and mobile timeline; Superadmin parent/fallback lifecycle tracing; durable `outcome_unknown` marker and bounded reconciliation worker; no-resend safety semantics; preserved callback/fallback idempotency.
- **Migration:** `202611260089-gr07-notification-lifecycle-reconciliation.sql` after 088.
- **Gap status:** GAP-108 remains PARTIAL. No global gap status promotion.

## P108 — GR-07 notification lifecycle aggregation — 2026-11-26
- **Status:** Source implementation complete; local runtime acceptance deferred.
- **Delivered:** deterministic primary/fallback aggregate contract, operator attention classification, Superadmin aggregate fields and tenant-level lifecycle counts, 12-case contract probe and 12 source integration assertions.
- **Gap status:** GAP-108 remains PARTIAL. No global gap status promotion.

## P109 — GR-07 notification delivery SLA monitoring & operational alerting — 2026-11-26
- **Status:** Source implementation complete; database/provider/runtime acceptance deferred.
- **Delivered:** Tenant-scoped SLA metrics API; aged-pending, unknown-outcome, provider-failure and fallback-failure alert evaluation; append-only deduplicated alert evidence with forced tenant RLS; bounded alert worker; Superadmin SLA visibility; environment thresholds.
- **Safety:** Alerts do not dispatch/retry messages. Provider callback confirmation remains the delivery authority. No destinations or payloads exposed.
- **Validation:** SLA contract 7/7 and source integration 13/13 PASS; PostgreSQL/RLS/concurrency/scheduling/provider sandbox/full E2E deferred.
- **Gap status:** GAP-108 remains PARTIAL; global counts unchanged.

## P110 — GR-07 notification alert acknowledgement & resolution workflow — 2026-11-26
- **Status:** Source implementation complete; PostgreSQL and scheduled runtime acceptance deferred.
- **Delivered:** Tenant-scoped alert workflow records backfilled from P109 and auto-created for new SLA alerts; operator acknowledgement/assignment; mandatory-note resolution; append-only lifecycle history; configurable bounded escalation policy and row-locking escalation worker; Superadmin workflow UI.
- **Safety:** Mutations require recent MFA and `platform.notifications.delivery.manage`; escalation worker changes operator queue state only and sends no messages. No notification retry is triggered.
- **Gap status:** GAP-108 remains PARTIAL; no global status promotion.

## P111 — GR-07 notification alert routing & escalation ownership — 2026-11-26
- **Status:** Source implementation complete; database/RLS and live operator routing acceptance deferred.
- **Delivered:** Tenant-scoped warning/critical severity-to-role routing; role permission validation; active operator assignment, reassignment and handover APIs; append-only assignment history; escalation worker auto-routes unowned alerts to an eligible active role member; Superadmin routing editor and assignment controls.
- **Safety:** Existing owner is preserved; resolved alerts and unauthorized/inactive users cannot be assigned; no customer message dispatch or retry is introduced.
- **Validation:** Routing contract 16/16 and source integration 19/19 PASS; P110 contract/source regression PASS. PostgreSQL/RLS/concurrency/browser/E2E acceptance deferred.
- **Gap status:** GAP-108 remains PARTIAL; no global gap status promotion.


## P112 — GR-07 notification alert on-call schedule & coverage management — 2026-11-26
- **Status:** Source implementation complete; PostgreSQL/RLS, concurrent schedule conflict, DST/browser and live worker acceptance deferred.
- **Delivered:** Tenant-scoped time-bounded primary/backup coverage schedules; IANA timezone validation; active team-role membership and permission validation; overlap conflict rejection; append-only schedule events; Superadmin coverage management; escalation worker primary → backup → severity routing selection.
- **Safety:** Existing owners are preserved. Schedule routing changes operator queue ownership only and never dispatches/retries customer notifications.
- **Validation:** On-call contract 11/11, source integration 16/16, changed TS/TSX transpilation 3/3 PASS; worker/probe syntax and package JSON PASS.
- **Gap status:** GAP-108 remains PARTIAL; no global status promotion (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P113 — GR-07 notification on-call coverage health & shift handover reconciliation — 2026-11-26
- **Status:** Source implementation complete; PostgreSQL/RLS, concurrency, DST/browser and live scheduled-worker acceptance deferred.
- **Delivered:** Tenant-scoped coverage finding records and append-only event history; reconciliation for upcoming shift gaps, unassigned alerts without eligible on-call coverage, expired-shift alert owners and overlapping operator shifts; idempotent finding refresh/resolution; coverage health API; Superadmin findings and operator workload view.
- **Safety:** Evidence-only worker. It does not dispatch/retry customer notifications or automatically reassign alerts. Operator capacity of five is informational only.
- **Validation:** Contract 9/9 and source integration 14/14 PASS; Node syntax and package JSON PASS.
- **Gap status:** GAP-108 remains PARTIAL; no global gap status promotion (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P114 — GR-07 notification on-call automatic shift handover — 2026-11-26
- **Status:** Source implementation complete; PostgreSQL/RLS, concurrent worker, shift-boundary/DST and browser/E2E acceptance deferred.
- **Delivered:** Automated ownership handover for unresolved alerts at shift expiry to the next active authorized primary/backup operator; explicit manual assignments and resolved alerts are preserved; deterministic handover events; uncovered-handover evidence; tenant-scoped Superadmin history and manual recovery.
- **Safety:** Worker updates internal alert ownership only. It does not dispatch or retry customer notifications.
- **Validation:** Contract 11/11 and source integration 14/14 PASS; Node syntax, package JSON and changed-file transpilation PASS.
- **Gap status:** GAP-108 remains PARTIAL; no global status promotion (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P115 — GR-07 notification on-call handover acknowledgement & continuity assurance — 2026-11-26
- **Status:** Source implementation complete; PostgreSQL/RLS, concurrency, worker scheduling and operator E2E deferred.
- **Delivered:** Tenant-scoped handover receipts and immutable receipt events; acknowledgement deadlines; incoming operator accept/reject endpoints with ownership and note validation; overdue detection; optional bounded re-escalation to an active authorized alternate; Superadmin acknowledgement queue and audit history.
- **Safety:** Re-escalation disabled by default and capped by tenant policy. Explicit manual assignment is preserved. No customer notification dispatch/retry.
- **Validation:** Contract 14/14 and source integration 18/18 PASS; Node syntax and package JSON PASS.
- **Gap status:** GAP-108 remains PARTIAL; no global status promotion (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## GR-07 — P116 — Notification handover SLA analytics & operator continuity — 2026-11-26
- **Status:** Source implementation complete; database query/runtime, RLS, query-plan and browser/E2E acceptance deferred.
- **Delivered:** Read-only tenant-scoped handover analytics API with date-range guard, response and accepted-SLA rates, average/P95 acknowledgement duration, daily trend, operator/team performance, pending-ageing buckets and event distribution. Superadmin now includes date filters, KPI cards, trend/performance tables and aggregate CSV export.
- **Metric semantics:** Reporting period is based on receipt creation date; accepted SLA rate uses accepted receipts only; response rate includes accepted/rejected in the numerator and all receipts in the denominator; pending ageing is a live snapshot.
- **Safety:** Read-only analytics. No ownership mutation, escalation, customer notification dispatch or retry. CSV omits response notes and message destinations.
- **Gap status:** GAP-108 remains PARTIAL; no global gap status promotion (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P117 — GR-07 notification capacity-aware on-call routing — 2026-11-26
- **Status:** Source implementation complete; PostgreSQL/RLS, concurrency/capacity-boundary and browser/E2E acceptance deferred.
- **Delivered:** Tenant/team capacity policy with forced RLS and bounded limits; MFA/permission-gated Superadmin policy API and audit; capacity-aware least-loaded selection for shift-expiry handovers and acknowledgement-timeout re-escalation; capacity/utilization evidence; operator workload dashboard and policy controls.
- **Routing:** Active authorized role members only; default capacity five when no enabled override exists; full operators are excluded; uncovered evidence is retained if no eligible capacity remains. Explicit manual ownership is preserved.
- **Validation:** Capacity contract 7/7 and source integration 13/13 PASS; P116, P115 and P114 regression contracts/source checks PASS; Node syntax and package JSON PASS. Runtime/database acceptance remains deferred.
- **Gap status:** GAP-108 remains PARTIAL; no global gap status promotion (194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P118 — GR-07 capacity-aware operator selection hardening — 2026-11-26
- Normalized workload/capacity values consistently for ranking and eligibility; excluded blank operator identifiers and retained deterministic tie-breaks.
- Source contract 16/16 and source integration 9/9 PASS. Live PostgreSQL and full E2E remain deferred. No gap status promotion.

## P119 — GR-07 concurrent on-call assignment protection — 2026-11-26
- Serialized handover and acknowledgement-timeout capacity decisions with a shared tenant/team transaction advisory lock; retained row locks, `SKIP LOCKED`, manual assignment protection and idempotent evidence.
- Source integration 10/10 PASS. Live multi-worker PostgreSQL stress and RLS/E2E remain deferred.

## P120 — GR-07 worker recovery and operational resilience — 2026-11-26
- Added shared bounded transaction retries for serialization failures, deadlocks, lock timeouts and transient connection errors, with rollback and fresh connections.
- Retry contract 5/5 and source integration 9/9 PASS. Live database fault injection and worker restart acceptance remain deferred.

## P121 — GR-07 PostgreSQL lock-timeout fault-injection harness — 2026-11-26
- Added opt-in dedicated-database advisory-lock fault injection for real `55P03` lock timeout and fresh-transaction recovery.
- Source contract 10/10 and source integration 5/5 PASS. Live PostgreSQL execution remains pending; no gap status promotion.

## P122 — GR-07 deadlock, serialization and connection-loss recovery harness — 2026-11-26
- Added opt-in dedicated-database scenarios for real `40P01` deadlock, `40001` serializable write-skew and worker backend termination with retry on a fresh backend. Uses advisory locks and an isolated temporary schema only.
- Source contract 10/10 and source integration 5/5 PASS. Live database execution, seeded multi-worker application stress, forced-RLS/cross-tenant tests, process-supervisor restart and full operator E2E remain final acceptance tasks. GAP-108 remains PARTIAL; global counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P123 — GR-07 multi-worker assignment and tenant-isolation acceptance harness — 2026-11-26
- Added dedicated PostgreSQL integration harness for concurrent tenant/team capacity selection, forced RLS, cross-tenant negative tests, interrupted transaction rollback and manual assignment preservation.
- Source contract 9/9 and source integration 8/8 PASS. Live PostgreSQL execution remains pending a dedicated non-superuser, non-BYPASSRLS disposable database. GAP-108 remains PARTIAL; no global gap status promotion.

| P124 | GR-07 graceful on-call worker lifecycle | Source implementation and contract verification complete; live supervisor/PostgreSQL acceptance pending | P125 |
| P125 | GR-07 on-call worker process-level observability | Source implementation and regression checks complete; durable history/dashboard deferred to P126 | P126 |
| P126 | GR-07 persistent worker execution history and Superadmin monitoring | Durable schema, worker integration, permission-protected API and UI implemented; live PostgreSQL/RLS/build/browser acceptance pending | P127 |


## P125 — GR-07 on-call worker operational observability — 2026-11-26
- Added process-local run IDs, batch lifecycle/duration events, retry classification and health projection to both on-call workers.
- Persistent history and Superadmin monitoring were explicitly carried into P126. Live runtime acceptance remains pending.

## P126 — GR-07 persistent worker execution history and Superadmin monitoring — 2026-11-26
- Added durable worker runs, tenant-scoped batch and retry history, forced RLS, permission-protected monitoring API and Superadmin views.
- P126 persistence contract 10/10 and source integration 9/9 PASS; P114–P125 source regressions PASS. PostgreSQL/RLS/API/crash recovery and browser E2E remain pending. GAP-108 remains PARTIAL; no gap count/status promotion.


## P127 — GR-07 worker heartbeat and operational health — 2026-11-26
- Persistent heartbeat and health findings, configurable health classification, scheduled reconciliation, permission-protected health API and Superadmin health view.
- Source verification passed; live PostgreSQL, scheduler, API authorization and browser acceptance remain pending.

## P128 — GR-07 worker health escalation and incident management — 2026-11-26
- Added acknowledgement SLA, active incident owner, escalation history, incident timeline, bounded SLA escalation worker, audited acknowledgement/assignment/resolution APIs and Superadmin incident actions.
- Incident contract 14/14 and source integration 8/8 PASS; P127/P126 regressions PASS. Migration 100 apply/rollback, live scheduler/concurrency, API MFA/audit and browser E2E remain pending. GAP-108 remains PARTIAL; register unchanged at 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P129 — GR-07 severity-specific on-call escalation policies — 2026-11-26
- Added severity-specific acknowledgement/escalation policy, responder ladder, cooldown evidence, incident analytics and Superadmin policy editor. Database/runtime acceptance remains pending.

## P130 — GR-07 responder execution and coverage — 2026-11-26
- Added responder ladder execution, per-responder acknowledgement deadline, rejection/escalation workflow, uncovered incidents and Superadmin coverage visibility. Live schedule/permission/concurrency acceptance remains pending.

## P131 — GR-07 escalation decision hardening — 2026-11-26
- Fixed terminal escalation exhaustion, stabilized rejection event identity and enforced policy-required on-call schedule eligibility for manual assignment. No global gap status promotion.

## P132 — GR-07 uncovered incident recovery queue — 2026-11-26
- Added recovery ownership separate from responder ownership, exclusive claim/release/complete actions, severity/age ordered queue, recovery analytics and Superadmin controls. P132 contract 12/12 and source integration 10/10 PASS; PostgreSQL, live authorization, concurrent claim and browser acceptance remain final local validation. GAP-108 remains PARTIAL; global register unchanged at 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).


## P138 — GR-07 recovery progress breach escalation — 2026-11-26
- Added independent two-level stalled-progress escalation, acknowledgement deadlines, owner acknowledgement/rejection, explicit recovery ownership takeover, terminal exhaustion, queue/analytics APIs and Superadmin policy/queue controls.
- P138 contract 12/12 PASS; P114–P137 regression chain PASS. PostgreSQL migration 109, concurrency/MFA/API, full build and browser acceptance remain pending. GAP-108 remains PARTIAL; global register unchanged at 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).

## P144 — GR-07 cycle reconciliation policy governance and repair approval — 2026-11-26
- Added versioned policy, approval expiry and immutable dry-run-bound repair approvals. Two-person approval is enabled by default and can only be disabled through an MFA-protected policy change.
- Scheduler apply requires an approved request, current policy version, database gates and environment gate. Fresh dry-run fingerprint/count are checked before apply; the P142 worker rechecks inside the repair transaction before commit and rolls back on mismatch.
- Source contract 16/16 and source integration 15/15 PASS; P143 and P114–P142 regression verifiers pass. PostgreSQL migration 115, live MFA/API, scheduler/apply race, full build and browser acceptance remain pending. GAP-108 remains PARTIAL; no global gap promotion (194 IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED).
\n## Current GR-07 remediation baseline\n- Latest completed source phase: P146.\n- Next phase: P147 — repair outcome verification hardening and follow-up execution recovery.\n- P146 runtime acceptance remains pending; see P146 verification report.\n
## P147 — GR-07 repair outcome verification hardening — 2026-11-27
- Added durable verification attempts tied to apply, approval and scheduler runs; append-only attempt events; metric validation; SHA-256 evidence digests; interruption detection; MFA/permission-protected retry requests; scheduler-driven read-only retry; and Superadmin monitoring.
- P147 contract 15/15 and source integration 15/15 PASS. P145/P146 regression, scheduler syntax, release preflight and docs checks are included in the release verification report. PostgreSQL migration 118, live interruption/retry concurrency, API runtime, full build and browser E2E remain pending.
- GAP-108 remains PARTIAL. No global gap status promotion.

## Current GR-07 remediation baseline
- Latest completed source phase: P156.
- Next phase: P157 — approve provider contract and implement the first provider-specific adapter plus secret-manager integration.
- P156 real-provider sandbox certification and runtime acceptance remain pending; see P156 verification report.


| P148 | GR-07 manual repair governance | Source/API implementation delivered; DB/runtime and UI validation pending | P149 |


| P149 | GR-07 Superadmin manual repair dashboard | Source implementation delivered; browser/DB/RBAC validation pending | P150 |

| P150 | GR-07 manual repair SLA and evidence integrity | Source delivered — runtime pending | Idempotent overdue escalation ledger/worker, active authorized assignee checks, server-side evidence SHA-256 and approved storage gateway, escalation history, discrepancy closure locking |

| P151 | GR-07 SLA escalation delivery and evidence lifecycle | Source delivered — runtime pending | Idempotent notification outbox dispatch, provider delivery visibility, bounded dead-letter recovery, evidence retention/legal hold/metadata integrity events |


## P152 — GR-07 Evidence Retrieval Verification and Governed Retention — 2026-11-27
- Source contracts and migration 122 delivered: independently hash retrieved bytes through an explicit provider adapter, configurable retention policy records, legal-hold-aware two-person deletion approvals, idempotent deletion contract and immutable audit records.
- Existing provider integration documents upload only. Retrieval/deletion adapter remains explicitly unconfigured until the provider's approved API contract is available. No object deletion or live retrieval is claimed; PostgreSQL/runtime/MFA/RBAC/browser acceptance remains pending.
- No gap status promoted. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.

| P152 | GR-07 evidence retrieval and governed retention | Source delivered — provider/runtime pending | Independent retrieval hash contract, configurable retention policy, legal-hold-aware two-person deletion approval, append-only verification/deletion audit |


## P153 — GR-07 Evidence Lifecycle API and Superadmin Operations — 2026-11-27
- Added lifecycle inventory, retention policy configuration, explicit provider-unconfigured retrieval verification attempts, legal-hold/expiry-gated deletion requests, two-person approval and deferred execution endpoints; added Superadmin lifecycle tab.
- Provider retrieval/deletion remain unconfigured. No byte-level verification or object deletion is claimed. PostgreSQL/MFA/RBAC/provider/browser acceptance pending. No gap status promotion; counts remain 194 IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.

| P153 | GR-07 evidence lifecycle API and Superadmin operations | Source delivered — runtime/provider pending | Inventory, retention policy, retrieval request, two-person deletion approval, Superadmin controls |


## P154 — GR-07 Evidence Provider Integration Readiness — 2026-11-27
- Added provider adapter contract, HTTPS and external secret-reference validation, provider configuration metadata, append-only health history, readiness APIs and Superadmin provider panel.
- Adapter is not registered: health returns `not_configured` without network access; evidence retrieval and deletion remain disabled. PostgreSQL, secret-manager and live provider acceptance pending. No gap status promotion; counts remain 194 IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; GAP-108 remains PARTIAL.

| P154 | GR-07 evidence provider integration readiness | Source delivered — live adapter pending | Provider configuration, external secret references, health readiness, retrieval/deletion contract matrix |


| P155 | GR-07 evidence provider runtime | Source delivered — production provider pending | Provider-neutral runtime, external secret resolver, bounded retries/timeouts, failure classification, retrieval integrity and idempotent deletion contract tests |

## P155 — GR-07 Evidence Provider Runtime — 2026-11-27
- Provider-neutral runtime, secret resolver abstraction, bounded operations and fake-adapter contract tests delivered. P152 retrieval verification and governed deletion exercised against the fake adapter.
- No production provider or secret-manager selected; no live retrieval/deletion claimed. PostgreSQL/API/MFA/RBAC/provider/browser acceptance pending. Gap counts unchanged; GAP-108 remains PARTIAL.


| P156 | GR-07 evidence provider sandbox certification | Source delivered — real provider certification pending | Sandbox-only health/retrieval/digest/size/repeat-delete certification harness and tamper detection |

## P156 — GR-07 Evidence Provider Sandbox Certification — 2026-11-27
- Added strict sandbox-mode and isolated namespace gates, fixture confirmation, health check, remote retrieval digest/size checks, repeat idempotent deletion confirmation and tamper detection.
- Fake adapter only; provider selection, network sandbox, secret manager, PostgreSQL/API/MFA/RBAC/browser acceptance pending. Gap counts unchanged; GAP-108 remains PARTIAL.


## P157 — GR-07 Evidence Provider Onboarding & Certification Readiness — 2026-11-27
- Added provider-neutral dossier gate and tests; only security-review readiness is granted, never production eligibility.
- Real provider adapter and P156 live sandbox certification remain pending approved provider selection and official API/secret-manager details. Gap counts unchanged; GAP-108 remains PARTIAL.

| P157 | GR-07 evidence provider onboarding and certification readiness | Source delivered — provider/security review pending | Provider dossier validator, safe secret references, documented operation requirements, sandbox isolation and production-disabled gate |


## P158 — GR-07 Evidence Provider Upload & Complete Sandbox Lifecycle — 2026-11-27
- Added upload to the runtime adapter contract and an isolated fake-adapter lifecycle certification harness. No real provider/network operation claimed; provider selection and live acceptance pending.
- Gap counts unchanged; GAP-108 remains PARTIAL.

| P158 | GR-07 evidence provider upload and lifecycle | Source delivered — real provider pending | Runtime upload, exact receipt validation, upload/retrieve integrity, idempotent delete certification |


## P159 — GR-07 Provider Approval, Activation Governance & Credential Lifecycle — 2026-11-27
- Added governance state machine with two-role approval, credential rotation and revocation rules. In-memory only; no durable audit or production activation claimed.
- Gap counts unchanged; GAP-108 remains PARTIAL.

| P159 | GR-07 provider approval and credential lifecycle governance | Source contract delivered — durable operations pending | Two-person approval, sandbox certificate gate, secret-reference rotation, audit events and revocation |

| P160 | GR-07 durable evidence-provider governance | Source implementation complete; DB apply and runtime integration pending | P161 |

| P161 | GR-07 authenticated evidence-provider governance operations | Source implementation complete; runtime/database/browser validation pending | P162 |

| P162 | GR-07 runtime assurance, dual-control concurrency, audit integrity and platform role provisioning | Source fixes and opt-in PostgreSQL integration suite added; live DB/build/browser validation pending | P163 |

| P163 | GR-07 target-environment validation readiness | Source readiness delivered; disposable DB/API/browser execution blocked by missing target environment | P124–P126 migration/rollback checks, role/MFA/RBAC readiness, PostgreSQL integration execution plan, environment-safe runbook | P164 |

| P163 | GR-07 target-environment validation readiness | Source readiness delivered; target DB/API/browser execution pending | P124–P126 migration/rollback checks, role/MFA/RBAC readiness and safe runtime runbook |
| P164 | GR-07 PostgreSQL runtime validation guardrails | Source and contract checks delivered; live PostgreSQL execution pending | Read-only test-database governance probe, migration ledger/checksum verifier hardening, disposable DB runbook |

**Latest phase:** P164 source delivery complete; runtime validation remains environment-blocked.

## P165 — GR-07 Authenticated API and Superadmin Acceptance — 2026-11-27
- Added a 21-check source acceptance verifier for platform authentication, persisted permissions, recent-MFA gates, dedicated role actor checks, dual-control approval, sandbox certification, credential rotation, revocation, production-disabled responses and Superadmin workflow coverage.
- Added disposable-environment API/MFA/RBAC/browser acceptance matrix and evidence requirements. Source checks pass; live DB/API/browser tests remain environment-blocked. No gap status promoted; counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding); GAP-108 remains PARTIAL.

| P165 | GR-07 authenticated API and Superadmin acceptance | Source acceptance delivered — live API/MFA/RBAC/browser execution pending | 21 source assertions, route security gates, dual-control and credential lifecycle invariants, Superadmin workflow coverage, runtime acceptance runbook |
| P166 | GR-07 governance revocation safety | Source fix and regression checks complete; live DB/API/MFA/browser validation pending | Explicit 404 for unknown provider on revoke, locked provider-row verification, transactional approval invalidation and audit append, 15 source assertions |

**Latest phase:** P166 source delivery complete; live runtime validation remains environment-blocked. Next: P167 disposable-target negative-path and dual-control runtime acceptance.

## P167 — GR-07 Governance Negative-Path & Dual-Control — 2026-11-27
- Fixed the durable repository's missing-provider revoke path: locked row existence is checked before any mutation, approval cleanup or audit append.
- Added deterministic adapter-backed tests for no-mutation 404 path, existing-provider revoke, approval invalidation, audit append, sandbox gate, distinct-role approval and duplicate actor/role rejection.
- P167 contract 17/17 and source verifier 12/12 pass. Live PostgreSQL lock/concurrency, API/MFA/RBAC and browser execution remain pending target environment. Gap totals unchanged; GAP-108 remains PARTIAL.

| P167 | GR-07 governance negative-path and dual-control | Source contract delivered; PostgreSQL/API/browser runtime pending | Repository missing-provider fail-closed, revocation atomicity, dual-role approval regression, deterministic adapter probe and target runtime runbook |

**Latest phase:** P167 source delivery complete; live runtime validation remains environment-blocked. Next: P168 executable API/database acceptance harness and evidence capture.


## P168 — GR-07 Executable PostgreSQL Acceptance — 2026-11-27
- Added an opt-in PostgreSQL suite with explicit disposable-target acknowledgement and production-like database-name rejection.
- Added no-mutation unknown-provider revoke, duplicate actor/role, concurrent distinct-role approval, revocation cleanup and append-only audit-chain scenarios.
- Source verifier is registered. Live PostgreSQL, authenticated HTTP/MFA/RBAC and Superadmin browser execution remain pending.
- No gap status changes; GAP-108 remains PARTIAL.

| P168 | GR-07 executable PostgreSQL acceptance | Source harness delivered; live database/API/browser runtime pending | Disposable DB safety gate, unknown-provider no-mutation, duplicate actor/role, concurrent dual-control, revoke cleanup and audit-chain integration suite |

**Latest phase:** P168 source delivery complete; live PostgreSQL/API/browser validation remains environment-blocked. Next: P169 authenticated API/MFA/RBAC runtime acceptance.


## P169 — GR-07 Authenticated API, MFA & RBAC Acceptance — 2026-11-27
- Added focused middleware tests for bearer authentication, revoked/expired sessions, inactive users, missing/stale/recent MFA and persisted permission denial.
- Added an opt-in disposable-target HTTP harness for 401/403/200 acceptance paths; it refuses production-like hosts and never prints bearer tokens or response bodies.
- Added P169 source verifier, runbook and release-preflight requirements. Live HTTP execution still requires disposable API, test sessions and secure token injection; Vitest execution requires installed dependencies.
- No gap status changes. GAP-108 remains PARTIAL; production activation remains disabled.

| P169 | GR-07 authenticated API, MFA and RBAC acceptance | Middleware tests and guarded HTTP harness delivered; live HTTP execution pending disposable API/test identities | Auth/session/MFA/RBAC unit tests, 401/403/200 HTTP matrix, token-safe evidence handling, release gate |

**Latest phase:** P169 source delivery complete; live HTTP/MFA/RBAC and P168 PostgreSQL execution remain environment-blocked. Next: P170 Superadmin browser acceptance and integrated runtime evidence.


## P170 — GR-07 Superadmin Browser Acceptance — 2026-11-27
- Added Superadmin Provider Governance UI contract suite (9/9) and source verifier (15/15).
- Covered tab mount, registry, audit, dossier, sandbox digest, dual-control decision, rotation/revocation confirmation, no raw credential entry and production-disabled messaging.
- Added operator browser runbook for two distinct platform identities and disposable runtime.
- Actual Vite build/browser execution and P168/P169 live integrations remain pending dependencies and disposable services.
- No gap status changes. 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-108 remains PARTIAL.

| P170 | GR-07 Superadmin browser acceptance | UI source contract delivered; browser runtime pending | UI contract tests, build, two-role browser flow, rotation, revocation, audit evidence |

**Latest phase:** P170 source/UI acceptance complete. Next: P171 integrated disposable runtime orchestration and evidence collection.


## P171 — GR-07 Integrated Disposable Runtime Acceptance — 2026-11-27
- Added explicit opt-in runner for P168 PostgreSQL, P169 auth/MFA unit and P169 HTTP acceptance.
- Added strict disposable database/API target validation and API liveness gate.
- Added sanitized owner-only runtime evidence output; no migrations or production activation.
- Source verifier 16/16 PASS; target safety tests 4/4 PASS; no-opt-in runner safely skips.
- Live DB/API integration not executed; no gap status changes.
- Latest known gaps: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P171 | GR-07 integrated disposable runtime acceptance | Runtime orchestrator delivered; live run pending | Target safety, API liveness, P168 PostgreSQL, P169 auth/MFA and HTTP acceptance |

**Latest phase:** P171 source/runtime orchestration delivered. Next: P172 live runtime execution readiness and evidence reconciliation.


## P172 — GR-07 Runtime Readiness Audit — 2026-11-27
- Added read-only PostgreSQL audit, exact migration ledger checksum comparison, governance table checks, API liveness and dependency readiness.
- P172 source verifier 13/13 PASS; contract tests 6/6 PASS.
- Actual audit result BLOCKED: no pnpm, psql, DATABASE_URL, API origin or app dependencies in execution environment.
- No DB queries/writes were attempted; no gap status changes.
- Latest known gaps: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P172 | GR-07 runtime readiness audit | Read-only audit delivered; live target blocked | PostgreSQL ledger, governance tables, API health, dependency readiness |

**Latest phase:** P172 readiness tooling delivered. Next: P173 disposable environment provisioning/readiness completion and live evidence collection.


## P173 — GR-07 Disposable Environment Provisioning — 2026-11-27
- Added isolated PostgreSQL 16/PostGIS + Redis compose project with loopback-only ports 55432/56379 and a dedicated named volume.
- Added explicit opt-in provisioner; start/status/stop only, stop retains the volume.
- Added live acceptance orchestration, gated on API liveness, successful P172 readiness and all five P169 test sessions.
- P173 source verifier: 18/18 PASS. P172/P171/P168/P169/P165/P170 source checks and tests remain passing.
- Docker CLI is unavailable here; no containers, migrations, API or live integrations were executed.
- No gap status changes. Latest known counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

| P173 | GR-07 disposable environment | Provisioning delivered; runtime blocked | Disposable PostgreSQL/Redis, migration, API health, P168/P169 live acceptance |

**Latest phase:** P173 tooling delivered. Next: P174 execute disposable stack on Docker-capable runtime, complete live evidence and reconcile only evidence-backed gaps.


## P174 — GR-07 Runtime Prerequisite Doctor — 2026-11-27
- Added read-only toolchain, dependency, lockfile, migration inventory, target, test-session, port and API health checks.
- Added sanitized owner-only evidence and explicit BLOCKED vs FAIL classification.
- P174 source verifier is expected to be reported after execution; live environment remains blocked because Docker, Compose, pnpm, psql and dependencies are absent; no pnpm lockfile exists.
- No gap status changes. Carry forward 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

| P174 | GR-07 runtime doctor | Source tooling delivered; runtime blocked | Toolchain, reproducible dependencies, DB/API target, migration and acceptance preflight |

**Latest phase:** P174. Next: resolve lockfile/package installation governance, provision the disposable environment and run live P168/P169 evidence.


## P175 — GR-07 Workspace Dependency Reproducibility — 2026-11-27
- Confirmed root package manager pin `pnpm@10.0.0`, workspace globs and absence of `pnpm-lock.yaml`.
- Added strict shared-workspace `.npmrc`, read-only manifest audit and explicit opt-in Corepack lockfile generator (`--lockfile-only --ignore-scripts`, refuses overwrite).
- Manifest audit: 6 workspace manifests, 6 unique package names, 0 structural errors. P175 verifier: 13/13 PASS; docs: 241 files PASS; release preflight PASS.
- No dependency resolution or install performed; lockfile readiness remains BLOCKED pending approved registry/network resolution and review.
- Runtime remains blocked (no pnpm, Docker, psql or dependencies). No gap status changes; 194 IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding.

| P175 | GR-07 dependency reproducibility | Policy and tooling delivered; lockfile blocked | Workspace audit, pinned package manager, reviewed lockfile, frozen install |

**Latest phase:** P175. Next: approved lockfile generation/review, clean frozen install, then disposable DB/API live acceptance.


## P176 — GR-07 Approved Lockfile Resolution & Clean Installation

- Added registry-origin and lockfile integrity/credential structural audit with SHA-256 evidence.
- Added owner-approved HTTPS registry gate and pinned pnpm 10.0.0 frozen-install runner; dependency lifecycle scripts disabled.
- P176 source verifier: 12/12 PASS (to be executed during verification).
- No registry access, lockfile generation, install, build, DB/API/browser acceptance performed. Runtime remains BLOCKED.
- Gap counts unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P176 | GR-07 approved lockfile and clean install | Safe tooling delivered; execution blocked | Approved registry, lockfile audit, frozen install, workspace builds |

**Latest phase:** P176. Next: obtain explicit registry approval, generate and review the real lockfile, then run frozen install and workspace builds before disposable live acceptance.


## P177 — GR-07 Workspace Manifest Integrity & Dependency Graph Audit

- Offline audit: 6 manifests, 5 workspace packages, 0 internal dependency edges, acyclic graph, 0 warnings/errors.
- Source verifiers: P177 11/11, P176 12/12, P175 13/13 PASS.
- Dependency resolution/install/build remain BLOCKED because pnpm-lock.yaml and approved registry access are absent.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P177 | GR-07 workspace manifest and dependency graph audit | Offline audit delivered; resolution blocked | Approved lockfile, frozen install, builds/typechecks |

**Latest phase:** P177. Next: P178 — approved lockfile resolution/review and clean workspace build readiness, conditional on explicit registry approval.


## P178 — GR-07 Approved Lockfile Generation Gate & Dependency Policy Audit

- Offline dependency inventory: 6 manifests, 33 dependency names, 8 shared dependency names.
- Five shared dependency spec differences flagged for human review; no automatic version changes.
- Added two-flag owner approval lockfile generator using pinned pnpm 10.0.0, lockfile-only mode, no lifecycle scripts, and P176 post-generation audit.
- Verifiers: P178 14/14, P177 11/11, P176 12/12, P175 13/13 PASS.
- Actual registry resolution/install/build remains NOT RUN; approval and lockfile absent.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P178 | GR-07 lockfile generation gate and dependency policy audit | Offline audit/tooling delivered; resolution blocked | Owner-approved lockfile, human review, frozen install, builds |

**Latest phase:** P178. Next: P179 — approved lockfile resolution/review and frozen install/build, conditional on explicit owner registry approval.


## P179 — GR-07 Workspace Build Readiness & Controlled Build Runner

- Offline build readiness: API, Superadmin, storefront, POS desktop and customer mobile 5/5 have expected scripts/configs.
- Added sequential, explicitly opt-in build/typecheck runner requiring lockfile and pinned pnpm.
- Mobile typecheck is covered; tenant config generation is not misrepresented as a native production build.
- Verifiers: P179 12/12, P178 14/14, P177 11/11, P176 12/12, P175 13/13 PASS.
- Actual builds/install remain NOT RUN; pnpm lockfile absent and registry approval not supplied.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P179 | GR-07 workspace build readiness and controlled runner | Offline readiness delivered; builds blocked | Approved lockfile, frozen install, actual build/typecheck |

**Latest phase:** P179. Next: P180 — deterministic lockfile review evidence and post-install build verification, conditional on explicit registry approval.

## P180 — GR-07 Lockfile Approval Evidence & Build Verification

- Added a fail-closed approval evidence validator bound to the exact lockfile SHA-256.
- Evidence requires named reviewer, timestamp, change reference, pinned pnpm 10.0.0, HTTPS credential-free registry origin, dependency decisions, security/lifecycle/license reviews and rollback confirmation.
- Added a review template and controlled install/build runbook; no dependency manifests changed and no lockfile fabricated.
- P180 source verifier 15/15 PASS; approval validator correctly BLOCKED because lockfile/evidence are absent.
- No registry resolution, install, build, typecheck or runtime acceptance. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P180 | GR-07 lockfile approval evidence and build verification | Offline controls delivered; approval blocked | Approved lockfile, frozen install, actual builds/typechecks |

**Latest phase:** P180. Next: P181 — approved frozen install execution and workspace build remediation, only after owner approval and environment readiness.
## P181 — GR-07 Approved Frozen Installation & Workspace Build Remediation

- Added explicit opt-in frozen-install runner requiring P180 approval evidence and exact lockfile SHA match.
- Frozen install uses pinned Corepack pnpm 10.0.0 with lifecycle scripts disabled and writes install evidence.
- Added build runner that requires successful install evidence and rechecks lockfile and approval hashes before invoking P179 build targets.
- P181 offline verifier checks source safety gates; no registry/install/build executed because approval evidence and lockfile are absent.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P181 | GR-07 frozen install and workspace build remediation | Execution gates delivered; external approval blocker | Owner-approved lockfile, frozen install, actual builds/typechecks |

**Latest phase:** P181. Next: P182 — dependency lockfile review execution and build-failure remediation after approval.
## P182 — GR-07 Dependency Review Completion & Build Failure Remediation

- Generated declaration-level dependency inventory: 6 manifests, 33 dependency names, five shared dependency spec drifts.
- Flagged `@types/react`, `@types/react-dom`, `react`, `typescript`, and `vite` with per-workspace declarations.
- Added hash-bound human review approval template and validator. P181 frozen-install runner now requires P182 approval as well as P180 lockfile approval.
- No package versions changed; no lockfile, registry resolution, install or build executed.
- P182 source verifier: 23/23 PASS. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P182 | GR-07 dependency review and build remediation | Offline inventory and approval gate delivered; human review pending | Approve five dependency drifts, resolve lockfile, install and run builds |

**Latest phase:** P182. Next: P183 — approved dependency decisions, lockfile generation and controlled install/build execution when owner approval is available.
## P183 — GR-07 Approved Dependency Decisions & Installation Readiness

- Added offline readiness audit for Node/Corepack/pnpm pin, lockfile, P180 and P182 approvals, five workspace dependency directories and successful frozen-install evidence bound to current lockfile.
- Hardened P182 validator against duplicate/malformed dependency decisions and requires per-workspace rationale for retained drift.
- Readiness audit: BLOCKED with 8 prerequisites; Node 22.16.0, Corepack 0.32.0 and package-manager pin are ready.
- P183 source verifier: 19/19 PASS; P182 23/23, P181 21/21, P180 14/14, P179 12/12 PASS.
- No registry, install or builds. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P183 | GR-07 dependency approval and installation readiness | Offline gate delivered; owner evidence and lockfile pending | Approve dependency decisions, generate lockfile, frozen install, workspace builds |

**Latest phase:** P183. Next: P184 — owner-approved dependency/lockfile execution and workspace build remediation when approvals are supplied.
## P184 — GR-07 Dependency Approval Closure

- Added source declaration closure audit for five shared dependency drifts and twenty declaration rows; inventory is CURRENT with zero stale rows.
- P178 lockfile generator now invokes P182 human dependency approval validator before registry resolution.
- P184 verifier: 17/17 PASS; P183 19/19, P182 23/23, P181 21/21, P180 14/14, P179 12/12 PASS.
- Lockfile generation correctly blocked without owner registry approval. No registry, install or build executed.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P184 | GR-07 dependency approval closure | Source consistency current; human approval pending | Approve dependency decisions, generate and review lockfile, install, build |

**Latest phase:** P184. Next: P185 — owner-approved dependency and lockfile execution; then frozen installation and workspace build remediation.
## P185 — GR-07 Dependency Approval Execution

- Added owner completion templates for P182 dependency decisions and P180 lockfile approval; templates are explicitly pending and contain no fabricated approvals.
- Added consolidated P185 readiness audit covering dependency approval, lockfile evidence and all five workspace dependency installations.
- P185 verifier: 16/16 PASS; P184 17/17, P183 19/19, P182 23/23, P181 21/21, P180 14/14, P179 12/12 PASS.
- Readiness result: OWNER_ACTION_REQUIRED. No registry resolution, lockfile generation, installation or builds.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P185 | GR-07 dependency approval execution | Owner decisions and lockfile approval pending | Complete human approvals, generate/review lockfile, frozen install and builds |

**Latest phase:** P185. Next: P186 — dependency lockfile execution after owner approvals; otherwise continue offline remediation and build-readiness tooling without bypassing gates.
## P186 — GR-07 Workspace Build Preflight

- Added preflight for P182/P180 approvals, real lockfile, frozen-install evidence hashes, workspace manifests, required scripts and dependency installation.
- Audited all five workspaces and emitted the explicit P179 command matrix.
- P186 verifier: 18/18 PASS; P185 16/16, P184 17/17, P183 19/19, P182 23/23, P181 21/21, P180 14/14, P179 12/12 PASS.
- Preflight status BLOCKED with nine blockers. Node 22.16.0, Corepack 0.32.0 and package manager pin pass; five workspace manifests and required commands exist. No registry, lockfile, install or build executed.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P186 | GR-07 workspace build preflight | Audit delivered; owner approvals/install pending | Resolve approval gates, create reviewed lockfile, frozen install and execute build matrix |

**Latest phase:** P186. Next: P187 — dependency approval/lockfile execution when authorized; otherwise continue offline source hardening without bypassing gates.
## P187 — GR-07 Approval Evidence Integrity

- Added P187 provenance/completeness audit binding P182 owner template to semantic and exact inventory file hashes; verifies P182/P180 templates cover exactly five drift groups and approval confirmations remain safely pending.
- P187 verifier: 15/15 PASS; P186 18/18, P185 16/16, P184 17/17, P183 19/19, P182 23/23, P181 21/21, P180 14/14, P179 12/12 PASS.
- P187 audit reports OWNER_APPROVAL_REQUIRED with zero template integrity errors. P182/P180 validators remain BLOCKED; no owner approvals, registry, lockfile, install or build.
- Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P187 | GR-07 approval evidence integrity | Template provenance checks delivered; human approvals pending | Owner dependency decisions, authorized lockfile generation, review, frozen install and builds |

**Latest phase:** P187. Next: P188 — dependency approval closure and lockfile generation when owner-authorized; continue offline integrity hardening if approvals remain unavailable.
## P188 — GR-07 Approval Validator Hardening

- P182 now requires exactly one rationale for every affected workspace on `retain-with-rationale`, rejecting missing, duplicate and unexpected workspace entries.
- P180 now requires exact coverage of all current dependency drifts, valid timezone-qualified ISO timestamp, lowercase SHA-256 lockfile digest and a credential-free HTTPS registry origin only.
- Fixed credential scanner false-positive matching across JSON property boundaries while preserving credential checks.
- P188 validator regression: 12/12 PASS; source verifier 14/14 PASS. P187 15/15, P186 18/18, P185 16/16, P184 17/17, P183 19/19, P182 23/23, P181 21/21, P180 14/14, P179 12/12 PASS.
- All temporary fixtures removed. No owner approval, registry, lockfile, install or build. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P188 | GR-07 approval validator hardening | Offline validator regression complete | Owner decisions, authorized lockfile, frozen install and builds |

**Latest phase:** P188. Next: P189 — approval/lockfile execution readiness and dependency-resolution handoff; actual execution remains gated on human approval and registry authorization.
## P189 — GR-07 Dependency Resolution Execution Readiness

- Added unified P182 → lockfile → P180 → P181 evidence-chain preflight, five-workspace readiness checks and a post-install hash-bound evidence verifier.
- Added isolated offline evidence-chain regression tests: 7/7 PASS; P189 source verifier: 12/12 PASS.
- Readiness correctly BLOCKED with 10 blockers: P182 owner decision absent, real lockfile absent, P180 owner approval absent, both approval files absent, P181 frozen-install evidence absent, and node_modules absent across five workspaces.
- Node 22.16.0, Corepack 0.32.0, root pnpm@10.0.0 pin, all five workspace manifests and required scripts pass.
- No registry, lockfile generation, install or build performed. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P189 | GR-07 execution readiness | Unified audit and evidence verifier delivered; prerequisites blocked | Owner approvals, authorized real lockfile, frozen install and workspace builds |

**Latest phase:** P189. Next: P190 — owner approval package and authorized lockfile generation handoff hardening, with execution still gated on explicit human approval and registry authorization.
## P190 — GR-07 Owner Approval Package & Lockfile Generation Handoff

- Added P190 pending owner authorization template bound to P182 inventory semantic/file hashes, P182 approval SHA-256 and all six package manifests.
- Added strict generation authorization validator requiring owner, timezone-qualified timestamp, change reference, exact HTTPS registry origin, explicit scope, network approval, lockfile overwrite decision and rollback confirmation.
- Added opt-in lockfile-only generation gate using pinned pnpm@10.0.0 and disabled lifecycle scripts; refuses existing lockfile overwrite and records generated lockfile as `GENERATED_PENDING_REVIEW` for separate P180 review.
- P190 contract tests 8/8 PASS; source verifier 14/14 PASS. Audit correctly OWNER_ACTION_REQUIRED. No registry or lockfile generation.
- Cumulative P189–P179 verifiers pass. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P190 | GR-07 owner authorization and lockfile handoff | Authorization package and protected gate complete; owner action pending | P182 decisions, P190 authorization, real lockfile, P180 approval, P181 install/build |

## P191 — GR-07 Lockfile Impact Review & Approval Closure Readiness

- Added inventory-derived impact matrix for all five shared dependency drift groups and a read-only P190/P182/P180 hash-chain review.
- Added fail-closed checks for missing lockfile/receipt/authorization, stale package manifests, receipt hash mismatch, missing owner approvals and lifecycle/rollback safeguards.
- Added immutable-backup and rollback runbook; lockfile replacement remains disabled.
- P191 contract tests 11/11 PASS; source verifier 13/13 PASS. Evidence remains BLOCKED because no owner approvals, real lockfile or generation receipt exist.
- No registry, lockfile generation, install or build performed. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

| P191 | GR-07 lockfile impact and approval closure readiness | Offline impact/evidence review complete; owner approvals and real lockfile pending | P182 decisions, P190 authorization/receipt, P180 exact-lockfile approval, then P181 frozen install/build |

**Latest phase:** P191. Next: P192 — lockfile provenance, exact dependency resolution diff review and owner sign-off package completeness; execution remains gated on real approved evidence.


## P192 — GR-07 Lockfile Provenance, Resolution Diff & Owner Sign-off

- Added a dependency-free pnpm lockfile v9 structural reader, package importer-vs-manifest comparison, resolution/integrity/peer dependency inventory and exact SHA-256 provenance checks.
- Added P180 owner sign-off completeness checks for security, lifecycle scripts, licenses, peer dependencies, resolution diff and rollback.
- P192 fixture contract tests 14/14 PASS; source verifier 11/11 PASS. Actual evidence audit remains BLOCKED because real lockfile, P190 receipt/authorization and P180 approval are absent.
- No registry, lockfile generation, installation or builds. Gap totals unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

| P192 | GR-07 lockfile provenance, resolved dependency diff and owner sign-off | Structural audit and fixtures complete; real lockfile and owner evidence pending | P182 decisions, P190 authorization/receipt, P180 exact-lockfile sign-off, then separately approved P181 frozen install |

**Latest phase:** P192. Next: P193 — dependency resolution policy, peer compatibility and integrity evidence closure; no registry or install until owner authorization.


## P193 — GR-07 Dependency Resolution Policy, Peer Compatibility & Integrity Evidence

- Added a proposed owner-review-pending policy baseline; no production policy or exception was approved.
- Added peer dependency compatibility checks, conservative caret/tilde/exact range evaluator, registry integrity metadata review, multiple-version review and direct/transitive package inventory.
- P193 fixture contract tests 12/12 PASS; source verifier 13/13 PASS. Real lockfile audit BLOCKED because `pnpm-lock.yaml` is absent and policy approval is pending.
- No registry, lockfile generation, install or build performed. Gap totals unchanged: 194 IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. GAP-108 remains PARTIAL.

| P193 | GR-07 resolution policy, peer compatibility and integrity evidence | Offline policy tooling complete; owner policy approval and real lockfile pending | P190 authorization/receipt, actual lockfile, P180 exact lockfile review, policy owner approval, then separately authorized P181 frozen install |

**Latest phase:** P193. Next: P194 — dependency graph reachability, lockfile consistency and security evidence handoff; remain offline until approval.

| P194 | GR-07 dependency graph reachability & security evidence handoff | Source delivered - real lockfile/evidence pending | Importer-rooted graph traversal, orphan/unresolved reference detection, snapshot metadata parity and hash-bound SBOM/advisory intake |

| P195 | GR-07 workspace importer coverage & snapshot parity | Source delivered - real lockfile/owner review pending | Six workspace manifests, importer coverage, dependency declaration parity, stale entries, snapshot/package metadata parity and peer-context review |

| P196 | GR-07 dependency decision ledger, exception expiry & approval chain | Source delivered - owner decisions pending | P182 drift ledger, manifest/inventory hash binding, exception expiry and approval-chain integrity |

| P197 | GR-07 approval freshness, revocation & lockfile authorization readiness | Source delivered - owner evidence pending | Freshness/expiry/revocation checks and consolidated P182/P180/P190/P196 readiness |

| P198 | GR-07 lockfile provenance, frozen install & build evidence | Source delivered - execution evidence pending | Generation/install/build receipt validation and chained audit |

| P199 | GR-07 workspace install attestation, dependency integrity & build artifact provenance | Source delivered - local evidence pending | Package reconciliation and artifact provenance validators |

| P200 | GR-07 cross-workspace release evidence matrix | Source delivered - owner/local evidence pending | Six manifest hashes, evidence completeness, readiness blockers and owner handoff |
| P201 | GR-07 evidence remediation and owner decision traceability | Source delivered - owner/evidence pending | Decision freshness, evidence hash/size validation, revocation and audit chain |
| P202 | GR-07 protected evidence store and approval authorization | Source delivered - provider/identity integration pending | Immutable evidence references, role controls, separation of duties and readiness dashboard |
| P203 | GR-07 provider, identity and evidence lifecycle | Source delivered - external integration pending | Claim mapping, lifecycle state machine, provider conformance and operational acceptance |
| P204 | GR-07 integration adapters, audit ledger and evidence workflow | Source delivered - external integration pending | Immutable storage boundary, identity authorization, hash-chained audit, idempotent lifecycle orchestration and reconciliation |\n| P205 | GR-07 durable audit persistence and evidence upload recovery | Source/schema delivered - PostgreSQL/provider acceptance pending | Per-tenant audit chain, transactional delivery outbox, upload intent journal, forced RLS and recovery workflows |\n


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

**Latest phase:** P207. Next: P208 — provider sandbox certification, database-backed worker runtime acceptance, API permission integration and outbox delivery/repair evidence; production remains gated on security approval.

## P208 — GR-07 Evidence Provider Sandbox Certification and Worker Health

- Delivered an HTTPS-only evidence provider HTTP client with conditional PUT, idempotency, immutable version HEAD, SHA-256/content-length validation and version-specific deletion guards.
- Added a local HTTP mock-provider conformance suite covering conditional write, exact metadata, immutable version conflicts, legal hold, retention and version-specific delete behavior.
- Added a guarded sandbox runner that requires explicit opt-in, tenant/provider context and PostgreSQL persistence; generated certifications and individual checks are append-only and production_enabled=false.
- Extended the P207 integrity worker with per-tenant RUNNING/IDLE/DEGRADED heartbeat upserts and added permission-protected provider-certification and worker-health APIs.
- P208 contract tests: 11/11 PASS; P208 verifier: 10/10 PASS. P198-P208 cumulative contracts: 189/189 PASS; all 11 phase verifiers PASS. Six JavaScript syntax checks PASS.
- No real provider credentials, sandbox certification, PostgreSQL migration apply/RLS runtime, worker restart/multi-worker or API permission integration was run. Production remains disabled and operational readiness remains BLOCKED.
- Product gaps remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. No product gap ID status changed.

| P208 | GR-07 evidence provider sandbox certification and worker health | Source/mock-provider/API/schema delivered; real provider/database acceptance pending | P209 provider approval/rotation/revocation controls, worker/outbox incident response and operational recovery evidence |

**Latest phase:** P210. Next: P211 — enforce the P210 provider gate across provider adapters, schedule incident SLA evaluation and notification delivery, automate expiry cleanup, and integrate audited break-glass checks into protected actions.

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

## P211 — GR-07 Provider Gate Enforcement and Governance Automation

- Added fail-closed provider operation authorization for registry status and P210 emergency-disable state, with exact tenant/provider/action/expiry break-glass override and append-only access evidence.
- Added a governed evidence-object client wrapper authorizing every PUT, HEAD and version-specific DELETE; complete production adapter coverage remains a runtime acceptance task.
- Added scheduled tenant processing for incident SLA evaluation, idempotent escalation enqueue, emergency-control/grant expiry, and optional HTTPS webhook delivery with bounded retries, durable leases and receipts.
- Added P211 migration, protected API, worker, six focused tests and source verifier. Tests/verifier are authored but not executed in this GitHub-only phase.
- PostgreSQL/RLS, API build, provider consumer wiring, scheduler restart/overlap, webhook delivery and break-glass E2E remain pending; readiness BLOCKED.
- Product gaps unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. No GAP promoted to RESOLVED.

| P211 | GR-07 provider gate enforcement, scheduled SLA/outbox delivery, expiry cleanup and break-glass consumer guard | Source/API/worker/schema delivered; runtime and consumer acceptance pending | P212 — adapter rollout coverage, runtime fault injection and operational acceptance |

**Latest phase:** P211. Next: P212 — complete adapter-by-adapter gate wiring and prove behavior under PostgreSQL, webhook, retry, concurrency and break-glass fault scenarios.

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
- Status: Source/test harness delivered; PostgreSQL/application/provider acceptance pending.
- Scope: Disposable PostgreSQL forced-RLS fixture, registry/control/grant race tests, outcome fixtures and outbound HTTP inventory.
- Next: P214 — complete adapter call-site review and close reachable provider gate bypasses.


## P214 — GR-07 Provider Adapter Gate Enforcement
- Status: Source integration delivered; tests/build/database/provider acceptance pending.
- Scope: Gate-required refund dispatch/reconciliation and payment-status adapters; six worker/service paths wired.
- Next: P215 — worker-level gate acceptance, denied-attempt evidence and operation-history completeness.


## P215 — GR-07 Provider Denial Evidence and Worker Acceptance
- Status: Source/schema/tests delivered; PostgreSQL/runtime/provider acceptance pending.
- Scope: Append-only denial events, DENIED history projection, worker gate contracts and full dispute-poll I/O gate.
- Next: P216 — provider worker sandbox fault injection and outcome reconciliation evidence.


## P216 — GR-07 Provider Operation Correlation and Fault Injection
- Status: Source/test contracts delivered; runtime/provider log correlation pending.
- Scope: Correlation UUID propagation to provider requests and fault-injection contracts.
- Next: P217 — provider health/circuit-breaker controls and governed retry suppression.


## P217 — GR-07 Provider Circuit Breaker and Retry Suppression
- Status: Source/schema/tests delivered; migration and runtime acceptance pending.
- Scope: Tenant/provider circuit state, half-open probe ownership, governed I/O suppression and immutable circuit events.
- Next: P218 — end-to-end emergency control and break-glass race acceptance.


## P218 — GR-07 Emergency Control and Break-Glass Race Acceptance
- Status: Integration harness delivered; PostgreSQL execution pending.
- Scope: Actual P212 repository, forced-RLS fixture, emergency disable/re-enable and break-glass revocation races.
- Next: P219 — provider operational readiness, monitoring and incident evidence.


## P219 — GR-07 Provider Operational Readiness and Monitoring
- Status: Source/API/tests delivered; migration and runtime acceptance pending.
- Scope: Tenant-scoped readiness endpoint, certification/circuit/worker/incident/outcome aggregation and sandbox-only status.
- Next: P220 — final provider governance acceptance and gap reconciliation.


## P220 — GR-07 Final Provider Governance Acceptance
- Status: Structural source delivery complete; runtime acceptance not executed; production release blocked.
- Scope: Final structural release gate, consolidated acceptance matrix, gap register and launch runbook.
- Next: Execute P208-P219 migrations, P213/P218 PostgreSQL suites, API builds, provider sandbox and security/compliance sign-off before a separate production launch phase.


## P221 — Runtime Validation Foundation
- Added GitHub Actions CI for backend, storefront, superadmin, POS and customer-mobile typecheck/build/test validation.
- Added PostgreSQL 16 disposable databases and a non-superuser/non-BYPASSRLS role for P213/P218 provider RLS/concurrency tests.
- P220 structural gate and P221 CI safety contracts are wired into CI. Workflow execution is pending the first merged run; no tests are claimed as executed here.
- The pnpm lockfile is absent; P222 owns deterministic lockfile generation/provenance and frozen-install enforcement.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding. Production remains blocked.

| P221 | Runtime validation foundation and repeatable CI | Workflow and test environments delivered; actual Actions execution pending | P222 — deterministic dependency lock, migrations, schema integrity and rollback execution |

**Latest phase:** P221. Next: P222 — execute database migration/rollback validation and close dependency provenance blockers.


## P222 — Database Migration and Schema Validation
- Added SHA-256 migration inventory, sequence collision and transaction-boundary checks, plus rollback coverage reporting.
- Added disposable PostgreSQL 16 CI execution for all ordered migrations, exact schema_migrations checksum verification and a second idempotent migration run.
- Added CI lockfile candidate generation, frozen-install verification and artifact upload for review.
- P222 tests and database job are wired but not executed because GitHub Actions allocates no runner (runner_id=0, zero steps). No migration runtime success is claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P222 | Database migration, schema integrity, rollback inventory and dependency reproducibility | Source/CI delivered; runtime and lockfile review blocked | P223 — backend/API runtime acceptance and failure-driven remediation |

**Latest phase:** P222. Next: P223 — backend/API runtime acceptance, lockfile review and remediation of actual failures.


## P223 — Backend/API Runtime Acceptance
- Added dependency-injected liveness/readiness endpoints and mounted them in the real API server. Liveness is independent of PostgreSQL; readiness checks PostgreSQL and sanitizes failure responses.
- Added health endpoint tests and an API route import/mount inventory verifier.
- Added disposable PostgreSQL migration + real API startup + HTTP liveness/readiness smoke workflow.
- CI execution remains blocked by GitHub runner allocation; API build/tests/migrations/HTTP checks are not claimed as executed. Gap counts remain 194 unique / 163 outstanding.

| P223 | Backend/API runtime acceptance and route completeness | Source/tests/CI delivered; runtime blocked | P224 — frontend/mobile build and runtime integration acceptance |

**Latest phase:** P223. Next: P224 — frontend/mobile build and runtime integration acceptance.


## P224 — Frontend and Mobile Runtime Validation
- Added Expo Android export, web/mobile artifact integrity checks and HTTP preview smoke tests for storefront, superadmin and POS renderer.
- CI runner allocation remains blocked; frontend/mobile builds, export and HTTP checks are wired but not executed. No app-store binary/signing is claimed.
- Gap counts unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P224 | Frontend/mobile build and runtime integration acceptance | Source/tests/CI delivered; runtime blocked | P225 — multi-tenant isolation, RBAC, authentication and security acceptance |

**Latest phase:** P224. Next: P225 — execute tenant isolation, RBAC, authentication and security acceptance; close Programme A.


## P225 — Tenant Isolation, RBAC and Security Acceptance
- Added API security headers, disabled X-Powered-By and production HTTPS-only HSTS with unit tests.
- Added a tenant_id table inventory that requires RLS enabled, FORCE RLS and policy coverage, plus a non-superuser/non-BYPASSRLS forced-RLS cross-tenant read/write probe.
- Added authentication, tenant permission, recent-MFA and platform permission contract tests and a disposable PostgreSQL security audit job.
- GitHub Actions runner allocation remains blocked; all security runtime tests and the application-table RLS audit are wired but not executed. No gap is promoted without evidence.
- Gap counts remain 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P225 | Tenant isolation, RBAC, authentication and security acceptance | Source/tests/CI delivered; runtime and independent review blocked | Programme A complete at source-delivery level; runtime acceptance and discovered remediation must continue before Programme B/production |

**Latest phase:** P225. Programme A source/CI delivery complete; runtime certification remains BLOCKED by runner allocation and pending security review.


## P226 — Core Business Workflow Acceptance
- Added executable route/permission/idempotency contract coverage for eight critical supermarket workflows: commerce, public storefront, POS, inventory, procurement, replenishment, delivery and finance.
- Added API mount verification, CI execution and runtime E2E acceptance runbook.
- CI execution remains blocked by runner allocation; no workflow test is reported as passed. Gap counts remain 194 unique / 163 outstanding.

| P226 | Core business workflow acceptance | Source/tests/CI delivered; runtime E2E blocked | P227 — performance and capacity engineering |

**Latest phase:** P226. Next: P227 — performance, capacity and load-test engineering.


## P227 — Performance and Capacity Engineering
- Added bounded loopback-only HTTP load harness, explicit opt-in and strict caps; reports throughput, errors and p50/p95/p99.
- Added CI health endpoint latency/error budgets and bounded load checks against actual API liveness/readiness, plus business-load/soak runbook.
- Runtime execution and measured baseline blocked by runner allocation; gap counts unchanged at 194 unique / 163 outstanding.

| P227 | Performance and capacity engineering | Source/tests/CI delivered; measured baseline blocked | P228 — observability, backup/restore and disaster recovery |

**Latest phase:** P227. Next: P228 — observability, backup/restore and disaster recovery.


## P228 — Observability, Backup and Disaster Recovery
- Added low-cardinality Prometheus request counters/latency histograms/process gauges, disabled by default and protected by bearer token.
- Added AES-256-GCM PostgreSQL backup/restore utility, SHA-256 sidecar, explicit operator approval and restore-to-loopback-disposable-database guard.
- Added metrics/backup tests and disposable PostgreSQL backup/restore + schema-ledger CI workflow.
- CI runner remains unavailable; tests and restore drill are not executed. Gap counts unchanged: 194 unique / 163 outstanding.

| P228 | Observability, backup/restore and disaster recovery | Source/tests/CI delivered; runtime restore drill blocked | P229 — deployment automation and environment promotion controls |

**Latest phase:** P228. Next: P229 — deployment automation and environment promotion controls.


## P229 — Deployment Automation and Environment Promotion
- Added production Compose topology with private API/storefront/admin services, NGINX TLS ingress, read-only filesystems and least-privilege container settings; PostgreSQL/Redis remain managed external dependencies.
- Added immutable image digest, HTTPS, TLS database/cache, JWT separation, metrics token and AI-disabled deployment preflight.
- Added NGINX/Compose validation CI and protected manual staging/production preflight workflow with sanitized immutable image manifest.
- No registry images, deployment hosts, DNS, TLS secrets or approved lockfile configured; no remote deployment claimed. Runner allocation remains blocked. Gap counts unchanged: 194 unique / 163 outstanding.

| P229 | Deployment automation and environment promotion | Manifests/tests/CI delivered; infrastructure promotion blocked | P230 — final release evidence and acceptance gate |

**Latest phase:** P229. Next: P230 — final consolidated release acceptance and evidence gate.


## P230 — Final Release Evidence and Acceptance Gate
- Added consolidated gate for 13 runtime acceptance areas, evidence references, critical/high gap clearance, reviewed remaining gaps, approved lockfile, immutable image provenance and independent production approval.
- Added machine-readable evidence baseline (current statuses NOT_RUN), unit tests, non-blocking readiness report in quality CI and protected manual production release-acceptance workflow.
- Current decision is RELEASE_BLOCKED; runner allocation, runtime evidence, lockfile approval, image provenance, security review, staging deployment and gap review remain outstanding.
- Gap baseline unchanged: 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.

| P230 | Final release evidence and acceptance | Gate and evidence workflow delivered; release correctly blocked | Programme A P221-P230 source implementation complete; runtime remediation required before release |

**Latest phase:** P230. Programme A phase implementation P221-P230 complete. Production release is NOT APPROVED.


## P235 — GitHub Actions Runner Recovery Diagnostics (2026-11-29)
- Added a read-only GitHub Actions REST collector that reads recent main-branch workflow runs and job metadata, then distinguishes runner allocation failure, queue stall, waiting-for-runner, runner-assigned/no-steps and actual step execution.
- Added bounded lookback and queue thresholds, at-most-four concurrent job requests, sanitized JSON output and deterministic mocked-API tests.
- Added a Mac runbook and a non-blocking quality-workflow diagnostics artifact. Diagnostics do not mask build/test failures and do not grant write access to Actions.
- P235 source and CI wiring are delivered; test execution and current live runner diagnosis remain NOT RUN until an authorized runtime is available.
- No product gap is promoted. The P230 baseline remains 194 unique IDs (79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED); 163 outstanding.
- Production remains BLOCKED. The collector can identify an upstream allocation failure but cannot change billing, GitHub service availability, organization policy or runner capacity.

| P235 | GitHub Actions runner allocation recovery diagnostics | Source/tests/workflow/runbook delivered; execution and live diagnosis pending | P236 — restore deterministic dependency provenance and use actual runner evidence to resume runtime acceptance |

**Latest phase:** P235. Source delivery complete; runtime validation remains pending.

## P236 — Workspace Dependency Manifest Integrity

- Added stable SHA-256 fingerprinting of all workspace package manifests, pinned package-manager validation, duplicate package-name detection, workspace dependency resolution checks and lockfile presence/checksum reporting.
- Tests and CI contract are authored/wired; execution pending an available runner.
- GAP-228 remains OPEN because pnpm-lock.yaml is absent; no dependency lock is fabricated.
- Next: P237 — ordered migration inventory and schema integrity hardening.

## P237 — Ordered Migration Integrity

- Added deterministic migration inventory, filename/sequence validation, transaction-boundary checks, per-file and aggregate SHA-256 checksums, and rollback-reference reconciliation.
- Contract tests and strict CI audit are wired but not executed in this environment.
- PostgreSQL migration execution, rollback rehearsal, RLS and concurrency acceptance remain pending.
- Next: P238 — release evidence manifest and verifiable CI evidence chain.

## P238 — Verifiable Release Evidence Manifest

- Added versioned source/CI provenance manifest generation and verification, with sorted SHA-256 file records, aggregate digest, commit/workflow metadata and path/symlink/tamper protections.
- CI contract tests and provenance artifact generation/verification/upload are wired; execution pending an available runner.
- The artifact is source/CI-contract provenance only, not runtime acceptance evidence. P230 release gates remain blocked.
- Next: P239 — reconcile executed CI evidence and remaining release blockers against the master gap register.

## P239 — CI Evidence Reconciliation
- Added read-only GitHub Actions API collection, latest-main workflow decision, per-commit evidence summaries and fail-closed handling of missing/queued/failed runs.
- Added tests and non-blocking CI evidence artifact collection.
- Test execution and actual successful main workflow evidence remain pending; no release gap promoted.
- Next: P240 — dependency lockfile reproducibility and provenance enforcement.

## P240 — Lockfile Reproducibility
- Added pnpm 10 lockfile schema/root-importer audit and exact-byte SHA-256 fingerprint.
- CI runs audit after lockfile generation and before frozen install; contract tests are wired.
- Actual frozen install and reviewed committed lockfile remain pending.
- Next: P241 — API runtime health and readiness acceptance.

## P241 — API Health Acceptance
- Added strict HTTP probes for API /health/live and /health/ready, bounded timeouts, response metadata and fail-closed error handling.
- Contract tests and disposable API CI probe are wired; execution pending.
- Next: P242 — frontend artifact and HTTP delivery acceptance.

## P242 — Frontend Delivery Acceptance
- Added strict HTTP probes for storefront, superadmin and POS renderer previews; requires 200 and valid HTML response.
- Contract tests and live CI preview checks are wired; execution pending.
- Browser-level E2E and physical mobile acceptance remain separate gates.
- Next: P243 — security configuration and secret hygiene acceptance.

## P243 — Security Configuration Posture
- Added static checks for broad workflow permissions, private-key/inline-secret material, privileged containers, host networking and mutable images.
- Contract tests and strict CI posture check are wired; execution pending.
- Independent security review and penetration testing remain release gates.
- Next: P244 — encrypted backup and restore evidence hardening.

## P244 — Encrypted Backup Evidence
- Added offline encrypted backup artifact validation for regular-file status, restrictive permissions, SMBK1 envelope, truncation and SHA-256 sidecar integrity.
- Contract tests and post-backup CI verification are wired; execution pending.
- Authenticated restore, application-data reconciliation and offsite RPO/RTO acceptance remain required.
- Next: P245 — bounded performance and capacity acceptance.

## P245 — Bounded Performance Acceptance
- Extended loopback P227 load harness to persist valid JSON request/latency reports.
- Added evaluator enforcing error-rate, failed-request, p95 and p99 budgets; CI runs and uploads liveness/readiness measurements.
- Live capacity measurements remain pending CI execution; synthetic health endpoint probes are not representative business-load capacity evidence.
- Next: P246 — deployment rollback and recovery acceptance.

## P246 — Deployment Rollback Readiness
- Added versioned rollback-plan validator requiring immutable current/prior service images, database recovery strategy, verified backup for restore, health trigger, bounded observation and independent approval.
- Contract tests wired into CI; staging rollback execution remains pending.
- Next: P247 — tenant isolation and authorization evidence reconciliation.

## P247 — Tenant Isolation Evidence
- P225 audit now persists a restrictive-permission JSON report; P247 evaluator requires full forced-RLS/policy coverage, least-privilege role and cross-tenant read/write isolation.
- Contract tests, runtime evaluation and artifact upload are wired in PostgreSQL security CI; execution pending.
- Next: P248 — core business workflow acceptance and evidence aggregation.

## P248 — Core Business Workflow Evidence
- P226 contract inventory now persists JSON; P248 evaluator requires all eight core commerce/POS/inventory/procurement/replenishment/delivery/finance domains.
- Contract tests and evidence artifact upload are wired; execution pending.
- Static route contracts are not substitutes for real business transaction E2E.
- Next: P249 — master gap register integrity and release blocker reconciliation.

## P249 — Master Gap Register Integrity
- Added a deterministic parser for status-table rows, unique IDs, status counts, duplicates, narrative-only references and stale declared summaries.
- Corrected current table-derived inventory to 180 classified gaps: 72 OPEN, 75 PARTIAL, 31 RESOLVED, 2 DEFERRED; 149 outstanding. Identified 19 narrative-only references requiring classification; some are historical references.
- Tests and strict CI audit are wired; no gap is automatically marked resolved.
- Next: P250 — final release readiness evidence and cumulative acceptance scorecard.

## P250 — Final Release Readiness Scorecard
- Added cumulative scorecard combining P230 release decision, dependency lockfile, migration inventory, security configuration, frontend build artifacts and P249 gap inventory.
- Emits PASS/FAIL/NOT_RUN with fail-closed blockers and keeps production disabled. CI generates and uploads the scorecard non-blockingly.
- Current table baseline: 180 classified gaps (72 OPEN, 75 PARTIAL, 31 RESOLVED, 2 DEFERRED); 149 outstanding; 19 narrative-only references require classification.
- P230 release remains BLOCKED until actual runtime evidence, committed/approved lockfile, full gap review, independent security and staging/rollback approval.
- Next: P251 — remediate outstanding gaps using P250 scorecard evidence.


## P251 — Dependency, CI and Migration Foundation
- Added a strict workspace preflight covering Node 22+, pinned pnpm 10.0.0, workspace globs, discovered package manifests, lockfile v9 importer coverage and ordered migration integrity.
- Added contract tests for valid workspace/lockfile/migrations and missing lockfile, wrong package-manager pin, missing importer/manifest and invalid migration SQL.
- Wired P251 contract tests into application quality CI; strict evidence generation and artifact upload run after CI generates the lockfile candidate and before frozen install.
- The source baseline still has no committed pnpm-lock.yaml. CI candidate generation and frozen install have not been executed in this turn; GAP-228 remains OPEN and GAP-229/GAP-230 remain PARTIAL pending evidence.
- PostgreSQL migration apply/verify/rollback, RLS and concurrency execution remain acceptance gates. No runtime or production pass is claimed.
- Next: P252 — supplier portal and advanced procurement.


## P252 — Supplier Self-Service Portal and Procurement Collaboration
- Added tenant-scoped supplier portal APIs for linked supplier contacts to view their active supplier profile and released purchase orders, inspect order lines and response history, and accept/reject a PO with expected delivery date, supplier reference and comments.
- Supplier identity is resolved from the authenticated tenant user's account email matching an active supplier contact. Draft purchase orders are not exposed. PO responses require recent MFA, are append-only, tenant-RLS protected and idempotency-fingerprint bound.
- Added migration 138 and rollback, source contract tests and CI wiring.
- External supplier account invitation/provisioning, verified-email enrollment, document binary storage/expiry automation, supplier quote submission and supplier portal UI remain open; this phase does not claim those capabilities.
- Database migration, RLS, MFA and API runtime tests are authored/wired but not executed here. No supplier gap is promoted to RESOLVED.
- Next: P253 — Inventory Intelligence and Advanced Stocktake.


## P253 — Inventory Intelligence and Advanced Stocktake
- Stocktake creation can include zero-stock active variant/location combinations, supports blind-count quantity masking and optional database-enforced movement freeze.
- Added explicit cancellation to release a frozen count, batch-level count lines, batch-to-variant quantity reconciliation and idempotent batch-specific variance posting through the inventory movement service.
- Posting checks batch and aggregate snapshot consistency; added migration 139/rollback, API routes, contract tests and CI wiring.
- GAP-083 moved OPEN → RESOLVED at source level. GAP-086 remains OPEN pending PostgreSQL migration/RLS/trigger/concurrency/API runtime execution. Global classified counts: 180 IDs — 71 OPEN, 75 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Nineteen narrative-only identifiers still require classification.
- Next: P254 — POS Security and Terminal Lifecycle.


## P254 — POS Security and Terminal Lifecycle
- Added one-time terminal secret rotation with versioning and audit; sensitive actions require recent MFA.
- Added suspend/resume, lost-device reporting with immediate server-side revocation, and an explicit remote-wipe request marker. Physical device wipe is not claimed and requires a managed-device agent.
- Added configurable idle timeout with enforced idle lock and MFA-protected supervisor unlock; optional cashier/open-shift requirement binds terminal use to the active cash shift.
- Added migration 140/rollback, terminal policy and lifecycle routes, contract tests and CI wiring.
- GAP-087 advanced OPEN → PARTIAL: secret rotation and lost-device server revocation are source-delivered, while physical remote wipe and deployed-device recovery remain. GAP-088 remains PARTIAL; GAP-092 remains OPEN for build/OS/runtime verification. Current counts: 180 IDs — 70 OPEN, 76 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P255 — Physical POS Hardware Integration.


## P255 — POS Hardware Runtime Adapters
- Added ESC/POS receipt encoding for 32/42-column thermal printers, private-LAN TCP printing and allowlisted Linux/macOS serial printing.
- Added ESC/POS cash drawer pulse through the configured receipt printer.
- Added generic serial line-decimal scale reader with stable-sample/tolerance checks, kg/g conversion, calibration factor, offset and tare offset.
- Added private-network host and serial-path allowlists, bounded device config validation, preload IPC and POS renderer controls.
- Added source contract tests and CI wiring. Physical hardware and Electron OS builds remain pending; TCP byte delivery is not proof of physical print output.
- GAP-091 and GAP-117 advanced OPEN → PARTIAL. GAP-116 remains PARTIAL; GAP-118 and GAP-120 remain OPEN. Current counts: 180 IDs — 68 OPEN, 78 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P256 — Offline POS and Synchronization Engine.


## P256 — Offline POS and Synchronization Foundation
- Local event and acknowledgement journal now encrypts each record with OS secure storage, fsyncs writes, enforces pending-event/byte quotas, compacts atomically while preserving sequence, and migrates legacy plaintext journal records when secure storage is available.
- Added encrypted atomic catalogue/price snapshot storage with four-hour expiry and a tenant/store/warehouse/location-bound API snapshot of up to 100 stocked variants with one-unit server quotes and version digest.
- POS can search cached items offline, queue a provisional cash-only offline sale event, print a receipt marked NOT A TAX INVOICE / PENDING SYNC, and retry sync on network restoration and every 30 seconds.
- Important: provisional offline sale is not a posted bill, stock issue or GL journal. P257 will implement server-side re-quote, stock validation, cash-sale posting and operator conflict resolution. Offline card/UPI remains unsupported.
- GAP-122 and GAP-126 advanced OPEN → PARTIAL; GAP-124/GAP-125 remain PARTIAL; GAP-123/GAP-127/GAP-128/GAP-129 remain OPEN. Current counts: 180 IDs — 66 OPEN, 80 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P257 — Complete POS Billing, Payment and Cash Management.


## P257 — Offline Cash Sale Reconciliation and POS Billing Convergence
- Added strict offline cash event validation for snapshot/store ownership, snapshot time, line arithmetic, cash tender total and original cashier shift.
- Server re-quotes current POS prices/tax/currency and rejects changes or unavailable stock as durable conflicts. Billing checkout now accepts expected total/currency guards included in its idempotency fingerprint and checked before bill posting.
- Matching offline cash sales post through the authoritative billing service with cash shift assignment, inventory issue and deterministic bill/tender idempotency. Event inbox stores bill reference/result and processing attempts.
- Added offline conflict list and MFA-protected dismissal with audit reason; POS sync automatically discovers/reconciles server-stored offline sale events.
- Migration 141/rollback, contract tests and CI wiring added. GAP-127 advanced OPEN → PARTIAL; GAP-122 remains PARTIAL. GAP-128 remains OPEN for live DB/RLS/concurrency/E2E.
- Current counts: 180 IDs — 65 OPEN, 81 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P258 — Complete Web Storefront Commerce.


## P258 — Web Storefront Customer Checkout
- Added customer login/MFA, profile loading, local guest cart persistence and guest-to-authenticated server-cart merge.
- Added product search/category filters, cart quantity/removal, delivery address and slot selection, delivery quote preview, coupon and note fields.
- Added COD delivery checkout through server cart/pricing/tax/promotion/stock/delivery/order services, order confirmation/history and cancellation request.
- Added responsive checkout styling and SEO canonical/meta/Store JSON-LD. Tests CI-wired; browser/DB runtime acceptance pending.
- GAP-132/GAP-139/GAP-141/GAP-147/GAP-154 remain PARTIAL with reduced residual scope; GAP-153 remains OPEN for online PSP session/redirect/refund. Guest checkout remains unavailable.
- Current counts unchanged: 180 IDs — 65 OPEN, 81 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P259 — Customer Engagement and Notifications.


## P259 — Customer Address Book and Checkout Integration
- Added authenticated tenant-scoped customer address list/create/update/delete/default APIs, strict field validation and 20-address cap. Customer row locking serializes default changes; deleting a default promotes the most recently updated remaining address.
- Storefront loads and selects saved addresses, supports save/update, set default and delete actions, and uses selected values for server-priced checkout.
- GAP-146 advanced OPEN → PARTIAL. Address geocoding/verification, notification preferences, SMS/email/push and privacy lifecycle remain open.
- Current counts: 180 IDs — 64 OPEN, 82 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P260 — Customer Engagement and Notifications.


## P260 — Customer Engagement and Notifications
- Added authenticated tenant-scoped customer preference read/update API for order updates, promotional email consent and preferred locale. Marketing email preference changes append versioned consent history.
- Added transactional idempotent email/SMS outbox enqueue for order placement, payment confirmation/failure, customer cancellation and store fulfilment status transitions. Delivery is queued only to verified, active customer contacts and respects order-update opt-out.
- Storefront exposes communication preference controls. Existing generic notification worker/provider integration performs delivery only when deployed/configured; this phase does not claim provider delivery or push notifications.
- GAP-155 remains PARTIAL; GAP-167 remains OPEN for push token/provider support and runtime acceptance. Counts remain 180 IDs — 64 OPEN, 82 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P261 — Guest Checkout and Online Payment Initiation Foundation.


## P261 — Hosted Commerce Payment Session Initiation
- Added fail-closed payment adapter configuration: HMAC secret, provider code, fixed return/callback URLs and exact HTTPS checkout-origin allowlist; production URLs require HTTPS.
- Added authenticated payment session creation that validates order/payment ownership and pending state, signs the adapter request, applies a stable idempotency key and bounded timeout, validates returned session/checkout URL/expiry and persists session metadata.
- Web storefront shows online payment only when configured and redirects to the validated hosted checkout. Existing signed callback is required to confirm payment; return redirects alone never settle an order.
- Migration 143/rollback, environment example, contract tests and CI wiring added. Named PSP SDK certification and live provider testing remain pending.
- GAP-153 advanced OPEN → PARTIAL; GAP-139/GAP-147 remain PARTIAL. Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P262 — Guest Checkout and Identity Linking.


## P262 — Guest Checkout and Identity Linking
- Added public guest email/SMS OTP challenge and verification with HMAC code storage, 10-minute expiry, five-attempt cap, destination rate limit and outbox delivery.
- Verified contacts reuse existing active customer identities or create a customer identity with a random unshared password. Existing MFA-enabled accounts must sign in. New guest accounts can set a password through their seven-day guest capability session; password setup state is global to the identity and survives guest-session expiry.
- Guest identity receives tenant membership and customer tenant role. Guest tokens are random and hash-only at rest, tenant/store-scoped, expiring and revocable. Guest order history/detail/cancellation is restricted to the same store and customer identity.
- Guest checkout uses server-authoritative cart, pricing, tax, stock reservation, delivery and COD posting; delivery-slot lookup and idempotent retry are supported. Verified email/SMS contacts are recorded separately from optional alternate-channel fallback consent.
- Migration 144/forward-safe rollback, storefront UX, CORS support, contract tests and CI wiring added. Guest online payment and Expo mobile guest parity remain.
- GAP-139/GAP-147/GAP-153 remain PARTIAL. Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P263 — Mobile Guest Checkout and Payment Return Continuity.


## P263 — Mobile Guest Checkout and Payment Return Continuity
- Expo customer app now supports guest store discovery, local guest cart, email/SMS OTP verification, verified contact consent, COD guest checkout, delivery-slot lookup, GPS address coordinates, same-store guest order tracking/cancellation, password claim and secure guest logout.
- Guest capability is stored in Expo SecureStore and is store-scoped; changing stores revokes/clears the old guest capability and cart. Guest online payment remains disabled.
- Authenticated mobile checkout now requests the configured P261 hosted payment session and opens it via Linking. Session return URL carries payment_id/order_id; Expo universal/custom-link parser stores the return, and after sign-in the app calls a tenant/customer-scoped read-only payment status endpoint.
- App-link host is configured with BRAND_APP_LINK_DOMAIN and must match PAYMENT_ADAPTER_RETURN_URL. Added contract tests and CI wiring.
- No provider sandbox, Expo build/device E2E, OTP delivery, database/RLS or production validation is executed here.
- GAP-147/GAP-153 remain PARTIAL; GAP-139 remains PARTIAL. Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding.
- Next: P264 — Guest Online Payments and Customer Payment Recovery.


## P264 — Guest Online Payments and Customer Payment Recovery
- Guest checkout now accepts COD or online payment through the existing server-authoritative pricing/tax/promotion/stock/delivery/order service. Corrected the P262 guest checkout handoff to pass the validated delivery address and chosen delivery slot.
- Added public, rate-limited payment-adapter capability discovery and guest-token-protected payment-session creation/status APIs. Session creation verifies tenant/store/customer ownership and delegates to P261's signed, HTTPS-origin-allowlisted adapter.
- Web and Expo guest checkout can open hosted online payment and verify return status from the server. Client return does not settle payment; only the signed provider callback can do so.
- Guest cart is retained during pending/failed online attempts; clients can prepare a new idempotency key for a new order after a failed attempt. Same-order expired session renewal, provider SDK certification, refunds/chargebacks and automated reconciliation remain.
- GAP-139/GAP-147/GAP-153 remain PARTIAL with guest online initiation and status continuity added. Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P265 — Payment Expiry, Retry and Reconciliation Recovery.


## P265 — Payment Expiry, Retry and Reconciliation Recovery
- Hosted payment sessions now use serialized attempt claims, a 30-second in-progress lease, 15-second retry cooldown and distinct provider idempotency key per attempt. Active sessions replay; expired sessions can be renewed while the order/payment remain pending.
- Added tenant-scoped session attempt audit table with requesting/ready/failed/expired states, bounded errors, provider session reference and expiry. Authenticated and guest status APIs expose attempt/retry diagnostics.
- Added commerce pending online payment expiry worker. It locks overdue awaiting-payment orders with SKIP LOCKED, releases stock reservations, marks order/payment failed, expires attempts and queues customer notification. Late signed success is flagged for refund review and does not reopen the order.
- Web and Expo can renew an expired hosted payment session. Failed payment requires a new order; same failed payment is not replayed.
- Migration 145/rollback, worker package script, contract tests and docs added. GAP-153 remains PARTIAL. Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P266 — Refund, Cancellation and Chargeback Operations.


## P266 — Commerce Cancellation, Returns and Refund Operations
- Added tenant/customer/store-scoped idempotent cancellation and return requests for authenticated and verified guest customers.
- Store managers can review/approve/reject with an audit note. Eligible unpaid cancellations release reservations and cancel delivery; out-for-delivery requests cannot be silently cancelled.
- Paid online cancellations/returns create full-order refund records and dispatch through the provider-neutral refund adapter. Provider acceptance/unknown/rejection are persisted; signed callback validates provider/event/amount/currency before marking payment/order refunded.
- COD and unavailable/rejected provider paths enter manual review. Manual refund confirmation requires recent MFA, exact amount and cash/bank reference. Unknown provider outcomes cannot be manually double-refunded.
- Added customer web/Expo request UI and superadmin/store operations review panel, migration 146/rollback, contract tests and CI wiring. GAP-139/GAP-147/GAP-153 remain PARTIAL.
- Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P267 — Commerce Chargebacks and Dispute Case Management.


## P267 — Commerce Chargebacks and Dispute Case Management
- Added tenant-scoped order dispute cases linked to settled/refunded commerce payments, orders, stores and customers.
- Added HMAC-signed provider dispute webhook using the existing verifier; maps provider needs_response/under_review/won/lost/closed, validates payment provider reference, amount/currency and stores event identity/payload hash for replay safety.
- Provider status regressions and conflicting event IDs are rejected. Provider is authoritative for won/lost outcomes.
- Store managers can list/detail disputes, attach HTTPS evidence references with SHA-256 hash before deadline and submit evidence. Evidence and transitions require recent MFA. Operators cannot manually mark won/lost.
- Added customer/guest dispute status reads, mobile order detail and storefront dispute status, plus superadmin/store operations panel.
- Migration 147/rollback, contract tests and CI wiring added. GAP-139/GAP-153 remain PARTIAL; chargeback ledger posting, evidence file upload/retention and provider polling remain.
- Current counts: 180 IDs — 63 OPEN, 83 PARTIAL, 32 RESOLVED, 2 DEFERRED; 148 outstanding. Next: P268 — Customer Loyalty and Retention.


## P268 — Customer Loyalty and Retention Foundation
- Added store-scoped loyalty programme configuration, customer points accounts and a forced-RLS append-only ledger with idempotency keys.
- Completed and paid ecommerce orders accrue points transactionally on the store completion transition. COD points are not awarded until completion marks the order paid; online orders require provider-confirmed payment first.
- Store managers configure earning rules and make documented point adjustments with recent MFA. Authenticated and verified guest customers can view store-specific balances and ledger history; storefront now displays rewards.
- Migration 148/rollback, contract tests, CI wiring and verification docs added. GAP-237 is PARTIAL; GAP-238/GAP-239 remain OPEN. Points redemption, expiry, refund reversals, referral campaigns and POS/group wallets remain.
- Current register inventory: 197 unique IDs — 72 OPEN, 91 PARTIAL, 32 RESOLVED, 2 DEFERRED; 165 outstanding. GitHub Actions is manually disabled, so CI/build/database/browser acceptance remains pending.
- Next: P269 — Loyalty Redemption, Referral and Expiry.


## P269 — Loyalty Referrals and Reward Qualification
- Added cryptographically random store-specific referral codes, authenticated and verified-guest referral application, and pending referral attribution. Self-referrals, repeat applications and existing store customers are rejected.
- Referral rewards are not issued at code entry. On the referred customer's first eligible paid-and-completed order, the same transaction awards both parties using append-only idempotent ledger entries and marks the referral rewarded. Account locks use deterministic customer ordering.
- Referral programme activation and bonus points are configurable at store level; storefront shows referral code/invite counts and supports applying a code.
- Migration 149/rollback, contract tests and CI wiring added. GAP-238 advanced OPEN → PARTIAL; GAP-237 remains PARTIAL; GAP-239 remains OPEN.
- Current register inventory: 197 unique IDs — 71 OPEN, 92 PARTIAL, 32 RESOLVED, 2 DEFERRED; 165 outstanding. GitHub Actions remains manually disabled, so CI/build/database/browser acceptance is pending.
- Next: P270 — Loyalty Redemption, Expiry and Lifecycle Completion.


## P270 — Loyalty Redemption, Expiry and Lifecycle Completion
- Added point lots, redemption records and FIFO allocation history. Migration 150 backfills existing positive earn/referral/adjustment ledger entries and enables configurable point expiry and redemption conversion.
- Authenticated and verified guest checkout can quote and redeem points. Checkout validates unexpired balance, programme limits and cart subtotal, distributes the discount over merchandise, recalculates tax, and atomically consumes point lots with immutable ledger and order redemption records.
- Compensating ledger entries restore redeemed points for unpaid cancellation, online payment expiry and confirmed full provider/manual refunds. Unexpired source lots are restored; expired allocations receive a 30-day grace lot.
- Added account-first SKIP LOCKED points-expiry worker and package command; storefront redemption UI, migration/rollback, contract tests and final P251–P270 readiness scorecard.
- GAP-239 advanced OPEN → PARTIAL; GAP-237/GAP-238 remain PARTIAL. Current register inventory: 197 unique IDs — 70 OPEN, 93 PARTIAL, 32 RESOLVED, 2 DEFERRED; 165 outstanding.
- GitHub Actions is manually disabled. CI, TypeScript, migration, PostgreSQL RLS/concurrency, provider/refund and browser E2E are not executed; production remains blocked.
- Next: P273 — select the next critical gap-driven phase from the remaining open register.


## P271 — POS/Mobile Loyalty, Partial Refund Allocation and Campaign Analytics (source implementation delivered; validation pending)
- P271 starts with a store-scoped loyalty campaign analytics read API. It aggregates immutable loyalty ledger entries by type, redemption totals/discounts/reversals, referral qualification states and point expiry totals for a validated date range (maximum 366 days).
- The endpoint is permission-protected by the existing store management permission, verifies the active store inside the tenant transaction, and returns aggregates only (no customer PII).
- P271 source implementation is delivered: customer mobile loyalty balance/quote and authenticated/verified-guest single-store checkout redemption are delivered; POS customer balance/quote and server-quoted, tax-aware POS bill redemption with atomic FIFO point consumption for fully confirmed cash/store-credit tenders are delivered; fully paid POS bills also accrue idempotent store loyalty points at bill posting. Return approval supports bounded partial refund amounts and confirmed partial refunds restore points cumulatively and idempotently. Store-managed campaign CRUD, audience preview, five customer segments and paid order/POS campaign award accrual are now implemented with per-campaign/per-customer caps and idempotent award records. Campaign award clawback is implemented for ecommerce provider/manual and POS provider/cash refunds with spent-point liability, redemption blocking and future-earning offsets. A separate Store Admin app provides campaign authoring, audience preview and aggregate operations reporting. Customer refund history includes ecommerce, POS and late-capture records with loyalty reversal details. Local runtime/database/provider acceptance remains pending; no gap counts are promoted.
- Runtime/typecheck/database/browser acceptance remains pending because GitHub Actions are manually disabled.


### P271 implementation increment — campaign clawback and store operations
- Added tenant-isolated campaign award refund reversal records with cumulative proportional allocation and per-refund idempotency.
- Unspent points are recovered from the original award lot; spent points become account debt, expired points are waived, already-offset earnings are not recovered twice, redemption is blocked while debt remains, and future eligible earnings offset it.
- Ecommerce provider/manual and POS provider/cash refund transactions invoke campaign clawback independently of redemption restoration.
- Added Store Admin campaign workspace and customer-visible ecommerce/POS/late-capture refund history with loyalty reversal detail.
- P271 remains pending local typecheck/build, migration/RLS, concurrency/replay, provider and cross-channel acceptance. No gap counts are promoted.


## P272 — Finance Posting Outbox and Source Reconciliation (source implementation delivered; validation pending)
- Added tenant/store-scoped durable finance posting outbox events with immutable source identity/fingerprint, forced RLS, append-only attempt history and source idempotency.
- Enqueued ecommerce completed/paid order sales, POS bill sales, confirmed POS refunds and confirmed ecommerce refunds in the corresponding source transaction. Existing synchronous POS journals remain compatible; the worker converges on the same unique source journal.
- Added a multi-tenant worker with SKIP LOCKED claims, lease fencing, bounded exponential retries, dead-letter handling, manual MFA requeue with mandatory operator reason and stale lease recovery.
- Added partial ecommerce refund journal posting with cumulative tax-component rounding, plus finance outbox summary/attempt history, missing-source reconciliation and MFA-protected recovery APIs. The Store Admin workspace includes a Finance Outbox tab for operational visibility and recovery.
- GAP-211 and GAP-214 advance OPEN → PARTIAL. Counts from the register: 197 unique IDs (68 OPEN, 95 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding). No gaps are marked RESOLVED.
- Migration, worker, contract test and documentation are committed. Local TypeScript/build, PostgreSQL/RLS, multi-worker/restart, source-to-ledger and provider acceptance remain pending. GitHub Actions remain manually disabled.


## P273 — GRN FIFO Cost Capture and Automatic COGS (source implementation delivered; validation pending)
- GRN receipts capture purchase-order unit price/currency into FIFO cost layers. Batch stock seeds existing batch layers; non-batch stock uses new tenant/location-scoped layers.
- Non-batch issue/write-off/transfer-out consumes FIFO layers; uncovered stock remains explicitly uncosted. Transfer-in carries source weighted cost.
- POS and ecommerce journals add balanced COGS/inventory lines only when all linked issue quantities have complete same-currency cost evidence. Incomplete costing defers the finance outbox item.
- GAP-217 advances OPEN → PARTIAL. Weighted-average roll-up, landed-cost variance, opening-stock intake/backfill, return COGS reversal and runtime acceptance remain. Inventory: 197 IDs — 67 OPEN, 96 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding.
- Migration/rollback, source contract and docs added. Local validation remains pending; GitHub Actions remain manually disabled.


## P274 — Platform Finance Ledger, GST and Refund Settlement (source implementation delivered; validation pending)
- Added a separate platform ledger with a seeded chart of accounts, immutable journal headers/lines, deferred database-level balanced-journal enforcement and idempotent posting for subscription invoices, confirmed payments, credit notes and confirmed refund settlements.
- Added platform legal/GST settings, effective-dated SAC rate rules with source references, tenant billing profiles and immutable invoice tax snapshots for numeric place-of-supply state and CGST/SGST/IGST components. Invoice tax is calculated server-side; an optional caller-provided amount is checked for exact equality.
- Added cumulative proportional tax allocation for credit notes, refund-payable and refund settlement accounting, provider-signed callbacks, platform finance reports, GSTR-1 invoice/credit-note detail data, invoice administration and IRP/GSP submission queue/callback lifecycle.
- GAP-225 advances OPEN → PARTIAL. Live IRP/GSP network integration, statutory filing, cancellation and professional tax/legal review remain outstanding. GAP-226 remains OPEN for runtime and acceptance testing. Typecheck/build, migrations/rollback, RLS/security, concurrency and browser/provider acceptance were not run; GitHub Actions remain manually disabled.
- Current register: 197 IDs — 66 OPEN, 97 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. Next: P275 — subscription renewal, dunning and recovery communications (GAP-221/222/227).


## P275 — Subscription renewal, dunning and lifecycle automation (source implementation delivered; validation pending)
- Tenant billing preferences cover auto-renew, renewal notice days and grace days. Disabling auto-renew schedules period-end cancellation; already-issued invoices remain payable.
- Added monthly/yearly renewal invoice scheduler through P274 GST/ledger posting, idempotent renewal/dunning email queueing, overdue/grace/suspension transitions, trial expiry, cancellation, tenant suspension and payment-triggered reactivation.
- Added immutable billing event history, operations reporting/dashboard, tenant billing preferences UI, scheduler worker and contract coverage for month-end periods and dunning stage selection.
- P274 carryover fixes: numeric GST state code validation and credit-note idempotency replay/conflict protection.
- GAP-227 advances OPEN → PARTIAL. GAP-221/222 remain PARTIAL due to proration and provider/runtime acceptance. Current register: 197 IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. No local validation or provider delivery was run; GitHub Actions remain disabled.
- Next: P276 — mid-cycle subscription plan proration and adjustment accounting (GAP-221).


## P276 — Mid-cycle plan upgrade/downgrade proration (source implementation delivered; validation pending)
- Added auditable plan-change records and subscription/proration invoice classification.
- Immediate upgrades create a GST-calculated proration invoice and apply the target plan only after confirmed payment. Immediate downgrades issue a proportional GST-aware credit note against the paid current-period invoice and post refund-payable ledger entries.
- Unpaid periods and already-issued renewal invoices are protected: the change is scheduled after the committed period. P275 billing worker applies scheduled changes before the next renewal invoice; cancellation intent cancels queued changes.
- Added idempotency, pending-change exclusion, history API, Superadmin controls, Store Admin invoice visibility and month-end/proration contract tests. Hosted checkout and refund-provider settlement remain pending.
- GAP-221 remains PARTIAL pending runtime/payment-provider and statutory acceptance. Register: 197 IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. No validation run; GitHub Actions remain disabled.
- Next: P277 — subscription lifecycle acceptance hardening and plan-change/refund recovery.


## P277 — Subscription refund failure recovery and webhook integrity (source implementation delivered; validation pending)
- Added signed provider refund-failure callback, normalized failure code, failure timestamp, event hash and entity linkage.
- Refund callback replays are bound to provider event ID + payload hash + refund attempt. Exact duplicates are idempotent; payload/entity conflicts and contradictory terminal states fail closed.
- Failed refund attempts release reserved credit-note amount and may be retried as a new attempt with a new idempotency key. Settled attempts cannot be reversed.
- Finance invoice detail and Superadmin expose provider/refund status and failure reason.
- GAP-225 remains PARTIAL; GAP-226 remains OPEN pending local/runtime/DB/browser validation. Register: 197 IDs — 65 OPEN, 98 PARTIAL, 32 RESOLVED, 2 DEFERRED; 163 outstanding. No validation run; GitHub Actions remain disabled.
- Next: P278 — subscription payment checkout/recovery orchestration and payment-attempt lifecycle hardening.

| P278 | Subscription payment failure lifecycle | Source delivered - runtime/provider pending | Signed payment failure callback, terminal attempt state and replay protection; hosted checkout adapter remains open |


## P279 — SaaS subscription hosted checkout (source implementation delivered; validation pending)
- Adds tenant-scoped hosted checkout initiation and status APIs for subscription payment attempts, HMAC signing, provider idempotency, HTTPS origin allowlisting, durable attempt history, stale lease recovery and retry cooldown.
- Adds distinct subscription callback/return configuration. Signed provider confirmation remains the only settlement authority.
- Migration/rollback, source contract and runbook added. Provider sandbox, database/runtime, typecheck/build and browser acceptance were not run.
- Next: P280 — subscription entitlement enforcement and tenant billing portal.


## P280 — Subscription entitlement enforcement and tenant billing portal (source implementation delivered; validation pending)
- Usage events are idempotent and quota-checked in a serialized tenant/metric transaction; missing/disabled entitlements fail closed and monthly limits cannot be exceeded by concurrent writes.
- Adds tenant subscription portal, invoice detail and payment history APIs. Store Admin shows plan/status/period, monthly usage, invoice print/save-PDF and payment attempts, with hosted checkout for open invoices.
- Source contract and documentation added. PostgreSQL concurrency, typecheck/build, PSP and browser/printer acceptance were not run.
- Next: P281 — platform finance/GST statutory integration and e-invoice lifecycle.


## P281 — Platform GST returns and IRP/GSP e-invoice lifecycle (source implementation delivered; statutory/provider acceptance pending)
- Adds configurable provider-neutral IRP/GSP submit/cancel adapters, durable worker, SKIP LOCKED leases, attempt history, idempotency, bounded retry and cancellation confirmation.
- Adds GSTR-3B preparation from outward invoice and credit-note tax snapshots, plus Superadmin return/queue/cancellation visibility.
- ITC, reverse-charge, exempt/zero-rated/non-GST classifications and GSTN filing remain unavailable; this output is preparation-only.
- Migration/rollback, worker, environment configuration, contract source and runbook added. Provider certification, database/runtime, typecheck/build and browser acceptance were not run.
- Section A source implementation P279–P281 complete; external provider/statutory activation and local validation remain.


## P282 — Store accounting workspace (source implementation delivered; validation pending)
- Adds Store Admin accounting workspace over the existing tenant finance service: chart of accounts, fiscal periods, manual journals, posting/reversal, supplier invoices/payments, settlement batches and reconciliation.
- Adds trial balance, financial statements and GST reports. Recent MFA is required for posting/reversal, period close, AP payment and settlement reconciliation.
- Existing integrated finance schema/service reused; no migration required. PostgreSQL, permission/MFA, typecheck/build, browser and ledger acceptance remain deferred.
- GAP-202 remains platform finance UI only; tenant accounting workspace closes the Store Admin UI omission in this scope. GAP-204/205 still need advanced three-way match/bank feed/dispute workflows.
- Next: P283 — bank statement import, matching, FX and fiscal close.


## P283 — Bank reconciliation, FX and fiscal close (source implementation delivered; validation pending)
- Adds idempotent bank statement import, opening/closing balance validation, one-to-one auto/manual matching to reconciled settlement deposits and posted supplier payments, and tenant RLS.
- Adds effective-dated foreign-to-functional FX rates; supplier invoices retain original amounts and functional carrying amounts; payment-date FX recognizes realized gains/losses.
- Full fiscal-year close posts revenue/expense balances to retained earnings before period closure; draft journals block close.
- Store Admin bank import/match and FX workflows, APIs, migration/rollback, source contract and runbook added. Real bank feeds, PostgreSQL, typecheck/build and browser/accounting acceptance remain deferred.
- Next: P284 — inventory valuation/costing, landed costs, supplier invoice variance and return COGS reversal.


## P284 — Inventory costing, landed costs and return COGS (source implementation delivered; validation pending)
- Extends weighted-average valuation across batch and non-batch FIFO layers, including remaining landed-cost/variance adjustments and FX conversion to functional currency.
- Adds opening-stock cost layer seeding with exact on-hand checks, landed-cost allocation, supplier invoice-to-PO matching and price variance application split between remaining inventory and consumed COGS.
- Adds proportional landed-cost allocation during layer consumption and idempotent POS return COGS reversal at original cost for exchange returns, credit notes and confirmed refunds.
- Migration/rollback, RLS, permissioned APIs, Store Admin workflows, source contracts and runbook added. PostgreSQL trigger/RLS, concurrency, accounting, typecheck/build and browser acceptance remain deferred.
- Section B source implementation milestones P282–P284 are delivered; local acceptance remains outstanding.


## P285 — POS payment and hardware integrations (2026-12-02)
- Source delivery includes Razorpay order initiation, tenant/store/terminal/bill-scoped idempotent attempts, signature-verified authorization evidence, attempt history and tenant-RLS hardware profiles with device-specific configuration allowlists.
- Signature verification is authorization evidence only; existing signed settlement remains authoritative. Provider capture/status reconciliation and physical hardware qualification are not claimed.
- P286: POS advanced workflows and offline operations. P287: procurement and supplier operations.


## P286 — POS advanced workflows and offline operations (2026-12-02)
- Added native Electron GST receipt PDF export with registered store address/GSTIN, item/taxable values, separate CGST/SGST/IGST/Cess, tender status, and totals. Pending-payment receipts are explicitly not labelled final tax invoices.
- Existing offline cash reconciliation remains provisional-first and server-authoritative; existing exchange settlement and payment recovery services remain in use.
- P287: procurement and supplier operations.


## P287 — Procurement and supplier operations (2026-12-02)
- Added tenant-scoped three-way PO/GRN/invoice matching with quantity/price variance and idempotency; timezone-aware supplier delivery calendars and supplier-portal booking; guarded booking lifecycle; supplier rebate agreements/accruals; document expiry notices and email outbox worker.
- Added tenant RLS, composite foreign keys, delivery-window overlap guard, migration/rollback, contract tests and worker package command.
- Remaining boundaries: supplier document binary upload/storage-provider signing, supplier ERP/EDI/carrier integrations, rebate settlement journal posting and all local runtime/provider acceptance.


## Section E — Customer and SaaS experience completion (P291–P294)
- **P291 — Customer mobile completion:** push-device lifecycle, order push notifications, delivery updates, address reverse-geocoding, privacy and consent lifecycle.
- **P292 — Store discovery and engagement:** Store Admin marketplace visibility and service-area management, discovery profile workflows, serviceability-aware customer discovery and store conversion improvements.
- **P293 — SaaS administration:** tenant lifecycle, plan changes, usage and entitlement visibility, platform finance/invoice administration, support and operational dashboards.
- **P294 — Customer retention and reporting:** completed-order retention cohorts, repeat-purchase rates, recency/frequency segments, campaign and loyalty lifecycle reporting.
- Delivery rule: one consolidated commit per phase; source functionality first. User-run local validation remains a separate acceptance activity.


| P295 | Marketplace discovery scalability | Source delivered - runtime pending | Shared indexed cross-tenant search projection, source synchronization, impression/click metrics and ranking analytics |

| P296 | Referral integrity and refund-safe rewards | Source delivered - runtime pending | Per-store referral caps, shared-contact abuse checks, minimum qualifying spend, reward provenance, refund clawbacks and analytics |

| P297 | Customer privacy lifecycle and retention | Source delivered - runtime pending | Complete customer exports, reviewable deletion requests, legal holds, auditable pseudonymization, retention policy and scheduled notification redaction |

| P298 | Razorpay Standard Checkout | Source delivered - runtime pending | Direct INR Payment Links for authenticated/guest checkout, signed callback/webhook, provider re-fetch and replay protection |
| P299 | Razorpay refund dispatch and reconciliation | Source delivered - runtime pending | Idempotent INR refund initiation, signed processed/failed webhooks, provider verification, unknown-outcome reconciliation and Store Admin retry controls |
| P300 | Chargeback ledger and evidence lifecycle | Planned | Dispute-to-finance journal posting, reversals, evidence file retention and operator review |
| P301 | Marketplace saga crash recovery | Source delivered - runtime pending | Persisted parent checkout context, leased child checkpoints, stable idempotent replay, stale preparing-parent recovery, compensation retries and operator recovery |
| P302 | Multi-store payment reconciliation | Planned | Partial capture policy, per-child settlement reconciliation and chargeback allocation |


| P300 | Chargeback ledger and dispute evidence lifecycle | Source delivered - runtime pending | Idempotent chargeback journal postings, immutable subledger, tenant retention policy, legal holds and verified object deletion lifecycle |


| P302 | Cross-store marketplace operations console | Source delivered - runtime pending | Read-only platform support view for parent marketplace orders, child-store references, saga checkpoints and event history with SELECT-only permission-gated RLS visibility |


| P303 | Store delivery configuration workspace | Source delivered - runtime pending | Store Admin delivery fee/COD profile, city/postal/radius service zones, slot generation/closure integrated with existing dispatch operations |


| P304 | Driver availability and shift scheduling | Source delivered - runtime pending | Tenant/store-scoped driver availability and leave windows, overlap prevention, Store Admin controls and schedule-aware driver assignment |


| P305 | Polygon delivery service zones | Source delivered - runtime pending | Optional GeoJSON Polygon service zones, closed-ring validation, point-in-polygon checkout matching and Store Admin editor |


| P306 | Workload-balanced multi-driver dispatch | Source delivered - runtime pending | Multi-driver workload-balanced stop allocation, schedule-aware preview, nearest-neighbour per-driver routes and atomic confirmed assignment |


| P307 | Customer delivery tax summary and accounting trace | Source delivered - runtime pending | Customer-printable order tax summary, delivery GST component visibility and verified separate delivery revenue/output-tax journal mapping |


| P308 | Customer proof of delivery and delivery issue resolution | Source delivered - runtime pending | Customer-visible OTP proof metadata, idempotent delivery issue intake and Store Admin triage/resolution queue |


| P309 | Recurring delivery slot calendar and holiday closures | Source delivered - runtime pending | Weekly store-timezone slot templates, recurring generation, booking cutoff and tenant-scoped holiday/closure dates |


| P370 | Road-aware multi-store pickup sequencing | Source delivered - runtime pending | OSRM-compatible road matrix, time-window-aware stop order, per-stop arrival estimates and truthful fallback |


| P371 | Organization invitation approval workflow | Source delivered - runtime pending | Tenant-configurable approval policy, approver permission, MFA approve/reject, delivery gating and acceptance enforcement |


| P372 | Invitation approval policy regression hardening | Source delivered - runtime pending | Correct policy lookup and regression contract for approval-gated email delivery |


| P373 | Marketplace FX quote sourcing and snapshots | Source delivered - runtime pending | Freshness-validated FX provider, explicit configured-rate fallback, immutable parent quote snapshot and child settlement-rate evidence |


| P374 | Customer mobile pickup route visibility | Source delivered - runtime pending | Display route distance/duration, per-store ETA and honest routing fallback warnings |
| P375 | Customer-origin-aware marketplace pickup routing | Source delivered - runtime pending | Optional validated customer route origin, origin-to-first-stop road metrics, idempotency binding and truthful time-window fallback |
| P376 | Store-confirmed native lifecycle for multi-pickup carrier deliveries | Source delivered - runtime pending | MFA-protected store confirmation maps carrier pickup/transit to native delivery state with order gate, sequential transitions and append-only evidence; recipient proof still required |
| P377 | Supplier TDS certificate payment snapshot correction | Source delivered - runtime pending | Preserve verified certificate identity and cap consumption evidence, recompute TDS at authorized certificate rate and omit liability posting for nil-rate certificates |
| P378 | Supplier TDS threshold and nil-certificate preview consistency | Source delivered - runtime pending | Align preview with payment engine using same-section taxable-base aggregation, verified lower/nil certificate and cap preview; persist nil-rate taxable bases for future threshold/cap calculations |
| P379 | Multi-store delivery fee and GST aggregation | Source delivered - runtime pending | Persist per-origin delivery fee/tax quote snapshots, convert and aggregate totals into parent settlement currency, and expose store-level breakdown in customer mobile order details |
| P380 | Time-window-aware consolidated multi-store delivery routing | Source delivered - runtime pending | OSRM road matrix optimizes store pickup order against published windows, includes customer destination, persists per-leg ETA/travel metrics and supplies route plan to carrier dispatch |
| P381 | Migration rollback directory safety correction | Source delivered - runtime pending | Move P376/P378/P379/P380 rollback scripts into the operator-managed rollback directory so automatic root migration scanners cannot execute them |
| P382 | Encrypted supplier PAN and taxpayer classification | Source delivered - runtime pending | AES-256-GCM encrypted PAN profile, masked read model, PAN-holder/legal-entity validation, MFA submission and independent manual finance review with append-only audit evidence |
| P383 | Supplier TDS withholding register export | Source delivered - runtime pending | Bounded supplier/section/date CSV register with masked PAN, taxable base including nil-rate certificates, formula-injection protection, SHA-256 digest and append-only export audit |
| P384 | Native recipient proof convergence for marketplace delivery runs | Source delivered - runtime pending | Persist child-to-parent run/leg mapping, atomically sync OTP/signature/photo proof into parent leg state, recalculate parent run delivered status and expose proof timestamp |
| P385 | Owner-deferred release-gate classification | Source delivered - runtime pending | Reclassify validation-only finance/subscription acceptance and owner-authorized lockfile provenance gates as DEFERRED per local-validation policy; preserve explicit evidence and approval requirements |
| P386 | Cross-store delivery capacity and carrier dispatch coordination | Source delivered - runtime pending | Verify existing store slot reservations for every child, atomically claim all child deliveries for one carrier run, block conflicting store assignment/cancellation, and release claims on deterministic provider rejection |
| P387 | Idempotent consolidated carrier cancellation and recovery | Source delivered - runtime pending | Same-origin HTTPS carrier cancel adapter with explicit capability/idempotency contract, proof-stage guard, ambiguous-outcome reconciliation and atomic release of child delivery claims on confirmed cancellation |
| P388 | PAN-aware supplier TDS rule selection | Source delivered - runtime pending | Tenant-configurable optional/require-finance-accepted-PAN/apply-no-PAN-rate policies; no-PAN rate validation, preview/payment consistency, certificate gating and immutable effective-rate snapshots |
| P389 | Store Admin supplier TDS policy and register workspace | Source delivered - runtime pending | Expose PAN policy/no-PAN rate in TDS rule JSON workbench and date-bounded audited CSV export with digest feedback |
| P390 | Supplier TDS PAN-policy regression hardening | Source delivered - runtime pending | Correct PAN profile SQL template syntax and clear client-supplied withholding/certificate fields before server-side rule calculation |
| P391 | Maker-checker journal reversal governance | Source delivered - runtime pending | Idempotent reversal requests, controlled reason codes, distinct MFA approver, open-period posting gate, append-only review evidence and reversal-of-reversal prevention |
| P392 | Marketplace parent-order dispute correlation | Source delivered - runtime pending | Link child-tenant PSP disputes to parent marketplace orders, snapshot child-to-settlement FX impact, preserve idempotent event history and expose cross-store dispute status in customer mobile |
| P388 | Consolidated multi-store customer loyalty wallet | Source delivered - runtime pending | Tenant-wide wallet view across active store programmes, per-store non-fungible balances, expiring points, clawback debt and cross-store ledger in customer mobile |

| P393 | Live-traffic marketplace delivery rerouting | Source delivered - runtime pending | Signed carrier location ingestion, throttled Google Routes TRAFFIC_AWARE rerouting, traffic/static duration comparison, per-store ETA updates and append-only route revision history |
| P394 | Lost-dispute seller transfer recovery | Source delivered - runtime pending | Idempotent Razorpay transfer reversals for lost parent disputes, provider identity and cumulative reversal verification, ambiguous-outcome protection and durable seller-receivable shortfall ledger |
| P395 | Seller-receivable future-payout netting | Source delivered - runtime pending | Reserve seller recovery shortfalls against future Razorpay split payouts, preserve retry safety, finalize only after captured transfer reconciliation and record the offset in transfer snapshots |
| P396 | Superadmin marketplace dispute recovery monitor | Source delivered - runtime pending | Platform-authorized cross-tenant recovery queue, reservation and attempt visibility, immutable recovery event history and MFA-protected seller/provider reconciliation actions |

| P397 | Marketplace recovery reservation expiry and safe release | Source delivered - runtime pending | Two provider-order absence checks at least 24 hours apart before releasing reservations for ambiguous order-creation attempts; immutable release evidence |

| P398 | Platform seller payout reserve policy and ledger | Source delivered - runtime pending | MFA-governed platform reserve percentage/hold policy, immutable per-attempt seller reserve snapshots, append-only events and Superadmin reserved/held/released balance visibility |

| P399 | Matured seller reserve release and maker-checker settlement | Source delivered - runtime pending | Maturity and receivable guards, distinct-user MFA approval, stable-idempotency Razorpay Route release transfer, provider identity reconciliation and append-only release evidence |

| P400 | Automated seller reserve release reconciliation | Source delivered - runtime pending | Existing marketplace Razorpay reconciliation worker processes approved/pending/ambiguous reserve release transfers with a dedicated least-privilege platform service identity and exposes processing counters |

| P401 | Validation-only gap ownership reconciliation | Source delivered - runtime pending | Reclassify implemented Section F source with only local/native/PostgreSQL/RLS/CI acceptance outstanding as owner-deferred, keeping functional feature gaps PARTIAL |

| P402 | Matured reserve recovery netting | Source delivered - runtime pending | Allocate matured reserves to unreserved seller-dispute receivables, transfer only the residual cash amount, support net-only release and retain reserve/offset/cash snapshots |

| P403 | Consolidated platform marketplace commission ledger | Source delivered - runtime pending | Idempotent per-child commission accrual after capture/transfer reconciliation, local/settlement currency snapshots, FX trace and Superadmin cross-tenant commission reporting |

| P404 | Moving-average valuation refresh on cost-layer changes | Source delivered - runtime pending | Recompute weighted-average read model after stock/batch layer and landed-cost/supplier-variance adjustment mutations with serialized position refresh and truthful coverage states |

| P405 | Guided tenant finance control tower | Source delivered - runtime pending | Tenant finance overview metrics and prioritized next actions across AP, approvals, settlements, journals, bank reconciliation, posting outbox, inventory valuation, trial balance and GST |

| P406 | Seller receivable resolution after reserve netting | Source delivered - runtime pending | Mark a dispute receivable resolved only when confirmed matured-reserve offset clears its full shortfall; retain partial receivable and release temporary reservation on deterministic transfer rejection |

| P407 | Marketplace multi-currency FX settlement reconciliation | Source delivered - runtime pending | Per-child local/settlement FX verification, parent payment total checks, seller allocation arithmetic, actual transfer reconciliation and Superadmin exception reporting |

| P408 | Partial opening-stock cost coverage backfill | Source delivered - runtime pending | Seed only the exact uncosted on-hand remainder while preserving existing same-currency layers and blocking mixed-currency/overallocated positions |

| P409 | Bulk delivery holiday and closure import | Source delivered - runtime pending | Store Admin imports up to 500 validated full-day closures idempotently; recurring slot generation suppresses imported closure dates |
| P410 | Bank reconciliation ageing work queue | Source delivered - runtime pending | Tenant-scoped unmatched statement line ageing buckets, debit/credit exposure totals, oldest-first exception queue and filterable review endpoint |
| P411 | Tenant custom-domain DNS TXT verification | Source delivered - runtime pending | Publishable per-domain TXT challenge instructions, authoritative DNS TXT lookup, tenant-scoped verification and idempotent verified-state replay |
| P412 | Cross-store loyalty point transfers | Source delivered - runtime pending | Customer-initiated idempotent point transfer between compatible store programmes, FIFO lot consumption, expiry preservation and immutable dual-ledger evidence |
| P413 | Cash movement-to-GL reconciliation | Source delivered - runtime pending | MFA-protected exact cash-on-hand journal matching, immutable movement match evidence and per-shift matched/unmatched reconciliation totals |
| P414 | Cash GL matching query hardening | Source delivered - runtime pending | Split journal-header row lock from cash-line aggregation so PostgreSQL matching query avoids row locking on grouped aggregate results |
| P415 | Driver invitation email delivery | Source delivered - runtime pending | Queue idempotent invitation email with single-use acceptance token, store identity, expiry and API acceptance instructions in the transactional notification outbox |
| P416 | Fiscal period reconciliation close gates | Source delivered - runtime pending | Block period close until bank statement lines, PSP batches, cash shifts, movement-to-GL matches, safe-custody drops and cash deposits are reconciled; report each blocker count |
| P417 | Fiscal period maker-checker reopening | Source delivered - runtime pending | Tenant-scoped MFA reopen requests, distinct approver, immutable review evidence and fiscal-year closing-journal reversal gate |
| P418 | Fiscal reopen request query alignment | Source delivered - runtime pending | Align reopen-review query projection with persisted request schema and guard status-based approval decisions with a regression contract |
| P419 | POS cash tender and refund GL reconciliation | Source delivered - runtime pending | Per-shift source-to-journal reconciliation for confirmed cash tenders and refunds, exact account-1000 debit/credit comparison and missing/mismatched journal counts |
| P420 | Fiscal close POS cash source-to-GL gate | Source delivered - runtime pending | Prevent fiscal period closure when confirmed POS cash tenders or refunds lack a posted source journal or exact account-1000 debit/credit match |
| P421 | POS refund fiscal-close query correction | Source delivered - runtime pending | Apply POS refund journal mismatch predicates in WHERE rather than HAVING on the non-grouped source query; retain regression contract |
| P422 | Partial-day delivery blackout windows | Source delivered - runtime pending | Tenant/store-scoped local-time closure windows, overlap protection, backward-compatible full-day holidays and enforcement during slot generation/listing/checkout |
| P423 | Partial-day blackout timezone/import hardening | Source delivered - runtime pending | Bind recurring-slot overlap checks directly to each store timezone and prevent full-day holiday imports from conflicting with existing partial closures |
| P424 | Date-specific delivery special-hours overrides | Source delivered - runtime pending | Store Admin open/closed date overrides with optional capacity, timezone-aware recurring slot generation and enforcement in manual slots, availability and checkout |
| P425 | Recurring delivery holiday templates | Source delivered - runtime pending | Store-scoped annual fixed-date and nth-weekday full-day closure rules, with recurrence enforced in slot generation, listing and checkout |
| P426 | Recurring holiday timezone alias hardening | Source delivered - runtime pending | Ensure manual generation, availability and checkout resolve store timezone from a query-scoped store row for recurring holiday matching |
| P427 | External ICS holiday-provider feed import | Source delivered - runtime pending | Configured HTTPS provider allowlist, bounded redirect-disabled ICS retrieval, all-day event parsing, date-range filtering and idempotent full-day holiday import |
| P428 | Holiday feed parser and provider hardening | Source delivered - runtime pending | Require VCALENDAR envelope, bound parser input, validate actual date ranges, reject prototype-sensitive provider keys/IP literals/internal hosts and sanitize event summaries |
| P429 | Section F GAP-197 functional closeout | Source delivered - runtime pending | Reconcile delivery scheduling phases and resolve GAP-197 after weekly schedules, blackout windows, special hours, annual recurrence and ICS feed import are implemented |
| P430 | Driver shift exception and leave calendar | Source delivered - runtime pending | Idempotent tenant/store/driver unavailability windows, overlap prevention, recurring generation skip, assignment-time enforcement and immutable exception events |
| P431 | Automated driver shift reminders | Source delivered - runtime pending | Durable 24-hour and 2-hour reminder jobs for active generated driver shifts, skip-locked worker processing and idempotent driver email outbox delivery |
| P432 | Driver shift reminder tenant FK correction | Source delivered - runtime pending | Add referenced availability-window composite tenant key before creating reminder-job FK and remove it safely on rollback |
| P433 | Section F GAP-191 functional closeout | Source delivered - runtime pending | Reconcile driver onboarding, availability, geofences, recurring shift templates, leave exceptions and automated shift reminder delivery; resolve GAP-191 for source functionality |

| P434 | FX-aware PSP settlement reconciliation | Source delivered - runtime pending | Date-effective tenant FX snapshot, foreign-currency statement reconciliation, functional-currency GL posting and explicit realized FX balancing |

| P435 | Marketplace FX provider operational monitoring | Source delivered - runtime pending | Best-effort quote telemetry for success/failure, latency and quote freshness; bounded Superadmin health summaries and recent observations |

| P436 | Foreign supplier tax identity and review lifecycle | Source delivered - runtime pending | Encrypted country-bound foreign TIN, masked portal/admin views, supplier submission and MFA maker-checker review; no automatic treaty withholding |

| P437 | Foreign supplier tax profile service export correction | Source delivered - runtime pending | Exported the foreign tax input contract and committed service implementation required by P436 portal/admin routes |

| P438 | Secure supplier TDS certificate document storage | Source delivered - runtime pending | MFA binary upload, PDF/PNG/JPEG signature validation, AES-GCM encrypted storage, immutable evidence and finance maker-checker review |

| P439 | Supplier TDS evidence upload client hardening | Source delivered - runtime pending | Corrected API base URL trailing-slash normalization and strengthened supplier-portal upload contract coverage |

| P440 | Supplier invoice three-way match exception resolution | Source delivered - runtime pending | PO/GRN discrepancy queue, MFA maker-checker outcomes, complete-match synchronization and payment/variance gates |

| P441 | Supplier invoice exception re-review lifecycle | Source delivered - runtime pending | Enables independent subsequent finance review after reject/dispute/credit-note-required outcomes; accepted remains terminal |
\n| P442 | Supplier invoice exception audit history visibility | Source delivered - runtime pending | Tenant-scoped exception queue includes bounded immutable review history; Store Admin exposes event actor, decision, note and timestamp |\n
| P443 | Supplier PAN holder classification in TDS reporting | Source delivered - runtime pending | Expose PAN holder type in authoritative withholding preview and audited tenant-scoped TDS register while retaining masked PAN handling |

| P444 | Supplier TDS filing data-readiness preflight | Source delivered - runtime pending | Add tenant-scoped, MFA-protected, bounded checks for missing supplier tax identity/classification, TDS section and posting evidence, surfaced in Store Admin without exposing PAN |

| P445 | Outward GST rate-wise management summary | Source delivered - runtime pending | Aggregate POS/ecommerce outward taxable values and CGST/SGST/IGST/cess by rate components and expose in Store Admin with clear statutory limitations |

| P446 | Supplier input GST component exception review | Source delivered - runtime pending | Detect supplier invoice input tax totals that do not reconcile to CGST/SGST/IGST/cess components and expose bounded source evidence for finance review |

| P447 | Product HSN/SAC classification and sales snapshots | Source delivered - migration/runtime pending | Capture tenant product HSN/SAC classification, audit updates, snapshot through POS/ecommerce pricing and include it in GST sales exports and rate-wise summaries |

| P448 | HSN/SAC transaction classification coverage | Source delivered - runtime pending | Measure classified/unclassified POS and ecommerce sales-line coverage and unclassified taxable value in Store Admin without claiming statutory code validation |

| P449 | Governed historical HSN/SAC backfill | Source delivered - migration/runtime pending | Add provenance-aware, bounded historical backfill preview and finance maker-checker approval with stale-source revalidation, RLS and append-only evidence |

| P450 | HSN/SAC quantity and unit-wise outward GST summary | Source delivered - runtime pending | Aggregate HSN/SAC, catalogue unit quantity, source and tax-rate components for POS/ecommerce outward sales without claiming statutory UQC certification |

| P451 | Supplier invoice HSN/SAC classification and purchase summary | Source delivered - migration/runtime pending | Capture optional supplier invoice HSN/SAC, include it in GST purchase export and aggregate supplier input tax by classification with unclassified differences |

| P452 | Supplier invoice reverse-charge classification | Source delivered - migration/runtime pending | Capture supplier-document reverse-charge indicator per invoice line and expose it in GST purchase exports and HSN summaries without assuming statutory RCM treatment |

| P453 | Supplier invoice reverse-charge review lifecycle | Source delivered - migration/runtime pending | Add independent finance applicability review for supplier invoice RCM flags with MFA, maker separation, duplicate prevention and append-only evidence |

| P454 | Supplier invoice RCM tax assessment evidence | Source delivered - migration/runtime pending | Capture independently reviewed RCM tax components, ITC treatment and calculation evidence after applicability review, without auto-posting journals or returns |

| P455 | Supplier invoice RCM journal posting | Source delivered - migration/runtime pending | Post a balanced idempotent RCM accrual journal from independently reviewed assessment using configured liability/offset accounts and invoice FX snapshot |

| P456 | RCM government payment settlement tracking | Source delivered - migration/runtime pending | Record challan-backed external RCM payments, allocate outstanding liabilities and post independent maker-checker liability-clearing journals with append-only evidence |

| P457 | RCM payment bank reconciliation | Source delivered - migration/runtime pending | Reconcile approved RCM payment requests against imported bank statement debit lines using account, amount, date and challan reference correlation |

| P458 | Audited GST return preparation pack | Source delivered - migration/runtime pending | Bundle outward/inward GST summaries, HSN/SAC coverage, input tax exceptions and RCM evidence into a SHA-256 audited finance review export |

| P459 | GST component reconciliation | Source delivered - runtime pending | Reconcile outward/input GST components, RCM assessments/payments, HSN coverage and input-tax exceptions with explicit pre-eligibility limitations |

| P460 | Supplier TDS challan payment settlement | Source delivered - migration/runtime pending | Track outstanding supplier TDS liabilities and post independently approved challan payment settlement journals with immutable evidence |

| P461 | Supplier TDS bank reconciliation | Source delivered - migration/runtime pending | Reconcile approved supplier TDS challan payment requests to imported bank statement debits using account, amount, date and challan reference |

| P462 | Supplier TDS compliance preparation pack | Source delivered - migration/runtime pending | Bundle withholding register, masked tax identities, TDS rules/certificates/documents and challan payment evidence into an audited tax-advisor review export |

| P463 | Supplier TDS filing-readiness controls | Source delivered - runtime pending | Validate rule/certificate/account snapshots and report outstanding TDS liabilities plus bank-unmatched challan payments in filing-readiness workspace |

| P464 | Supplier invoice ITC eligibility review | Source delivered - migration/runtime pending | Add evidence-backed independent eligible/ineligible/blocked ITC decisions and expose classification in GST purchase summaries and preparation pack |

| P465 | Supplier invoice ITC reversal workflow | Source delivered - migration/runtime pending | Capture evidence-backed component-level ITC reversal requests with balance caps, independent approval and net eligible ITC reporting |

| P466 | Supplier invoice ITC reversal journal posting | Source delivered - migration/runtime pending | Post approved ITC reversals as balanced, idempotent journals using invoice FX snapshots and original input-tax component/RCM offset accounts, with independent MFA posting and immutable evidence |

| P467 | GST reconciliation of posted ITC reversal journals | Source delivered - runtime pending | Reconcile posted ITC reversal journals separately from approved-unposted/pending requests in GST component reconciliation and the GST preparation pack, using correct period dates and functional-currency evidence |

| P468 | GST return adjustment register | Source delivered - migration/runtime pending | Record evidence-backed functional-currency GST return adjustments with idempotent requests, independent MFA approval, tenant audit and integration into GST reconciliation/preparation pack |

| P469 | GSTR-3B ITC utilization preview | Source delivered - migration/runtime pending | Preview component-wise ITC utilization from evidence-backed opening credit balances, approved eligible supplier ITC and reversals, with statutory IGST-first utilization, separately configurable cross-setoff order in both directions, and cash-only RCM and explicit limitations |

| P470 | RCM payment allocation to invoice assessment and bank evidence | Source delivered - migration/runtime pending | Link external RCM payment allocations to exact RCM assessments/components, cap cumulative allocation, expose bank statement reconciliation state and preserve aggregate legacy settlement compatibility |

| P471 | RCM ITC eligibility from bank-matched assessment payments | Source delivered - runtime pending | Include RCM ITC in the preliminary GSTR-3B preview only after applicable/eligible assessment, assessment-linked approved journal-posted payment and bank statement match; expose remaining RCM cash liability and return-pack evidence |

| P472 | GSTR-1/GSTR-3B source readiness matrix | Source delivered - runtime pending | Add separate return-type readiness blockers and warnings to the audited preparation pack, with period-bounded RCM payment evidence and explicit unconfigured electronic submission state |

| P473 | Governed GST GSP connector and return submission lifecycle | Source delivered - runtime/provider acceptance pending | Encrypted tenant GSP configuration, MFA maker-checker governance, source-readiness-gated GSTR-1/GSTR-3B snapshots, immutable SHA-256/idempotency and review queue; outbound transport deliberately disabled |

| P474 | GST provider response receipt evidence lifecycle | Source delivered - external verification pending | Capture idempotent provider receipt metadata and response digest against approved submission; independent review records manual-unverified evidence without changing filing status |

| P475 | Governed HSN/SAC and UQC reference catalogue | Source delivered - data/runtime acceptance pending | Tenant-maintained effective-dated source-referenced HSN/SAC/UQC master, independent approval, overlap prevention and POS/ecommerce catalogue-match reporting; not official code certification |

| P476 | GST return readiness integration for HSN/SAC and UQC catalogue | Source delivered - runtime/tax acceptance pending | Integrate approved tenant HSN/SAC/UQC catalogue matching into GSTR-1 blockers and audited preparation pack; explicitly retain non-authoritative status |

| P477 | Supplier invoice UQC capture and purchase catalogue reconciliation | Source delivered - runtime/source-data acceptance pending | Persist optional supplier invoice UQC, group purchase summaries by UQC and reconcile supplier HSN/SAC/UQC to approved tenant catalogue; report review warnings in GST pack |

| P478 | Governed GST ITC utilization preview records | Source delivered - runtime/tax acceptance pending | Persist immutable GSTR-3B ITC preview with digest/idempotency, independent review and audited GST pack inclusion; internal preview only |

| P479 | GSTR-3B opening ledger and liability evidence | Source delivered - portal/runtime acceptance pending | Capture idempotent maker-checker electronic cash ledger and opening tax liability evidence; include approved period evidence and missing-evidence warnings in audited GST pack |

| P480 | GSTR-3B source-to-return evidence reconciliation | Source delivered - runtime/tax acceptance pending | Reconcile approved ITC preview, opening cash ledger and tax-liability evidence by period/component; include preliminary cash coverage/shortfall in audited GST pack |

| P481 | GST return adjustment direction and period integrity | Source delivered - runtime/tax acceptance pending | Enforce credit/debit direction semantics and prior-period chronology in service/database; reconcile adjustment counts, amounts and source period integrity in audited GST pack |

| P482 | GST return period readiness sign-off | Source delivered - runtime/tax acceptance pending | Require blocker-free exact-period source pack, explicit warning acknowledgements and independent review; bind GST submission preparation to the approved source digest and review ID |

| P483 | Partial marketplace seller reserve releases | Source delivered - runtime/provider/accounting acceptance pending | Support idempotent partial reserve release portions, cumulative balances, maker-checker rejection, definitive failure rollback and Superadmin ledger visibility |

| P485 | Marketplace seller reserve journal visibility and tenant correlation | Source delivered - runtime/accounting acceptance pending | Tenant-bind hold/release journal references and accounting exception counts; expose bounded exception detail to authorized platform readers while preserving dedicated marketplace cash clearing |

| P486 | Historical marketplace seller reserve cash-clearing reconciliation | Source delivered - migration/runtime/finance acceptance pending | Add tenant-bound balanced reclassification journals for confirmed historical reserve releases incorrectly credited to SaaS payment clearing; preserve original posted journals and surface ambiguous cases as explicit exceptions |

| P487 | Seller reserve journal integrity monitoring | Source delivered - API/runtime/finance acceptance pending | Add bounded permission-gated read-only diagnostics for missing/unbalanced hold, confirmed release and historical cash-clearing reclassification journals; expose flagged cases in Superadmin |


## P488 — Seller reserve exception disposition
- Added append-only resolution proposals and independent approval/rejection evidence for marketplace seller reserve accounting exceptions.
- Corrected proposals must reference a balanced, tenant-matched P486 cash-clearing reclassification journal for the exact release. Requests are idempotent; self-approval is blocked; read and write APIs enforce platform permissions and recent MFA for mutations.
- Original exceptions and posted journals remain immutable. Accepted-with-rationale and escalated outcomes record governance disposition, not accounting correction or external finance sign-off. GAP-182 remains PARTIAL.


## P489 — Seller reserve exception lifecycle and replay hardening
- Serialized proposals by locking the tenant-owned exception row. A pending or approved disposition prevents a second proposal; rejected proposals may be resubmitted with fresh evidence.
- Idempotency replay now compares exception, action, rationale, evidence reference and correction journal; reusing a key for different content returns a conflict instead of returning an unrelated request.
- GAP-182 remains PARTIAL. Source contract extended; runtime/concurrency acceptance remains owner-deferred.


## P490 — Seller reserve exception disposition monitoring
- Added a permission-gated, tenant-filterable disposition summary for reserve accounting exceptions. It reports unreviewed, pending review, rejected, escalated, accepted-with-rationale and corrected states derived from immutable exception/request/decision evidence.
- Superadmin displays the disposition counts beside the detailed exception queue. This is monitoring only; it does not post accounting entries or treat an escalated/accepted rationale as an accounting correction. GAP-182 remains PARTIAL.


## P491 — Seller reserve account-level journal integrity
- Added a bounded, tenant-filterable read-only diagnostic that validates expected hold, confirmed release and historical clearing-reclassification debit/credit accounts and amounts, in addition to journal balance.
- Superadmin exposes account-level diagnostics and issue codes for hold, release and reclassification mapping mismatches. This does not repair or post entries. GAP-182 remains PARTIAL.


## P492 — Seller reserve provider transfer evidence integrity
- Added a bounded, tenant-filterable read-only check of persisted Razorpay transfer evidence for confirmed reserve releases. It compares transfer ID/status/source/recipient/amount/currency with the release request and flags missing or mismatched snapshots; netted-only releases are checked for absence of a provider transfer.
- Superadmin exposes the diagnostics and explicitly distinguishes stored-snapshot verification from live provider API verification. GAP-182 remains PARTIAL.


## P493 — Decision-time correction journal revalidation
- Independent approval now locks the resolution request and revalidates a corrected proposal's journal at review time: same tenant, exact exception release, P486 reclassification source and balanced debit/credit totals.
- This closes the gap between proposal-time validation and later reviewer approval. GAP-182 remains PARTIAL; runtime database acceptance remains owner-deferred.


## P494 — Exact correction journal account validation at approval
- Tightened corrected-disposition approval to require a still-confirmed release and exact 1010 debit / 1020 marketplace cash-clearing credit for the release amount, with no unexpected debit/credit account balances.
- Revalidates account composition and balance at approval time. GAP-182 remains PARTIAL; local PostgreSQL/finance acceptance remains owner-deferred.


## P495 — Commerce chargeback posting retry governance
- Added durable next-attempt scheduling, bounded exponential backoff, ten-attempt dead-lettering and MFA/finance-permission protected manual retry for chargeback ledger posting outbox items.
- Superadmin dispute workspace now shows chargeback posting state, attempts, next attempt and last error, with manual retry for dead-lettered items. GAP-139 remains PARTIAL pending provider chargeback automation, finance/provider acceptance and runtime validation.


## P496 — Aged provider evidence submission reconciliation queue
- Added a bounded tenant/dispute-scoped queue for evidence submissions left in submitting, outcome_unknown or provider_processing for at least five minutes and with a known provider submission reference. Operators can reconcile up to 25 in a batch; each item uses the existing provider identity-checked status lookup and append-only event history.
- Batch action requires recent MFA and the existing evidence-submission reconciliation permission. Per-item failures are returned independently; no blind resend or financial mutation occurs. GAP-102 remains PARTIAL pending provider-specific certification and runtime acceptance.


## P497 — Superadmin chargeback posting execution control
- Exposed the existing bounded finance chargeback posting reconciliation worker directly in the Superadmin dispute workspace. Operators with finance journal-management permission and recent MFA can process up to 100 due outbox entries and see examined/posted/blocked/failed totals, then refresh the queue.
- This executes internal accounting postings only; it does not call an external PSP chargeback API. GAP-139 remains PARTIAL for provider-native dispute automation and runtime/provider acceptance.


## P498 — Tenant-wide aged evidence reconciliation
- Expanded aged provider evidence submission discovery from one dispute to the active tenant, returning provider/dispute identity and bounded records. Added a tenant-wide queue preview and batch reconcile action in RefundDisputes, capped at 25 and gated by recent MFA plus existing reconciliation permission.
- Each item remains correlated to its dispute and uses the existing provider identity-checked lookup and append-only event history. GAP-102 remains PARTIAL pending provider-specific certification and runtime acceptance.


## P499 — Provider evidence submission retry governance
- Added durable next-attempt/last-attempt/dead-letter timestamps for provider evidence submissions. Definitive provider rejection retries use capped exponential backoff and dead-letter after ten attempts; pre-dispatch preparation failures remain immediately retryable because no provider request was sent. Ambiguous/in-progress outcomes remain reconciliation-only and are never blindly resent.
- RefundDisputes displays the next retry time. GAP-102 remains PARTIAL pending provider-specific certification and runtime acceptance.


## P500 — P499 artifact restoration and source verification
- Restored the full P499 migration, rollback, evidence-submission service, RefundDisputes UI and regression contract source files after detecting that their blob identifiers had been committed as literal file contents. No P499 functional design was changed; this phase restores the intended source payloads so subsequent phases build on real implementation files.
- GAP-102 remains PARTIAL. P499 source contracts remain authored, not executed; migration/runtime/provider acceptance remains owner-deferred.


## P501 — P499/P500 source payload integrity correction
- Repointed the P499 retry migration, rollback, evidence-submission service, RefundDisputes UI and regression contract to the verified original source blobs. P499 and P500 had both retained literal SHA strings in those file bodies due to using blob identifiers as blob content. This phase corrects the actual Git tree entries to the verified source blobs and explicitly supersedes the inaccurate P500 restoration note.
- GAP-102 remains PARTIAL; tests and local migration/runtime/provider acceptance remain unexecuted/deferred.


## P502 — Commerce chargeback ledger posting integrity
- Added a tenant-scoped read-only audit joining chargeback posting outbox, chargeback ledger and finance journal records. It flags missing ledger rows, invalid/unposted/source-mismatched journal references, wrong debit/credit account mapping or amounts, unbalanced journals and ledger evidence attached to unposted outbox rows.
- Superadmin exposes bounded diagnostics. This checks internal accounting consistency only; GAP-139 remains PARTIAL for provider-native chargeback automation and external acceptance.


## P503 — Superadmin chargeback integrity diagnostics surface
- Completed the Superadmin surface for P502's tenant-scoped chargeback ledger integrity endpoint. Operators can load up to 100 flagged outbox-to-ledger/journal integrity findings alongside posting execution and retry controls.
- This is an operator diagnostic only; it does not repair accounting entries. GAP-139 remains PARTIAL for provider-native chargeback automation and runtime/finance acceptance.


## P504 — P503 Superadmin source payload correction
- Corrected P503's Superadmin panel and UI contract tree entries to the verified original source blobs. P503's initial tree had again stored SHA text in place of the UI/contract source. This phase restores the actual diagnostics UI and contract; backend P502 diagnostics remain unchanged.


## P505 — Evidence submission identity-bound manual retry
- Added a dedicated retry endpoint for one failed evidence submission. The service requires the currently attached evidence set to resolve to the exact stored submission ID/fingerprint, preventing a row-level retry action from silently creating a new submission for changed evidence.
- Retry is enabled in the UI only for failed submissions below ten attempts and after the persisted next-attempt time. Recent MFA and the existing provider evidence submit permission remain required; ambiguous/in-progress outcomes stay reconciliation-only. GAP-102 remains PARTIAL.


## P506 — Exchange settlement status convergence
- Tightened the exchange settlement read model so an even exchange is settled only when the replacement bill is posted; a customer-due exchange requires at least one confirmed tender; and a confirmed customer refund with an unposted replacement bill is flagged for reconciliation rather than reported settled.
- Cancelled/voided replacement bills and failed tenders/refunds now produce explicit failed status, while ambiguous provider outcomes remain reconciliation-required. GAP-211 remains PARTIAL for broader exchange COGS/price-difference/disposal accounting and full return lifecycle convergence.


## P507 — Ecommerce disposed-return loss accounting
- Extended confirmed ecommerce refund COGS reclassification to disposed return lines. Restocked returns debit inventory 1200; non-saleable disposed returns debit inventory shrinkage 5400; both credit original COGS 5000 at original weighted issue cost, with per-return-line source identity and existing idempotency. Disposed goods never increase saleable stock.
- GAP-211 remains PARTIAL for exchange replacement/price-difference settlement and full return/POD lifecycle convergence.


## P508 — P507 disposal accounting source payload correction
- Repointed the P507 finance service and regression contract to their verified original source blobs. P507's first tree entries had stored SHA text instead of source content; this correction restores the intended disposal-loss implementation and contract without changing their logic.


## P509 — Return COGS chronology and cumulative allocation safety
- Hardened return cost allocation across restock and disposal classifications. Earlier processed return lines without a confirmed refund now block later return-cost posting for the same order/variant, avoiding out-of-order over-allocation. Cumulative quantity now includes earlier confirmed returns even when rounding produced no separate journal, while cumulative prior cost reads both restock and disposal COGS credits.
- GAP-211 remains PARTIAL for exchange replacement/price-difference settlement and full return/POD lifecycle convergence.


## P510 — Exchange settlement amount reconciliation
- Exchange receipt now compares expected customer due/refund amounts with confirmed tender/refund amounts, exposes pending amounts and signed variances, and derives settled status only when the exact expected external amount is confirmed. Over-settlement and ambiguous outcomes require reconciliation; partial refunds remain refund-pending. GAP-211 remains PARTIAL for remaining exchange lifecycle and price-difference workflows.


## P511 — Exchange receipt journal integrity evidence
- Exchange receipt now exposes each linked journal's debit/credit totals, line count and balance status. It derives expected posted source journals for the return, a posted replacement bill and confirmed refunds, and reports missing or unbalanced evidence as attention_required without mutating finance state.
- GAP-211 remains PARTIAL for broader exchange workflow and price-difference completion.


## P512 — Inspection-gated ecommerce return refunds
- Paid return approval now reserves the approved refund amount without creating or dispatching a refund. Store staff must inspect and disposition return lines, then submit an MFA-protected completion attestation. Only after all recorded lines are restocked/disposed is the refund created and dispatched; completion evidence is immutable and tenant-isolated.
- This prevents provider refund dispatch before physical return inspection is complete. The operator attestation confirms all return items in scope were inspected; quantity/amount valuation and full POD integration remain separate gaps. GAP-211 remains PARTIAL.


## P513 — Exact per-line ecommerce return scope
- Customer return requests now persist an immutable requested line scope and quantity. Existing storefront submissions without explicit line selection default to every order line at its full ordered quantity; supported API clients may submit a partial line scope.
- Inspection can only be recorded for a requested line and cannot exceed its approved quantity. Return completion now requires exact inspected quantity for every requested line, with all inspection records in final restocked/disposed states. Store queue exposes the approved scope.
- GAP-211 remains PARTIAL for amount valuation, exchange price-difference settlement and complete POD integration.


## P514 — Customer partial-return selector and legacy scope backfill
- Added authenticated customer-owned returnable-line lookup and storefront partial-return line/quantity selection. API validates the exact requested scope and subtracts active/closed return reservations; only rejected requests release quantities.
- Added migration backfill for legacy P512 return requests: completed inspections backfill final inspected quantities; requests without completion conservatively reserve all order lines. Guest storefront remains full-order default.
- GAP-211 remains PARTIAL for line-value refund calculation and POD lifecycle integration.


## P515 — Value-based partial return refund calculation
- Paid return refund defaults are now calculated from original order-line total values and exact approved quantities, not full order total. A BigInt milli-quantity allocator applies cumulative rounding so partial returns sum exactly to original line value.
- Open return requests on the same order line are blocked to avoid ambiguous cumulative allocation; prior non-rejected completed/closed scopes are included. Supervisor overrides may reduce but cannot exceed calculated line value. Store review shows expected/approved return value.
- GAP-211 remains PARTIAL for POD correlation and complete return lifecycle convergence.


## P516 — Delivery POD linkage for ecommerce returns
- Delivery-based return requests now require an OTP-verified delivery proof and persist an immutable tenant-scoped link to the exact proof, delivery, driver and timestamp. Return inspection completion rechecks proof identity and delivered status.
- Legacy return requests are backfilled where verified proof exists; Superadmin shows POD evidence status. GAP-211 remains PARTIAL for remaining guest/carrier/marketplace lifecycle convergence.


## P517 — Return POD order and identity integrity
- Added composite foreign keys that enforce same-order and same-tenant linkage across return request, delivery and exact POD proof/driver/timestamp. Inspection completion rechecks all correlations; Store Admin shows delivery, driver and proof time. GAP-211 remains PARTIAL.


## P518 — Guest partial-return selection
- Added guest-session-scoped returnable-line lookup and optional line/quantity payload for guest return requests. Guest storefront now uses its session token to show partial return selection; legacy requests without scope retain the full-order default.
- GAP-211 remains PARTIAL for complete guest return journey and delivery/marketplace lifecycle convergence.


## P519 — Commerce chargeback evidence readiness gate
- Added reason- and fulfilment-aware evidence requirements and deadline enforcement. Submission requires receipt and customer communication, plus delivery proof/product records when applicable; Superadmin shows missing evidence. GAP-139 remains PARTIAL pending provider submission and acceptance.


## P520 — Commerce chargeback provider evidence submission
- Added durable provider evidence dispatch with P212 outbound-operation governance, payload-bound idempotency, append-only outcomes and Superadmin submission controls. Accepted responses advance dispute state; unknown outcomes are preserved for reconciliation. GAP-139 remains PARTIAL pending provider sandbox/runtime acceptance.


## P521 — Commerce chargeback provider evidence reconciliation
- Added read-only provider status lookup for pending/unknown commerce dispute evidence submissions, exact provider identity checks, P212 outbound governance and append-only outcomes. No-reference unknown submissions remain manual review; no blind resend. GAP-139 remains PARTIAL pending provider sandbox/runtime acceptance.


## P522 — Ecommerce exchange quote and price-difference model
- Added immutable tenant-scoped exchange quote snapshots and normalized return/replacement lines. Return value is based on original line total and cumulative quantity rounding; replacement value is based on the existing ecommerce price/tax engine and store GST jurisdiction.
- Quotes capture even/customer-due/customer-refund settlement, expire after 15 minutes, and reserve return quantities under shared advisory locks with normal returns. P523+ will implement collection/refund, inspection, replacement stock reservation and fulfilment. GAP-211 remains PARTIAL.


## P523 — Ecommerce exchange quote acceptance and customer journey
- Added customer and guest quote listing, acceptance and cancellation, quote expiry persistence, and storefront return/replacement selection with price-difference review. Fixed cumulative milli-unit return quantity arithmetic. GAP-211 remains PARTIAL pending payment/refund and replacement fulfilment.


## P524 — Ecommerce exchange inspection gate
- Added store-side accepted exchange queue, per-line restock/dispose inspection, cumulative quantity limits, exact completion attestation and RLS-protected immutable evidence. Cancellation is blocked after inspection starts. GAP-211 remains PARTIAL pending inventory movement and price-difference settlement/fulfilment.


## P525 — Ecommerce exchange quote acceptance and settlement intents
- Added order-customer-scoped quote acceptance with expiry enforcement, idempotent settlement intent creation and immutable settlement identity. Accepted quotes create `settled`, `payment_due` or `refund_due` intents according to the signed quote difference.
- Legacy accepted quotes are backfilled; cancellation is blocked once settlement has started or settled. Storefront displays settlement state. Provider collection/refund, reconciliation, replacement inventory and fulfilment remain P526+ work. GAP-211 remains PARTIAL.


## P526 — Ecommerce exchange replacement stock reservation
- Added a store-scoped replacement stock reservation workflow gated by completed exchange inspection and settled price difference. Each immutable replacement quote line requires an explicit warehouse/location and is reserved through inventory's stock reservation service.
- Durable tenant-scoped reservation links and compensation handling cover multi-line failures; unresolved compensation is marked explicitly. GAP-211 remains PARTIAL; payment/refund collection, replacement fulfilment and COGS/ledger convergence remain open.


## P527 — Interrupted exchange reservation batch recovery
- Added a five-minute stale-processing recovery endpoint for exchange replacement stock batches. Recovery rechecks inspection/settlement gates, reuses stable inventory reservation identities, repairs missing exchange links and compensates partial active holds when safe completion is impossible.
- Failed compensation is recorded as `compensation_required`; manual intervention remains visible. GAP-211 remains PARTIAL.


## P528 — Exchange replacement reservation compensation recovery
- Added an MFA-protected operator recovery action for `compensation_required` exchange stock batches. It discovers all active quote-linked inventory reservations, retries idempotent releases and only clears the exception after no active holds remain.
- GAP-211 remains PARTIAL; exchange payment/refund collection and replacement fulfilment/COGS convergence remain open.


## P529 — Exchange return inspection location evidence
- Exchange restock inspection now records explicit warehouse/location and optional batch provenance. New restock writes require a destination; disposal records cannot specify one. Idempotency includes destination fields and tenant-correlated foreign keys validate location ownership.
- Legacy rows without destination remain readable. Actual inventory movements and disposal COGS posting remain subsequent work. GAP-211 remains PARTIAL.


## P530 — Exchange inspection source syntax correction
- Corrected two literal escaped newline sequences in P529's exchange inspection service so restock and disposal location guards are valid source statements. No behavior change intended; location-bound idempotency remains.
- GAP-211 remains PARTIAL; build/test execution and inventory movement/COGS remain outstanding.


## P531 — Exchange return restock inventory effects
- Exchange inspection completion now creates durable per-line inventory effects. A bounded MFA-protected store processor posts restock receipts through the inventory service using exact warehouse/location/batch and stable inspection-line idempotency; failed effects remain retryable and legacy missing-destination lines require manual review.
- Disposal effects remain separate for finance posting and are not received into saleable stock. GAP-211 remains PARTIAL.


## P532 — Ecommerce exchange return COGS and disposal accounting
- Added finance/MFA-gated accounting for completed exchange inspection effects. Restocked exchange returns debit inventory asset 1200; disposed returns debit inventory shrinkage 5400; both credit original COGS 5000 using original ecommerce inventory issue cost and cumulative allocation across prior confirmed returns/exchanges.
- Same-order/variant chronology guard and per-inspection-line journal identity prevent duplicate or out-of-order cost recognition. GAP-211 remains PARTIAL; customer due/refund provider execution and replacement fulfilment remain open.


## P533 — Razorpay collection for exchange customer-due settlements
- Added authenticated customer payment-link creation for exchange `customer_due` intents. Signed Razorpay payment-link return/webhook events confirm only when settlement, quote, provider link, amount and currency match. Durable attempt and append-only event evidence enforce idempotency; unknown/requesting outcomes cannot be blindly retried.
- Guest payment, customer refund execution and replacement fulfilment remain open. GAP-211 remains PARTIAL.


## P534 — Exchange Razorpay payment-link reconciliation
- Added P212-governed reconciliation for unknown/requesting exchange payment-link attempts using exact provider reference and tenant/settlement/quote notes. Captured payments reuse P533 confirmation; pending links remain active; expired links return the settlement to `payment_due`. No blind replacement link is created.
- GAP-211 remains PARTIAL; exchange customer refund collection and replacement fulfilment remain open.


## P535 — Razorpay refund execution for exchange customer-refund settlements
- Added durable exchange refund intents and MFA-protected store dispatch using the existing Razorpay refund adapter under P212 governance. The workflow enforces original confirmed payment identity and cumulative refund ceiling across ordinary and exchange refunds; unknown outcomes reconcile before retry.
- Signed refund webhooks confirm exchange-specific refund intents. Confirmed refunds settle the exchange; failed outcomes require manual review. GAP-211 remains PARTIAL; guest refund handling and replacement fulfilment remain open.


## P536 — Exchange replacement fulfilment and inventory issue
- Added durable replacement fulfilment records after inspection, settlement and complete stock reservation. The fulfilment snapshots the original shipping address and exact replacement lines, then issues stock through inventory with stable per-line idempotency and interrupted-dispatch recovery.
- Carrier booking, tracking and proof of delivery remain open. GAP-211 remains PARTIAL.


## P537 — Exchange replacement carrier tracking
- Added carrier/tracking assignment for inventory-issued exchange replacement fulfilments and integrated the existing carrier webhook processor with exchange tracking. Carrier events are payload-hash idempotent and append-only; delivered updates stop at `awaiting_recipient_proof`.
- Carrier booking and recipient proof remain open. GAP-211 remains PARTIAL.


## P538 — Exchange replacement recipient proof of delivery
- Added authenticated-customer OTP and signature proof for exchange replacement deliveries. OTP is rate-limited, short-lived and HMAC/timing-safe verified; valid proof is append-only and transitions fulfilment/quote to delivered/fulfilled.
- Photo evidence and guest customer proof remain open. GAP-211 remains PARTIAL.


## P539 — Exchange replacement delivery proof photo evidence
- Extended exchange delivery proof with optional JPEG/PNG photos, strict content-signature checks, 600 KiB limit, SHA-256 storage and integrity-checked customer-owned private retrieval.
- Guest proof remains open. GAP-211 remains PARTIAL.


## P540 — Exchange replacement sale finance journal
- Added a finance/MFA-controlled idempotent journal for the replacement-sale side of ecommerce exchanges. It applies returned value against exchange credit payable 2300, records customer due/refund through clearing 1020, and credits replacement revenue 4000 plus GST components 2110–2140 from quote tax snapshots.
- Validates settled exchange, inspection completion, direction and balanced totals. Automatic orchestration remains open. GAP-211 remains PARTIAL.


## P541 — Exchange accounting orchestration and recovery
- Added a durable per-quote orchestrator that posts exchange return COGS/disposal journals first, persists the checkpoint, then posts the replacement-sale journal. Failed runs can resume without duplicating completed source journals; a tenant/quote unique key, advisory lock and 15-minute lease guard concurrent execution.
- Added finance/MFA-protected execution and tenant-scoped status listing. Fulfilled exchange quotes are eligible for COGS posting. GAP-211 remains PARTIAL pending guest exchange flows and full operational reconciliation/acceptance.


## P542 — Exchange accounting orchestration source-integrity repair
- Restored the complete finance service source and reattached the P541 exchange accounting orchestration implementation after a source-artifact serialization error. Added a regression assertion guarding against a blob-reference placeholder replacing source content.
- P541 migration/routes and orchestration behavior remain in place. GAP-211 remains PARTIAL; build/database/finance acceptance remain deferred.


## P543 — Exchange lifecycle financial reconciliation diagnostics
- Added a bounded tenant-scoped read-only reconciliation across quote/settlement amounts, provider payment/refund confirmations, return COGS effects and journal balance, replacement-sale journal, delivery proof and orchestration failure state. Exposes specific issue codes for follow-up; does not mutate records.
- GAP-211 remains PARTIAL pending correction workflows, guest lifecycle and end-to-end finance/provider acceptance.


## P544 — Bounded exchange accounting backlog processing
- Added a tenant-scoped operator-triggered backlog processor for settled inspection-complete/fulfilled exchanges with missing replacement-sale journals or pending return accounting effects. It runs the recoverable accounting bundle sequentially with a maximum batch size of 25 and isolated per-quote results.
- Execution requires finance journal-management permission and recent MFA. This is not a scheduled worker. GAP-211 remains PARTIAL.


## P545 — Exchange accounting orchestration worker
- Added a dedicated worker to poll active tenants and process eligible exchange accounting backlog using the recoverable P541–P544 bundle. Requires a configured tenant service user with active membership, bounded polling/batch settings, one-shot mode and graceful shutdown.
- Added package command, environment examples and operational runbook. GAP-211 remains PARTIAL; worker deployment and finance/runtime acceptance remain outstanding.


## P546 — Exchange accounting retry governance
- Added due-time retry scheduling, capped exponential backoff (30 seconds base, one-hour cap), dead-letter after eight failures, due-only worker selection and finance/MFA-protected manual retry. Stale processing lease recovery remains.
- GAP-211 remains PARTIAL; operational retry/dead-letter acceptance and remaining guest exchange/lifecycle gaps remain open.


## P547 — Guest exchange settlement and delivery proof
- Extended guest-checkout-token exchange flows with Razorpay payment-session creation/reconciliation, delivery OTP/signature proof and private delivery-photo retrieval. All endpoints derive customer identity from the verified tenant/store-bound guest session.
- GAP-211 remains PARTIAL pending full guest lifecycle acceptance and end-to-end reconciliation/finance/provider validation.


## P548 — Guest exchange settlement visibility and route integrity
- Added guest-session scoped exchange settlement status, including latest payment attempt/checkout URL and refund status/confirmation, correlated to tenant/store/order/quote and verified guest user. Corrected missing explicit storefront exchange quote service imports.
- GAP-211 remains PARTIAL; guest end-to-end provider/SMS/storage and runtime/finance acceptance remain open.


## P549 — Exchange customer refund reconciliation worker
- Added a dedicated tenant-scoped worker for eligible exchange customer-refund settlements, reusing provider lookup-before-redispatch and existing P212-governed Razorpay refund flow. Requires explicit refund enablement and tenant service-user identity; conservative polling, 60-second cooldown and bounded batch protect provider calls.
- Failed/manual-review refunds remain operator-controlled. GAP-211 remains PARTIAL pending provider sandbox and production acceptance.


## P550 — Exchange customer payment reconciliation worker
- Added a tenant-scoped background worker for exchange customer-due payment-link reconciliation, using the existing exact-reference P212-governed provider-read service. It requires a tenant service-user identity and applies bounded polling/batch plus 60-second attempt cooldown.
- GAP-211 remains PARTIAL; provider sandbox and runtime acceptance remain open.


## P551 — Exchange replacement carrier booking
- Extended the existing carrier adapter to book exchange replacement fulfilments with stable idempotency, provider lookup-before-retry, trusted label URL handling and persisted tracking evidence. Carrier shipment records now reference exactly one standard delivery or exchange fulfilment; store booking requires order-management permission and recent MFA.
- Existing carrier webhooks update exchange fulfilment tracking; recipient OTP/signature proof remains required for completion. GAP-211 remains PARTIAL pending carrier sandbox and runtime acceptance.


## P552 — Exchange carrier tracking reconciliation worker
- Added durable tracking poll scheduling and an exchange-only carrier tracking worker. Successful polls reschedule after five minutes; failures use capped exponential backoff and disable after twelve consecutive failures. Provider events flow through the existing immutable webhook transition path.
- GAP-211 remains PARTIAL pending carrier sandbox, webhook and production acceptance.


## P553 — Exchange carrier booking recovery worker
- Added durable recovery schedule and a tenant-scoped worker for creating/outcome_unknown exchange carrier shipments. It uses provider lookup-before-retry with stable idempotency, capped exponential backoff and manual_review after eight attempts or definitive rejection.
- GAP-211 remains PARTIAL pending carrier sandbox/webhook/operations acceptance.


## P554 — Exchange carrier tracking worker concurrency leases
- Added atomic FOR UPDATE SKIP LOCKED claims for due exchange carrier tracking polls. Each claimed shipment receives a two-minute lease; completion/failure updates are fenced by lease owner, and expired leases can be reclaimed after worker interruption.
- Poll attempts are recorded when claimed, preventing overlapping worker instances from repeatedly polling the same due shipment. GAP-211 remains PARTIAL pending broader exchange lifecycle/finance closure and carrier sandbox acceptance.


## P555 — Store Admin exchange operations workbench
- Added a Store Admin Exchanges tab for accepted/inspection-complete quotes, return-line restock/disposal inspection, inspection completion, replacement fulfilment creation, inventory issue, carrier booking and tracking assignment. Fulfilment API returns carrier/tracking metadata. Corrected malformed Store Admin state declaration.
- GAP-211 remains PARTIAL pending end-to-end browser, inventory, carrier sandbox and finance acceptance.


## P556 — Exchange carrier tracking worker source integrity repair
- Restored the complete leased tracking worker source after detecting that P554's prior tree update had accidentally written a blob SHA as literal file content. Added source contract assertions for executable source length, imports, runOnce, lease SQL and hash-only corruption detection.
- P554 lease design remains intact. GAP-211 remains PARTIAL; local execution and carrier acceptance remain deferred.


## P557 — Exchange fulfilment tracking metadata completion
- Completed the exchange fulfilment detail response contract with carrier code, tracking code and dispatched timestamp consumed by Store Admin. Added a source regression contract; no state transitions changed.
- GAP-211 remains PARTIAL pending local UI/database/carrier acceptance.


## P558 — Customer exchange fulfilment and POD status visibility
- Added authenticated and guest customer endpoints for exchange replacement fulfilment status, carrier/tracking, dispatch/delivery, replacement inventory issue counts and recipient proof verification summary. Query is correlated to tenant/order/quote/customer; OTP and photo data remain private.
- GAP-211 remains PARTIAL pending guest/browser/provider/finance acceptance.


## P559 — Operator recovery for manual-review exchange carrier bookings
- Added an explicit Store Admin reconciliation action for creating, outcome_unknown and manual_review exchange carrier bookings. It verifies tenant/store/exchange-quote ownership and uses provider lookup before any further booking attempt; it does not blindly create another shipment.
- GAP-211 remains PARTIAL pending remaining exchange lifecycle/finance convergence and carrier sandbox acceptance.


## P560 — Exchange carrier booking recovery worker concurrency leases
- Added atomic FOR UPDATE SKIP LOCKED claims for due exchange booking recovery rows. Each batch receives a two-minute owner/expiry lease; completion/failure updates are owner-fenced, and expired leases can be reclaimed after worker interruption.
- Preserves P553 provider lookup-before-retry, stable idempotency, capped backoff and manual-review behavior. GAP-211 remains PARTIAL pending exchange lifecycle/finance convergence and carrier sandbox acceptance.


## P561 — Exchange finance reconciliation and orchestration workbench
- Store Admin Accounting now surfaces the tenant-scoped exchange lifecycle reconciliation and orchestration lists. It exposes bounded process-due and dead-letter retry controls through existing finance journal-manage/recent-MFA endpoints.
- Diagnostics now distinguish dead-lettered accounting orchestration. GAP-211 remains PARTIAL pending finance acceptance and remaining end-to-end lifecycle closure.


## P562 — Exchange fulfilment operational integrity reconciliation
- Extended exchange lifecycle diagnostics to verify replacement inventory issue completion, carrier booking/tracking state, fulfilled-versus-delivered consistency and recipient proof. Store Admin displays the linked operational evidence.
- GAP-211 remains PARTIAL pending end-to-end finance/provider acceptance and remaining return/exchange workflow gaps.


## P563 — Customer mobile exchange replacement fulfilment status
- Restored customer exchange fulfilment status service and added authenticated customer status route alongside the existing guest route. Customer Mobile now displays exchange replacement status, carrier/tracking, issued replacement line counts and verified POD for regular and marketplace child orders.
- GAP-211 remains PARTIAL pending complete customer/store workflow and provider/finance acceptance.


## P564 — Customer exchange settlement status visibility
- Added authenticated customer exchange settlement-status route alongside the guest route. Customer Mobile displays exchange due/refund/even amount and status, latest payment attempt and refund confirmation state for regular and marketplace child orders.
- GAP-211 remains PARTIAL pending live provider, finance and complete end-to-end acceptance.


## P565 — Customer mobile exchange difference payment actions
- Customer Mobile now starts customer-due exchange payments through existing authenticated/guest payment-session APIs with HTTPS checkout URL validation, and reconciles pending/unknown outcomes through existing provider-read APIs.
- GAP-211 remains PARTIAL pending live Razorpay sandbox, deep-link/return and finance acceptance.


## P566 — Customer mobile exchange quote decisions
- Customer Mobile now supports acceptance and decline of quoted exchange offers, displays quote expiry and refreshes the order/quote state. Authenticated/guest and marketplace child-order paths are supported.
- GAP-211 remains PARTIAL pending full return/exchange workflow, provider/finance and device acceptance.


## P567 — Customer mobile exchange quote request
- Added a Customer Mobile exchange request builder for completed, paid orders with return-line/quantity selection, available replacement variant/quantity selection, reason and idempotent authenticated/guest quote submission.
- GAP-211 remains PARTIAL pending inventory/provider/finance and full device acceptance.


## P568 — Multi-line customer mobile exchange requests
- Customer Mobile exchange request builder now supports multiple returned order lines and replacement variants with per-line quantity editing in one idempotent request. Existing server-side bounds, duplicate prevention, reservation and quote rules remain authoritative.
- GAP-211 remains PARTIAL pending local, inventory/provider/finance and mobile acceptance.


## P569 — Server-bounded customer exchange return quantities
- Customer Mobile exchange requests now use the server-computed returnable-line endpoint, hide exhausted lines and cap each selected return quantity at the remaining amount after prior returns/active exchanges.
- GAP-211 remains PARTIAL pending concurrency and full provider/finance/device acceptance.


## P570 — Durable customer exchange quote idempotency
- Customer Mobile persists the exchange request key before network submission and reuses it for retries of an unchanged draft after ambiguous failures. The fingerprint scopes tenant, store, order, guest/auth mode, reason and all return/replacement lines and quantities. The key is cleared only after a successful response.
- GAP-211 remains PARTIAL; mobile build, SecureStore device, authenticated/guest API and network-interruption acceptance remain deferred.


## P571 — Customer exchange draft recovery across app restarts
- Customer Mobile now persists the complete multi-line exchange draft together with its idempotency key before submission and restores it only when tenant, store, order and guest/authenticated context match. A retry after app restart reuses the original key; successful submission clears the saved draft.
- GAP-211 remains PARTIAL; device SecureStore, app-kill/network-interruption, Expo build and API acceptance remain deferred.


## P572 — Duplicate-aware customer exchange draft recovery
- Before restoring a saved exchange draft, Customer Mobile checks server-loaded quotes for matching reason and complete return/replacement line identities and quantities. If the quote already exists, it clears the stale local draft/key and directs the customer to the existing quote instead of presenting a duplicate submission form.
- GAP-211 remains PARTIAL; mobile build/device and authenticated/guest recovery acceptance remain deferred.


## P573 — Server-authoritative exchange draft quantity recovery
- Restored Customer Mobile exchange drafts are reconciled against the latest server returnable-lines response. Exhausted lines are removed, quantities are clamped to current remaining amounts, and drafts with no eligible lines are cleared. Failed returnable-lines reads are not treated as authoritative empty results.
- GAP-211 remains PARTIAL; device, concurrency and API acceptance remain deferred.


## P574 — Customer exchange quote financial transparency
- Customer Mobile exchange quote cards now display returned and replacement line quantities, returned value, replacement value, exchange difference and settlement type from the server quote snapshot, alongside existing expiry, payment/refund and fulfilment state.
- GAP-211 remains PARTIAL; Expo/device/currency/API acceptance remains deferred.


## P575 — Customer-readable exchange returned-item identity
- Exchange quote listing now includes original order line product name, SKU and line number through tenant-correlated joins, with deterministic line ordering. Customer Mobile displays product name/SKU rather than exposing only internal line UUIDs.
- GAP-211 remains PARTIAL; PostgreSQL/RLS/API and mobile acceptance remain deferred.


## P576 — Per-order exchange draft isolation
- Customer Mobile stores exchange drafts under tenant/store/order/guest-mode scoped SecureStore keys, so drafts for separate orders do not overwrite each other. Matching legacy single-key drafts are migrated while preserving their idempotency key.
- GAP-211 remains PARTIAL; Expo/device/multi-order recovery and guest/authenticated acceptance remain deferred.


## P577 — Complete per-order exchange draft storage integration
- Corrected the P576 UI source integration so exchange draft submit, restore and cleanup consistently use the same tenant/store/order/customer-mode scoped SecureStore key. Full draft is persisted before network submission; matching legacy single-key drafts migrate without changing their idempotency key.
- P577 corrects incomplete source wiring in P576. GAP-211 remains PARTIAL; Expo/device/multi-order and authenticated/guest acceptance remain deferred.


## P578 — Customer-selected return scope
- Customer Mobile now lets customers select eligible return lines and per-line quantities for completed paid orders. The client uses server-computed remaining quantities and sends only the selected line scope through authenticated or guest APIs; non-completed cancellation remains available.
- GAP-211 remains PARTIAL; Expo/device/API/concurrency acceptance remains deferred.


## P579 — Durable customer return/cancellation request idempotency
- Customer Mobile persists cancellation/return request state and idempotency key before network submission. The fingerprint scopes tenant, store, order, guest/auth mode, reason and selected return line IDs/quantities; unchanged retries reuse the key and successful submissions clear only the scoped record.
- GAP-211 remains PARTIAL; Expo/SecureStore/API/concurrency acceptance remains deferred.


## P580 — Customer return/cancellation request history
- Customer Mobile order detail now shows authenticated and guest cancellation/return request history: type, status, reason, selected line quantities, store resolution and refund status/amount. Return-line history includes tenant-correlated product name/SKU/line number.
- GAP-211 remains PARTIAL; PostgreSQL/RLS/API/Expo/device acceptance remains deferred.


## P581 — Per-order customer request draft privacy cleanup
- Added SecureStore indexes for exchange and return/cancellation draft keys. Draft keys are registered on save/restore and unregistered on success or stale cleanup; logout deletes every indexed per-order record before clearing credentials/base keys.
- GAP-211 remains PARTIAL; Expo/SecureStore/shared-device logout acceptance remains deferred.


## P582 — Immediate return request status refresh
- After selected return submission succeeds, Customer Mobile refreshes the order list and reopens the same order detail, immediately loading the new request history and updated returnable quantities. Existing in-progress cancellation navigation is preserved.
- GAP-211 remains PARTIAL; Expo/API/device acceptance remains deferred.


## P583 — Truthful customer return history loading states
- Customer Mobile now distinguishes a successfully loaded empty return/cancellation history from an unavailable history API. Failed authenticated/guest reads show a retry-oriented unavailable state instead of falsely reporting no requests.
- GAP-211 remains PARTIAL; Expo/API/device failure-state acceptance remains deferred.


## P584 — Customer-visible provider refund evidence
- Customer return history now includes provider refund reference, confirmation timestamp and tenant-correlated immutable refund events. Customer Mobile displays refund method/status/amount and the provider confirmation timeline.
- GAP-211 remains PARTIAL; PostgreSQL/RLS/API/provider-event and Expo/device acceptance remain deferred.


## P585 — Finance-governed exchange settlement remediation
- Exchange reconciliation now returns order/store correlation and Store Admin Accounting exposes finance/MFA-gated payment-link reconciliation for customer-due settlements and dispatch/reconciliation for customer-refund settlements. Existing provider service enforces identity, amount, audit and unknown-outcome handling; refund action requires explicit UI confirmation.
- GAP-211 remains PARTIAL; PostgreSQL/RLS/build/finance/MFA/Razorpay sandbox/browser acceptance remains deferred.


## P586 — Exchange settlement refund evidence integrity
- Exchange reconciliation now validates confirmed refund amount, provider reference, confirmation timestamp, immutable provider confirmation event and original Razorpay payment identity. Store Admin shows refund state, confirmed amount, evidence issue count, attempts and last provider error. Diagnostics remain read-only; P585 is the explicit remediation action.
- GAP-211 remains PARTIAL; PostgreSQL/RLS/build/finance/provider/browser acceptance remains deferred.


## P587 — Exchange customer payment evidence integrity
- Exchange lifecycle reconciliation now checks confirmed customer-due payment attempts for exact settlement amount/currency, provider reference and payment-link identity, payload hash, settlement reference consistency and matching immutable payment-confirmed event. It flags missing or inconsistent provider evidence and payment amount mismatch.
- Store Admin displays confirmed payment amount, provider reference, payment link, confirmation timestamp and evidence issue count alongside exchange settlement diagnostics. Read-only diagnostics; no payment dispatch/reconciliation is triggered by the view. GAP-211 remains PARTIAL.


## P588 — Exchange payment reference consumption uniqueness
- Confirmed exchange payment reference consumption is now serialized with a transaction advisory lock. A provider payment reference already consumed by another confirmed attempt is rejected; each settlement can have only one confirmed payment attempt.
- Added database partial unique indexes for tenant-scoped confirmed provider references and one confirmed attempt per settlement, with migration preflight that stops on existing duplicate evidence rather than silently rewriting it. GAP-211 remains PARTIAL pending historical data review and runtime/provider acceptance.


## P589 — Exchange payment attempt freshness diagnostics
- Exchange lifecycle reconciliation now flags payment attempts stuck in requesting/unknown for more than 15 minutes and ready payment links whose expiry has passed. It returns latest attempt status, expiry, update time and provider error; Store Admin exposes these details beside confirmed payment evidence.
- Diagnostics are read-only and do not automatically create another payment link or dispatch a provider operation. GAP-211 remains PARTIAL.


## P590 — Historical duplicate exchange payment evidence diagnostics
- Added lifecycle reconciliation checks for duplicate confirmed provider payment references across exchange attempts and multiple confirmed payment attempts within one settlement. Store Admin displays both counts to support safe remediation before/after P588 uniqueness migration.
- Diagnostics are read-only; no historical payment evidence is rewritten. GAP-211 remains PARTIAL.


## P591 — Exchange refund provider-reference uniqueness
- Provider refund references are now serialized during exchange refund confirmation and cannot be consumed by another exchange refund within the same tenant. A partial unique index enforces non-null provider refund reference uniqueness; migration preflight halts on historical duplicates for manual review.
- GAP-211 remains PARTIAL pending migration/runtime/provider acceptance.


## P592 — Exchange refund event-to-settlement evidence convergence
- Confirmed exchange refund evidence now requires exact settlement amount/currency, non-empty payload hash and an immutable `refund_confirmed` event matching the refund record's provider reference and payload hash, while preserving correlation to the original confirmed Razorpay payment.
- GAP-211 remains PARTIAL pending PostgreSQL/RLS, finance and provider acceptance.


## P593 — Exchange refund attempt freshness diagnostics
- Exchange lifecycle reconciliation now flags pending-dispatch, submitted or outcome-unknown refund attempts that have not updated for more than 15 minutes. It returns last update and confirmation timestamps; Store Admin displays stale count and refund timing alongside provider reference, dispatch attempts and last error.
- This is read-only monitoring; it does not dispatch another refund. GAP-211 remains PARTIAL.


## P594 — Exchange refund dispatch worker leases
- Added tenant-scoped, two-minute settlement dispatch leases acquired transactionally before external provider refund operations. A concurrent caller is rejected while a lease is active; the owner releases only its own token in a finally block, and expired leases can be reclaimed. The worker skips settlements with active leases.
- Lease rows use forced RLS and a settlement foreign key. GAP-211 remains PARTIAL pending PostgreSQL multi-worker/provider acceptance.


## P595 — Exchange refund retry governance
- Added durable next-attempt and last-attempt timestamps plus retry-policy version for exchange refunds. Worker honors the due schedule; dispatch uses capped exponential backoff and moves a refund to manual review after ten provider dispatch attempts or a definitive rejection. Store Admin shows next retry and last attempt.
- GAP-211 remains PARTIAL pending PostgreSQL/worker/provider acceptance and finance-reviewed recovery procedure.


## P596 — Finance-reviewed exchange refund recovery
- Added an explicit finance/MFA-gated action to reopen a refund in manual review for provider reconciliation. It requires a review note, records prior dispatch-attempt count in an immutable tenant-scoped review event, resets the retry counter only after that evidence is stored, and returns the refund to outcome_unknown so provider reconciliation runs before any new dispatch.
- Added missing finance service wrappers consumed by existing finance routes and repaired the malformed dispatch-attempt SELECT string quoting. GAP-211 remains PARTIAL pending runtime/provider/finance acceptance.


## P597 — Exchange refund review audit visibility
- Finance exchange lifecycle reconciliation now includes immutable refund review-event count, latest reviewer actor/time/note and the dispatch-attempt count before reopening. Store Admin displays this audit evidence beside refund retry and provider diagnostics.
- The view is read-only and does not alter refund state. GAP-211 remains PARTIAL.


## P598 — Refund-dispute evidence reconciliation leases
- Added durable tenant-scoped expiring leases around provider status lookups for ambiguous evidence submissions. Row-locked claim and lease-token ownership prevent concurrent reconciliations from racing state transitions.
- Successful and failed provider lookups release the lease; expired leases recover abandoned work. Stale reconciliation queue excludes active leases.
- GAP-102 remains PARTIAL pending live provider acceptance and runtime validation.


## P599 — Bounded exchange refund review history
- Exchange finance reconciliation now returns the latest ten immutable refund review events, including action, reviewer, timestamp, reason and prior dispatch-attempt count. Store Admin renders the bounded history alongside the latest review summary.
- GAP-211 remains PARTIAL; history display is read-only.


## P600 — Customer exchange settlement evidence transparency
- Authenticated and guest exchange settlement-status responses now include payment/refund provider references, confirmation timestamps, dispatch diagnostics and immutable payment/refund event timelines. Customer Mobile displays the evidence so payment/refund states are distinguishable from merely pending or submitted states.
- GAP-211 remains PARTIAL pending API/Expo/device, PostgreSQL/RLS and Razorpay acceptance.


## P601 — Exchange refund manual-review maker-checker
- Replaced one-step refund reopen with immutable review requests and independent approval/rejection decisions. Requester self-approval is blocked.
- Approval requires current manual-review state and unchanged dispatch-attempt count; only approved requests return the refund to outcome_unknown for provider reconciliation. Store Admin includes the pending review queue.
- GAP-211 remains PARTIAL pending finance/provider/runtime acceptance.


## P602 — Exchange refund reopen decision history
- Added tenant-scoped bounded latest-ten history for maker-checker reopen requests and decisions, including requester/reviewer identity, notes, timestamps, decision and dispatch-attempt snapshot.
- Store Admin exposes the complete request/decision timeline, including pending and rejected requests, alongside the exchange refund reconciliation workbench.
- GAP-211 remains PARTIAL pending finance/provider/runtime acceptance.


## P603 — Exchange settlement customer evidence projection completion
- Completed the shared authenticated/guest settlement-status SQL projection consumed by Customer Mobile. It returns payment provider reference/link, confirmation timestamp and error; refund provider reference, attempts, error and update/confirmation times; plus tenant-correlated immutable payment/refund event timelines.
- GAP-211 remains PARTIAL pending PostgreSQL/RLS, API/Expo/device and Razorpay acceptance.


## P604 — Provider dispute snapshot freshness
- Added explicit timestamp freshness checks to provider dispute webhook synchronization. Older snapshots are retained as provider evidence but cannot regress status, deadline, latest-event timestamp or trigger chargeback/marketplace financial side effects.
- GAP-139 remains PARTIAL pending provider-specific and runtime acceptance.


## P605 — Bounded customer exchange event timelines
- Bounded customer-facing exchange payment/refund event arrays to the latest 20 entries while returning total event counts. Customer Mobile indicates when it is showing a truncated latest-event window. This prevents unbounded history payload growth while retaining visibility of the full event count.
- GAP-211 remains PARTIAL pending API/Expo/device and PostgreSQL acceptance.


## P607 — Provider evidence submission reference recovery
- Added immutable tenant-scoped maker-checker requests/decisions to recover provider submission references missing from ambiguous evidence submissions.
- Request requires an HTTPS support/dashboard evidence reference and explanation. Independent reviewer with recent MFA approves/rejects; approval revalidates the source is still outcome_unknown, has no reference and has no active reconciliation lease.
- Approved reference is attached without changing outcome_unknown; provider status reconciliation must still confirm acceptance. No blind resend or provider acceptance is inferred.
- GAP-102 remains PARTIAL pending provider/runtime acceptance.


## P608 — Chargeback posting worker leases
- Added durable processing status and expiring lease token to the chargeback ledger posting outbox. Workers atomically claim due pending or expired processing rows and recheck due/lease state under lock.
- Successful posting clears the lease. Failed posting clears the lease and preserves capped exponential backoff and ten-attempt dead-lettering. Expired claims recover after worker crashes.
- GAP-139 remains PARTIAL pending finance/provider/runtime acceptance.


## P609 — Chargeback retry budget accuracy
- Reserve-prerequisite-blocked terminal chargeback postings now defer with a short schedule and release the worker lease without consuming the journal posting retry budget.
- Ten-attempt dead-letter policy now reflects actual failed/abandoned posting attempts rather than temporary dependency ordering.
- GAP-139 remains PARTIAL pending finance/provider/runtime acceptance.


## P610 — Chargeback reserve and terminal-outcome integrity audit
- Extended the existing chargeback posting integrity projection to correlate terminal postings with their reserve outbox event.
- Added detection for missing reserve events, terminal postings before reserve completion, reserve/terminal amount or currency drift, and contradictory won/lost financial outcomes.
- Audit is read-only and tenant-scoped. GAP-139 remains PARTIAL pending PostgreSQL/RLS, finance, API/UI, build and provider acceptance.


## P611 — Dispute-to-chargeback journal outcome reconciliation
- Extended the existing chargeback integrity endpoint to start from commerce disputes as well as outbox rows, making missing expected terminal postings visible.
- Detects won/lost disputes whose release/write-off journal is missing or not posted, terminal postings on nonterminal disputes, and provider-outcome/financial-outcome contradictions.
- Read-only and tenant-scoped. GAP-139 remains PARTIAL pending PostgreSQL/RLS, finance, API/UI, build and provider acceptance.


## P612 — Superadmin dispute integrity finding identity
- Corrected the chargeback integrity findings list to display dispute IDs for dispute-originated issues that have no outbox row, label identifier types and use stable React keys.
- Corrected P611 source contract regex escaping and extended route/UI integration assertions. GAP-139 remains PARTIAL pending browser/API/database/finance acceptance.


## P613 — Scheduled commerce chargeback posting worker
- Added a dedicated bounded polling worker for active tenants, delegating chargeback reserve/release/write-off posting to the existing lease-fenced idempotent service.
- Added API/root package commands, one-shot mode, bounded polling/batch settings, graceful shutdown, per-tenant error isolation and an operational runbook.
- Provider dispute webhooks remain authoritative for won/lost outcomes. GAP-139 remains PARTIAL pending worker/runtime, PostgreSQL/RLS, finance and provider acceptance.


## P614 — Commerce dispute evidence reconciliation leases
- Added durable tenant-scoped expiring leases to provider evidence status reconciliation. Manual and scheduled reconciliation share the same lease-fenced service path.
- Reconciliation attempts now have bounded retry scheduling and a ten-attempt automatic ceiling; pending/unknown provider outcomes remain visible for manual review after the ceiling.
- GAP-139 remains PARTIAL pending worker runtime, PostgreSQL/RLS, multi-worker, provider and finance acceptance.


## P615 — Chargeback manual retry audit evidence
- Manual retry of dead-lettered chargeback postings now requires a reason and records an immutable tenant-scoped retry event in the same transaction as requeueing.
- Finance posting queue exposes manual retry count, latest reviewer, timestamp and reason. GAP-139 remains PARTIAL pending PostgreSQL/RLS, finance, provider and runtime acceptance.


| P616 | Commerce order-dispute provider polling | Source delivered - runtime pending | Lease-fenced tenant-scoped polling of open disputes; provider-read governance; canonical webhook sync, idempotent events and capped retry backoff |


| P617 | Commerce dispute polling operations visibility | Source delivered - runtime pending | Expose provider poll recency, schedule, retry count, lease expiry and bounded error diagnostics in Store Admin/Superadmin dispute review |


| P618 | Commerce dispute polling transport/UI hardening | Source delivered - runtime pending | Enforce HTTPS at the worker boundary and correct diagnostic fallback rendering to preserve provider audit and UI type contracts |


| P619 | Commerce dispute poller PostgreSQL claim correctness | Source delivered - runtime pending | Align bounded SKIP LOCKED claim ordering and lease/retry interval arithmetic with PostgreSQL query grammar |


| P620 | Commerce dispute provider snapshot identity guards | Source delivered - runtime pending | Reject provider snapshot identity, payment reference, amount or currency mismatches before status synchronization |


| P621 | Commerce dispute polling bounded response streaming | Source delivered - runtime pending | Enforce the provider snapshot size limit during streamed response consumption, not only after full-body allocation |


| P622 | Commerce dispute polling retry de-synchronization | Source delivered - runtime pending | Apply bounded jitter to capped exponential retry backoff to reduce synchronized provider retry bursts |


| P623 | Commerce dispute polling adapter configuration hardening | Source delivered - runtime pending | Reject unsafe provider URL components and malformed authorization tokens before worker startup |


| P624 | Commerce dispute provider-code configuration guard | Source delivered - runtime pending | Validate adapter keys against the provider governance code grammar before starting scheduled polling |


| P625 | Commerce dispute provider event clock-skew guard | Source delivered - runtime pending | Reject provider snapshots with event timestamps more than five minutes ahead of local time |


| P626 | Commerce dispute adapter validation reconciliation | Source delivered - runtime pending | Apply and assert provider-code, token and HTTPS URL component guards directly in worker configuration parsing |


| P627 | Commerce dispute provider event identifier validation | Source delivered - runtime pending | Validate provider event IDs against nonblank and 180-character persistence constraints before synchronization |


| P628 | Commerce dispute poller tenant failure isolation | Source delivered - runtime pending | Isolate claim/database failures per tenant so one tenant cannot starve later tenants; preserve dispute lease fencing and retry behavior |


| P629 | Dispute evidence reconciliation tenant isolation | Source delivered - runtime pending | Isolate per-tenant candidate lookup/reconciliation failures while retaining bounded retries and submission lease rules |


| P630 | Commerce dispute poller tenant failure telemetry | Source delivered - runtime pending | Separate tenant-level claim/batch failures from dispute-level provider failures in worker summaries |


| P631 | Dispute evidence worker structured log framing | Source delivered - runtime pending | Emit tenant-level failure diagnostics as newline-delimited JSON records for log collectors |


| P632 | Commerce dispute poll adapter configuration bounds | Source delivered - runtime pending | Require typed URL/token configuration, reject padded or CR/LF tokens and cap provider bearer-token length |


| P633 | Commerce dispute provider response media-type validation | Source delivered - runtime pending | Reject non-JSON provider responses before bounded body decoding and snapshot parsing |


| P634 | Commerce dispute provider timestamp bounds | Source delivered - runtime pending | Bound occurredAt/evidenceDueAt string lengths and validate evidence due-date type before parsing |


| P635 | Commerce dispute provider Content-Length validation | Source delivered - runtime pending | Reject malformed/negative Content-Length values before consuming bounded provider snapshot bodies |


| P636 | Commerce dispute provider event-ID canonicalization | Source delivered - runtime pending | Reject padded or multiline event IDs before synchronization while retaining the 180-character persistence bound |


| P637 | Commerce dispute provider request timeout configuration | Source delivered - runtime pending | Configure bounded 1–30 second provider HTTP request timeout with a 10-second default |


| P638 | Commerce dispute provider UTF-8 validation | Source delivered - runtime pending | Reject malformed UTF-8 provider snapshot bytes before JSON parsing |


| P639 | Commerce dispute provider JSON object validation | Source delivered - runtime pending | Reject JSON arrays and primitive payloads before validating provider dispute event fields |


| P640 | Commerce dispute provider timestamp timezone validation | Source delivered - runtime pending | Require explicit UTC or numeric timezone offset for occurredAt/evidenceDueAt timestamps |


| P641 | Commerce dispute provider amount/currency validation | Source delivered - runtime pending | Validate non-negative integer minor-unit amount and three-letter currency format before dispute identity comparison |


| P643 | Commerce dispute provider validator regex regression contract | Source delivered - runtime pending | Lock the P642 regex correction with focused regression assertions for CR/LF, bounded minor-unit digits and explicit timestamp offsets |

| P644 | Commerce dispute provider currency canonicalization | Source delivered - runtime pending | Require supplied currency codes to be canonical uppercase three-letter values before identity comparison |


| P645 | Commerce dispute provider event control-character guard | Source delivered - runtime pending | Reject C0, DEL and C1 control characters in provider event IDs before persistence |

| P646 | Commerce dispute provider safe numeric amount guard | Source delivered - runtime pending | Reject unsafe JavaScript numeric minor-unit values before format and stored-identity validation |


| P647 | Commerce dispute rejected declared-body cancellation | Source delivered - runtime pending | Cancel provider response streams on malformed or oversized declared Content-Length |
| P648 | Commerce dispute unsuccessful HTTP body cancellation | Source delivered - runtime pending | Cancel non-successful provider HTTP response bodies before raising bounded errors |
| P649 | Commerce dispute unsupported media-type body cancellation | Source delivered - runtime pending | Cancel provider response bodies rejected by media-type validation |
| P650 | Commerce dispute response reader lock lifecycle | Source delivered - runtime pending | Release bounded response reader locks on all success and failure paths |

| P651 | Commerce dispute provider transport security regression contract | Source delivered - runtime pending | Guard HTTPS-only transport, redirect rejection, operation correlation, bearer authorization and bounded timeout |
| P652 | Commerce dispute snapshot integrity regression contract | Source delivered - runtime pending | Guard dispute/payment identity, financial fields, status allowlist and timestamp skew validation |

| P653 | Commerce dispute response cancellation error isolation | Source delivered - runtime pending | Preserve primary validation errors when best-effort response-body cancellation fails |
| P654 | Commerce dispute stream read failure cleanup | Source delivered - runtime pending | Cancel failed/oversized response streams and always release reader locks |
| P655 | Commerce dispute Content-Length syntax validation | Source delivered - runtime pending | Require decimal digits and a safe integer before applying response-size limits |

| P656 | Commerce dispute strict provider timestamp validation | Source delivered - runtime pending | Validate complete explicit-offset timestamp structure and calendar/time fields before parsing |
| P657 | Commerce dispute Gregorian leap-year validation | Source delivered - runtime pending | Apply Gregorian leap-year rules directly and reject year zero |
| P658 | Commerce dispute Unicode event-ID line separator guard | Source delivered - runtime pending | Reject Unicode line and paragraph separators in provider event IDs |
| P659 | Commerce dispute provider base-path preservation | Source delivered - runtime pending | Resolve dispute endpoint paths relative to configured provider adapter base URLs |
| P660 | Commerce dispute endpoint construction helper | Source delivered - runtime pending | Centralize encoded dispute endpoint construction while preserving adapter path prefixes |

| P661 | Commerce dispute canonical provider event hashing | Source delivered - runtime pending | Hash a normalized explicit projection of consumed snapshot fields for stable event idempotency |
| P662 | Commerce dispute bounded JSON parse diagnostics | Source delivered - runtime pending | Convert malformed provider JSON into a stable bounded diagnostic |
| P663 | Commerce dispute canonical hash field coverage contract | Source delivered - runtime pending | Assert all consumed provider snapshot fields are represented in canonical event hashing |
| P664 | Commerce dispute canonical hash extension isolation contract | Source delivered - runtime pending | Assert unconsumed provider extension fields cannot affect event identity hashes |
| P665 | Commerce dispute malformed JSON diagnostic contract | Source delivered - runtime pending | Guard stable non-sensitive JSON parse failure diagnostics |

| P666 | Commerce dispute optional identity hash normalization | Source delivered - runtime pending | Resolve omitted optional provider identity/financial fields to persisted dispute values in canonical event hashes |
| P667 | Commerce dispute scalar financial snapshot validation | Source delivered - runtime pending | Reject array/object amount and currency values before string conversion and identity checks |
| P668 | Commerce dispute snapshot amount type alignment | Source delivered - runtime pending | Align the Snapshot TypeScript type with validated JSON string-or-number minor-unit amounts |
| P669 | Commerce dispute canonical currency regression contract | Source delivered - runtime pending | Guard uppercase three-letter currency type and stored-identity comparison |
| P670 | Commerce dispute safe minor-unit regression contract | Source delivered - runtime pending | Guard safe numeric, bounded decimal-string and stored-amount validation |

| P671 | Commerce dispute strict indexed-access timestamp guard | Source delivered - runtime pending | Make timestamp validator compatible with strict indexed-access TypeScript settings |
| P672 | Commerce dispute provider contract suite command | Source delivered - runtime pending | Add one aggregate package command for provider polling source contracts P643–P671 |
| P673 | Commerce dispute contract runner regression guard | Source delivered - runtime pending | Assert the aggregate test command includes every phase-specific provider polling contract |
| P674 | Commerce dispute provider polling operations runbook | Source delivered - runtime pending | Document secret-safe configuration, worker operation, recovery and local acceptance |
| P675 | Commerce dispute README checkpoint reconciliation | Source delivered - runtime pending | Align repository overview with the current Section F phase and operational entry points |


## Section F — P701 delivered scope
- Provider evidence submission now persists a bounded immutable request snapshot and SHA-256 digest in the idempotency claim transaction; outbound provider I/O consumes that exact snapshot rather than reconstructing mutable evidence rows.
- Historical rows remain NULL-compatible; database shape/size constraint and immutable identity trigger added. Automatic resend remains disabled until adapter idempotency and lookup-by-key are proven.
- Source contract authored, not executed. Migration/rollback, PostgreSQL/RLS, typecheck/build, concurrency and provider sandbox acceptance remain owner-deferred. No global GAP classifications promoted.
- Next phase: P702.


## Section F — P702 delivered scope
- Provider dispatch now reads back the JSONB request snapshot and verifies its canonical SHA-256 digest before outbound I/O. Integrity mismatch transitions the claim to unknown/manual review with an append-only diagnostic event; no provider call is made.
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


## P743 — Recovery tenant-enumeration failure classification
- Expose structured classification for failures while enumerating active tenants in the dispute evidence dispatch recovery worker.
- Ensure action-required enumeration failures elevate the heartbeat to critical without changing tenant-level warning thresholds.
- Acceptance: focused source contract; local worker/runtime, database fault injection, build and alert-routing acceptance remain owner-deferred.


## P744 — Recovery enumeration alert consistency
- Ensure action-required tenant-enumeration failures set both critical severity and the heartbeat alert boolean, without changing threshold-based warning semantics.
- Acceptance: focused source contract; runtime, build, PostgreSQL and alert-routing checks remain owner-deferred.


## P745 — Durable recovery failure history
- Persist worker poll failure summaries with stable codes, scope, severity, action-required state and occurrence counts. Make writes replay-safe and history append-only.
- Acceptance: focused source contract; migration/rollback, runtime, PostgreSQL privilege review, retention and operational UI remain deferred.


## P746 — Recovery incident lifecycle foundation
- Maintain one incident per worker/scope/stable failure code, aggregate repeated occurrences, preserve active acknowledgement and reopen resolved incidents on recurrence.
- Add constrained lifecycle metadata and indexes. Authenticated operations API, UI, migration/runtime acceptance and concurrency verification remain follow-up work.


## P747 — Superadmin recovery incident read API
- Expose permission-protected incident history and lifecycle status with bounded filters, deterministic operational ordering and active critical/action-required summary counts.
- Follow-up acceptance includes permission catalog grants, UI integration, API build and database runtime checks.


## P748 — Recovery incident permission provisioning
- Register the read permission and grant it to Platform Operations and Platform Security using idempotent migration operations; provide a scoped rollback.
- Acceptance: migration contract authored; database execution and deployed role review remain required.


## P749 — Recovery incident acknowledgement and resolution
- Add MFA-protected, permission-gated operator actions with reason capture, guarded lifecycle transitions and platform audit evidence.
- Acceptance: route contract authored; permission migration, API/MFA runtime, audit persistence and browser validation remain required.


## P750 — Superadmin recovery incident workspace
- Add incident monitoring UI with severity/state filters, actionable summary, diagnostics and reason-captured lifecycle actions.
- Acceptance: source contract authored; browser, responsive, API/MFA and build validation remain required.


## Section F — P761 delivered scope
- Added a permission-protected Superadmin recovery access-audit history endpoint. It supports actor/action filters, a 1–365 day window, deterministic newest-first ordering, and bounded limit/offset pagination (maximum page size 200 and offset 10,000).
- Returned fields are limited to audit identity, actor, action, metadata and timestamp. Every audit-history read is itself recorded as `access_audit_list` with bounded filter metadata and result count.
- Added a created-at/id index and a focused P761 source-contract test. Test authored but not executed; migration, database query performance, permission/runtime and browser acceptance remain owner-deferred. No functional GAP is marked resolved solely by this platform observability increment.
- Latest completed phase: P761. Next phase: P762.


## Section F — P762 delivered scope
- Extended the Superadmin Recovery Incidents workspace with an on-demand access-audit view, showing timestamp, platform actor, action and structured metadata from the P761 bounded history API.
- Audit data is loaded only after an operator requests it; existing incident list, lifecycle, history, playbook and analytics flows remain intact. Added focused UI source-contract coverage. Test authored but not executed; browser, responsive, permission and integrated API acceptance remain owner-deferred.
- No functional GAP status promotion. Latest completed phase: P762. Next phase: P763.


## Section F — P763 delivered scope
- Enhanced the Superadmin recovery audit workspace with exact actor and action filters, total-result visibility and incremental 100-row pagination using the P761 API's bounded offset contract.
- Filter changes reload from offset zero; Load more appends the next page without discarding already displayed entries. Existing incident operations and on-demand audit loading are preserved. Added focused UI source-contract coverage; test authored but not executed.
- Browser/responsive/API integration and large-history performance acceptance remain owner-deferred. No functional GAP status promotion. Latest completed phase: P763. Next phase: P764.


## Section F — P764 delivered scope
- Corrected the recovery audit workspace empty-result state: once an audit query has run, the filter and result panel remains visible even when the selected actor/action filter returns zero entries. Operators can adjust filters and rerun without needing a prior non-empty result.
- Added focused UI source-contract coverage; test authored but not executed. Browser and integrated API acceptance remain owner-deferred. No functional GAP status promotion. Latest completed phase: P764. Next phase: P765.


## Section F — P765 delivered scope
- Added a dedicated rollback migration for the P761 recovery-audit chronology index, scoped to that index only; the audit table and previously provisioned actor/action indexes remain intact.
- Added a focused migration/rollback source-contract test. Test authored but not executed; migration apply/rollback and PostgreSQL acceptance remain owner-deferred. No functional GAP status promotion. Latest completed phase: P765. Next phase: P766.


## Section F — P766 delivered scope
- Registered focused P761 recovery access-audit API, P762–P764 Superadmin audit UI and P765 migration/rollback source-contract suites as runnable backend API package scripts.
- This makes the newly authored contracts discoverable and repeatable through the repository's package tooling. Commands are registered but not executed; dependency installation, Node runtime and test results remain owner-deferred. No functional GAP status promotion. Latest completed phase: P766. Next phase: P767.


## P767 — Store Admin carrier shipment operations (end-to-end source delivery)
- Added a tenant/store-scoped, newest-first carrier shipment list API with a hard 100-row bound and order/delivery status context.
- Added a Store Admin carrier operations workspace in the Delivery Dispatch view: select an eligible delivery, book using a configured carrier code, inspect booking status/tracking/attempt diagnostics, reconcile ambiguous outcomes, refresh provider tracking events and download validated labels through an authenticated API response.
- Reuses the existing server-only carrier credential configuration, idempotent shipment creation, provider lookup identity checks, signed webhook processing, bounded response/label handling and tenant/store permission guards. No provider secrets are sent to the browser. Customer mobile tracking remains on the existing parent-order tracking surface; no mobile booking controls are introduced.
- Added P767 source-contract coverage and a package script. Test authored but not executed. Provider credentials/sandbox, API build, PostgreSQL/RLS, browser download, webhook replay and mobile E2E remain owner-deferred. GAP-196 remains PARTIAL for named carrier-specific adapters, rate shopping, carrier settlement and provider certification; GAP-198 remains PARTIAL for named provider certification and exceptional manual release.


## P768 — Carrier parcel data capture and booking contract
- Added Store Admin package weight/dimension and exact carrier pickup-location capture, API-side validation, tenant/store shipment persistence and constrained migration/rollback.
- Carrier booking now carries immutable order-line snapshots and package data for provider-specific mapping. Shiprocket API lifecycle remains P769; no external provider call or certification is claimed in P768.
- Source-contract coverage authored and registered, not executed. Database apply/rollback, build, browser and provider acceptance remain owner-deferred. GAP-196/GAP-198 remain PARTIAL.


## Section F — P769 implementation increment (in progress)
- Introduced a dedicated Shiprocket client module with server-only tenant credential configuration, auth token cache and single-flight refresh. Credentials are read from DELIVERY_SHIPROCKET_CREDENTIALS_JSON and are never sent to client applications.
- Added request mapping and guarded methods for courier serviceability, adhoc order creation, AWB assignment, pickup generation, AWB tracking and cancellation. Provider responses are bounded and outbound calls have explicit timeouts.
- This is a backend integration foundation only. The module is not yet connected to carrier shipment persistence, Store Admin controls, webhook normalization, customer tracking or Superadmin monitoring. P769 remains open until the full lifecycle is integrated and verified. No GAP status promotion.


## P769 — Native Shiprocket booking integration increment
- The existing delivery booking path now branches to a dedicated Shiprocket lifecycle: validated order snapshot mapping → adhoc order creation → immediate provider ID persistence → AWB assignment → pickup request → label generation.
- Database records now retain provider order ID, provider shipment ID, AWB, courier name, provider status and pickup-request timestamp. Ambiguous post-booking failures remain outcome_unknown to prevent duplicate booking attempts.
- Remaining P769 scope: safe provider reconciliation, webhook/event normalization, tracking refresh and label download, Store Admin serviceability/rate/courier UI, customer-facing tracking and Superadmin operational monitoring. No Section F gap is closed by this increment.


## P769 — Shiprocket tracking and webhook integration increment
- Native Shiprocket tracking refresh now retrieves AWB tracking activities, generates stable event identities and feeds normalized provider updates into the existing append-only, idempotent carrier webhook application service.
- Native webhook normalization accepts common nested Shiprocket event shapes, derives stable fallback event IDs and maps pickup, transit, delivery, RTO, cancellation and undelivered statuses. Unknown provider statuses are safely ignored rather than coerced.
- Shiprocket label download enforces HTTPS, a provider-domain allowlist, allowed media types and a 5 MB response cap. Provider sandbox payload compatibility and full event delivery certification remain deferred. P769 remains open for Store Admin serviceability/rates and Superadmin operational monitoring.


## P769 — Store Admin courier serviceability and selection increment
- Added a tenant/store-authorized Shiprocket courier serviceability API using pickup/delivery postcodes, package weight and COD mode.
- Store Admin now presents available courier names, rates and estimated delivery windows and allows the operator to select the provider courier ID for booking. Shipment rows expose Shiprocket provider order/shipment IDs, courier and provider status.
- UI and route postcode validation were corrected to enforce six numeric digits. Actual provider rates and ETA remain dependent on tenant Shiprocket account eligibility and sandbox/live credentials. P769 remains open for Superadmin monitoring and end-to-end runtime/provider verification.


## P769 — Superadmin carrier provider monitoring
- Added cross-tenant carrier shipment aggregation behind a dedicated platform read permission. Each tenant is queried under its own RLS context; only operational aggregates are returned.
- Added Superadmin Carrier Provider Operations workspace with shipment totals, action-required and unknown-outcome counts, tenant/carrier filters and last-update visibility. No customer PII is exposed.
- Provider sandbox, mobile/customer tracking and end-to-end verification remain open.


## P769 — Recover known Shiprocket shipment IDs after partial booking failures
- Provider reconciliation now looks up the persisted Shiprocket shipment ID and verifies both provider shipment and order IDs before changing local state.
- When the provider confirms the shipment exists, reconciliation repairs missing AWB assignment, pickup scheduling and label generation in sequence, persisting each resulting identifier/milestone without recreating the provider order.
- If the initial create-order call failed before any provider shipment ID was persisted, automatic rebooking remains blocked; that case requires manual provider-account investigation.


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


## P769 closeout — implementation scope complete; acceptance deferred
- Native Shiprocket delivery/exchange booking, serviceability, AWB/pickup/label lifecycle, webhook authentication and tracking, cancellation/NDR, tenant credential vault/key rotation, ambiguous create recovery, Superadmin monitoring, account statement/weight discrepancy import and maker-checker finance journal posting are implemented in source across API, database, Store Admin, Superadmin and existing customer tracking surfaces.
- P769 source-contract tests are registered but not executed. PostgreSQL migrations/RLS, API build, browser/mobile checks, provider payload compatibility, sandbox order/label/webhook/cancellation/statement validation and finance sign-off remain owner-deferred. Do not call Shiprocket production-certified.
- P769 implementation is closed; GAP-196 and GAP-198 remain PARTIAL because additional carrier connectors/certification and exceptional multi-store manual release are still open. Next phase: P770 — exceptional multi-store carrier manual release with two-person approval and safe no-active-provider-run proof.

## P770 — Exceptional multi-store carrier manual release
- Added a platform-only, two-person manual release workflow for consolidated marketplace delivery runs that are still `ready_for_dispatch`.
- Before request creation, the API proves the parent has no provider run ID/tracking code and every child store delivery is queued, unassigned, has no external carrier claim/status and has no active carrier shipment. The normalized proof is hashed and persisted.
- A different Platform Operations/Security operator must complete recent MFA and approve. Approval recomputes the proof under parent-user and per-tenant RLS context; any changed delivery, provider reference or carrier shipment blocks release.
- Successful approval atomically marks the parent run cancelled (returning queued child fulfilment to store-level dispatch) and appends immutable platform and marketplace run events. Superadmin now has request and independent-approval UI.
- Tests authored and registered, not executed. PostgreSQL migration/RLS/concurrency, API build and Superadmin browser acceptance remain owner-deferred. GAP-198 remains PARTIAL pending provider certification and exceptional release acceptance.


## P771 — Native Delhivery B2C carrier integration (in progress on working branch)
- Added a tenant-encrypted Delhivery credential vault using the existing AES-256-GCM keyring, with staging/production token separation, exact client identity, seller GSTIN, disable controls and one-time scan-push token rotation.
- Added native B2C pincode serviceability, form-encoded shipment manifestation, HSN/GSTIN/e-waybill validation, waybill persistence, tracking, PDF label retrieval, warehouse pickup requests, pre-pickup cancellation, supported NDR actions and tenant-authenticated scan-push webhooks.
- Connected Store Admin credential and shipment workflows, customer-mobile and storefront web external carrier/AWB tracking, and Superadmin carrier recovery/monitoring. Added provider pickup/action reference persistence and rollback.
- Delhivery multi-HSN values are serialized one per order unit as a comma-separated HSN string and require staging-account acceptance. Deferred-delivery NDR is guarded by first-pending-scan availability and the six-day provider limit; asynchronous UPL results can be polled and correlated. Provider account-side webhook registration and live staging certification remain owner acceptance.
- P771 source tests are authored and registered but not executed. API build, migrations/RLS, browser acceptance and provider certification remain deferred. P771 is not merged or complete; final main delivery must be one squash commit.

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
