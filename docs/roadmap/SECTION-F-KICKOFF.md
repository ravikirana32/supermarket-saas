## P774 — Delhivery exchange replacement cancellation and NDR lifecycle
- Implemented exchange-aware cancellation history and safe replay handling for existing Delhivery shipment cancellation operations.
- Completed the Delhivery NDR action and provider-result APIs already referenced by the delivery router: reattempt, edit details, defer delivery, persisted provider action IDs, exact waybill outcome correlation and exchange fulfilment event history. Unknown post-submit outcomes remain manual-review states; no blind retry.
- Store Admin shipment list distinguishes exchange replacement fulfilments. Added focused P774 source-contract coverage and an API package script. Tests are authored, not executed; runtime/build/database/provider/browser/device acceptance remains owner-deferred. No gap status promotion.

## P773 — Delhivery exchange replacement tracking convergence
- Extended the existing Store Admin carrier tracking refresh path to load the exchange replacement fulfilment identity and persist Delhivery scan history directly to the exchange fulfilment event stream. This makes carrier scans visible to the existing replacement-order history consumers instead of sending exchange-only shipments through the delivery-only webhook resolver.
- Scan history writes are tenant/fulfilment/tracking scoped and suppress exact repeated status/note observations. The carrier shipment provider status and tracking code are refreshed while in-flight NDR, pickup and cancellation operation states are protected from stale tracking overwrites.
- Added a focused P773 source-contract suite. Tests are authored but not executed. TypeScript build, API integration, PostgreSQL/RLS, event replay/concurrency and Store Admin/customer mobile browser/device acceptance remain owner-deferred. No GAP status is promoted from source-only evidence.

# Section F Kickoff — P298 onward

## Current baseline
- Repository: ravikirana32/supermarket-saas
- Branch: main
- Current phase: P298 — Razorpay Standard Checkout
- Section E source closeout: P291–P297 complete
- Local validation remains owner-deferred.

## Phase sequence
| Phase | Focus | Primary gaps |
|---|---|---|
| P298 | Direct Razorpay Standard Payment Links for authenticated and guest checkout | GAP-133, GAP-140, GAP-177 |
| P299 | Razorpay refund dispatch, webhooks and unknown-outcome reconciliation | GAP-139, GAP-140, GAP-177 |
| P300 | Chargeback ledger posting and evidence retention | GAP-139, GAP-140, dispute gaps |
| P301 | Durable marketplace saga crash recovery and compensation | GAP-180, GAP-187 |
| P302 | Multi-store partial capture and settlement reconciliation | GAP-182 and related marketplace settlement gaps |

The sequence is provisional and is refined after each source-level audit. Do not duplicate P288 Razorpay Route work: marketplace seller split transfers, parent/child allocation snapshots, transfer reversals and reconciliation checkpoints already exist. Standard single-store Payment Links are a separate checkout path.

## P298 delivered scope
- Direct Razorpay Standard Payment Link creation with INR/full-payment policy.
- Authenticated and guest checkout session wiring.
- Per-session-attempt provider references, unknown-outcome lookup recovery and expired-link renewal.
- Signed callback and payment_link.paid webhook.
- Provider API re-fetch, captured payment verification, exact amount/currency/reference/session checks.
- Idempotent callback/webhook replay handling and tenant/store-derived return routing.
- Deployment feature flag and environment contract.

## Remaining Section F focus
P299 now integrates provider refund initiation and refund status webhooks with the existing refund state machine, proportional loyalty/referral reversal, refund accounting and unknown-outcome recovery. P300 will complete dispute/chargeback ledger and evidence lifecycle; P301 and P302 address marketplace saga crash recovery and multi-store settlement gaps.


## P299 delivered scope
- Direct Razorpay refund dispatch for captured INR Standard Checkout payments using the local refund UUID as the stable X-Refund-Idempotency key.
- Signed refund.processed/refund.failed webhooks with provider refund/payment API re-fetch and identity validation.
- Unknown-outcome reconciliation and same-key retry after provider no-match; Store Admin controls require recent MFA for retry.
- Existing partial refund caps and loyalty/referral reversal logic are reused. Chargeback accounting/evidence remain P300.


## P303–P331 cumulative Section F additions
- P303–P309: Store Admin delivery profile/zones/slots, driver availability, polygon geofences, workload-balanced dispatch, delivery tax summary, customer delivery issue handling and recurring slot calendars.
- P310–P313: item-level commerce return inspection/restocking, governed Razorpay payment reconciliation, multi-store partial capture and legacy marketplace saga review.
- P314–P320: driver invitations/shifts, MultiPolygon geometry, interactive delivery-zone map editor, road-aware routing, delivery notifications/slot reminders and supplier-return receipt/discrepancy evidence.
- P321–P327: exact supplier invoice/PO matching, GRN allocation, supplier credit notes, supplier-accepted return evidence and TDS withholding with migration/contract corrections.
- P328–P331: Store Admin supplier finance operations, partial PSP settlement allocations/replay and finance request/UI idempotency hardening.
- P332–P340: Section F gap audit, bounded carrier adapter responses, supplier debit-note claims/settlement, cumulative claim tax controls and database transition/settlement invariants.

## P332 audit — remaining Section F functional scope
The source audit confirms Section F is **not yet complete**. Priority residuals include multi-store courier consolidation and shared route/ETA (GAP-183/198), carrier integration (GAP-196), supplier invoice/payment approval workflows and statutory TDS governance (GAP-204), marketplace chargeback/seller-settlement convergence (GAP-139/140/177/182/205/207), POS/ecommerce return/exchange finance (GAP-211/217), and delivery serviceability edge cases (GAP-134/170/178). Finance admin UI is now PARTIAL rather than API-only (GAP-202). User-deferred runtime validation is tracked separately and is not used to claim functional completion.


## Section F — P341 implementation update — 2026-12-03
- Added a customer-facing marketplace parent-order delivery rollup across all child-store deliveries: configured/missing legs, queued/active/delivered/attention counts, per-store tracking identifiers and delivery timestamps.
- The rollup explicitly reports that courier, shared route and shared ETA are not consolidated yet; existing store-owned delivery legs and authorization boundaries remain unchanged.
- GAP-183 (PARTIAL) / GAP-198 (OPEN) remain PARTIAL. This is a visibility foundation only; multi-store serviceability/fee aggregation, single-courier dispatch, shared route/ETA and cross-store operational orchestration remain functional work.
- Local typecheck/build, tests, PostgreSQL/RLS and browser acceptance remain owner-deferred.


## Section F — P342 implementation update — 2026-12-03
- Added a marketplace-channel delivery quote preflight for every child-store cart before the parent order saga creates any child order.
- Preflight validates each store's delivery enablement, service-zone match, maximum distance, COD policy, required slot, slot timing, delivery tax configuration and per-store fee calculation. Checkout repeats the authoritative quote and atomically reserves slot capacity.
- Fixed propagation of each cart's requested delivery slot through marketplace cart resolution so both preflight and child checkout use the same selected slot.
- GAP-183/GAP-198 remain PARTIAL: this prevents avoidable partial parent-order creation when one store cannot serve the address, but does not aggregate a shared delivery fee or dispatch a shared courier/route/ETA.
- Local typecheck/build, tests, PostgreSQL/RLS, slot-race and browser acceptance remain owner-deferred.


## Section F — P343 implementation update — 2026-12-03
- Added maker-checker approval for newly created supplier invoices: new invoices enter pending approval, and a different authenticated user with finance invoice-management permission and recent MFA must approve or reject with a reason.
- Supplier payments are blocked until the invoice is approved. Existing invoices are backfilled as approved to preserve historical payment behavior.
- Added tenant-isolated append-only approval evidence and rollback migration. Supplier payment approvals and statutory TDS governance remain outstanding.
- GAP-204 remains PARTIAL. Local migration/rollback, PostgreSQL/RLS/concurrency, typecheck/build, tests and Store Admin browser acceptance remain owner-deferred.


## P341–P343 cumulative delivery and supplier finance additions
- P341: parent-order delivery visibility rollup across independent store legs; no shared courier/route/ETA.
- P342: per-store marketplace delivery serviceability and slot quote preflight before parent saga creation.
- P343: maker-checker supplier invoice approval and payment gate for newly created invoices.
- Status reconciliation: GAP-183 is PARTIAL; GAP-198 remains OPEN until actual single-courier and shared route/ETA orchestration is delivered. GAP-204 remains PARTIAL for payment approvals and statutory TDS governance.


## Section F — P345 implementation update — 2026-12-03
- Extended marketplace delivery preflight to return selected slot windows and require all child stores to select a slot when any store selects one; the requested windows must overlap before the parent saga starts.
- This is a coordination guard only. Each store still reserves its own capacity during child checkout; no cross-store capacity pool, single courier, shared route or ETA is claimed.
- GAP-183 remains PARTIAL and GAP-198 remains OPEN. Local typecheck/build, tests, PostgreSQL/RLS, concurrent slot-capacity and browser acceptance remain owner-deferred.


## Section F — P346 implementation update — 2026-12-03
- Supplier payment initiation is maker-checker gated: a different MFA-verified finance user must approve/reject before posting.
- Approval replay uses the original payment idempotency key. GAP-204 remains PARTIAL for statutory TDS governance and supplier portal workflow.
- Migration, RLS, concurrency, build/test and browser acceptance remain owner-deferred.


# P347 — Effective-dated supplier TDS rule governance

## Delivered
- Added tenant-scoped, effective-dated TDS section/rate/threshold rules linked to an active liability account.
- Rule creation requires recent MFA and rejects overlapping enabled effective periods for the same section.
- Added tenant-isolated read API and a preview API that computes incremental annual supplier threshold consumption using integer minor-unit arithmetic and India financial-year boundaries (1 April–1 April).
- Added append-only rule creation evidence and migration/rollback.

## Controls and boundaries
- Rates, thresholds and section descriptions are finance-admin supplied configuration; this phase does not assert that any configured value is current statutory advice.
- The preview is advisory and does not yet replace the payment request's manually supplied TDS values. The next phase must bind an approved rule snapshot to the maker-checker payment request and payment ledger, including lower/nil deduction certificate governance.
- Existing manual TDS withholding and payment maker-checker behavior are preserved.
- PostgreSQL migration/RLS, concurrency, typecheck/build, automated tests and browser acceptance remain owner-deferred.


## P348 delivered scope
- Selected effective-dated TDS rules now drive maker-checker supplier payment withholding. Server-calculated rate, threshold-adjusted base, amount and liability account are persisted with the selected rule snapshot.
- Supplier-level row locking serializes annual threshold consumption. Existing manual withholding remains supported for compatibility; lower/nil certificate and statutory reporting work remains.


## P349 delivered scope
- Store Admin now exposes the supplier payment maker-checker queue and effective-dated TDS rule creation/listing. Rule-backed payment initiation selects a configured rule ID and the server owns the calculation.
- Corrected replay fingerprinting and zero-taxable threshold behavior. Lower/nil certificates, PAN classification, supplier portal and statutory reporting remain open.


## P351 delivered scope
- Store Admin Accounting now includes the lower/nil TDS certificate creation and independent verification workbench alongside supplier payment approvals and TDS rules. Runtime/browser validation remains owner-deferred.


## P354 delivered scope
- Multi-store parent delivery now has a tenant-safe consolidated route-plan model with child pickup legs, destination, slot-window revalidation and optional provider-backed road-route preview/ETA.
- This does not yet book a courier or update child delivery states. GAP-198 is PARTIAL until a multi-pickup carrier connector and tracking convergence are delivered.


## P355 delivered scope
- Consolidated parent delivery plans can now be submitted to a configured HTTPS carrier that explicitly supports multi-pickup and provider idempotency. One provider run/tracking reference is persisted for the multi-store delivery.
- Unknown outcomes are held for reconciliation; no blind retry. Named carrier configuration, provider lookup/webhooks and child delivery-state convergence remain open.


## P346–P356 audit and remaining Section F work
- P346–P355 delivered ten separate commits spanning supplier finance/TDS, supplier portal, and multi-store delivery planning/dispatch. P356 adds ambiguous carrier outcome lookup reconciliation.
- GAP-198 advanced to PARTIAL. Six validation-only gaps (138, 148, 160, 168, 179, 186) are owner-DEFERRED, not treated as functional blockers.
- Outstanding functional work remains: carrier webhooks and per-store delivery convergence; named carrier integrations; marketplace seller settlement/chargeback; returns/exchanges; authoritative serviceability; statutory finance/reporting; and open platform capabilities.


## P357 delivered scope
- Signed carrier callbacks now update per-store pickup legs on the consolidated parent delivery run with immutable, idempotent event evidence.
- Provider-delivered callbacks require recipient proof and do not complete child delivery records. Store-level delivery convergence and named carrier qualification remain.


## P358 delivered scope
- Marketplace carrier webhook progress is now mirrored into the corresponding store-tenant delivery record as external carrier state with immutable evidence and stale-event protection.
- Internal delivery lifecycle and recipient proof remain authoritative; further native state/POD integration and carrier qualification remain open.


## P359 delivered scope
- Store Admin and customer mobile now expose external carrier state and consolidated multi-store tracking/ETA; customer can prepare an eligible shared delivery route plan. Recipient proof remains authoritative for delivery completion.


## P360 delivered scope
- Direct Razorpay payment links are now provider-reconciled and cancelled before expired checkout reservations are released. Captured payments are confirmed; uncertain provider outcomes defer release.
- Generic custom-adapter reconciliation remains open until adapters expose a safe status/cancel contract.


## P361 delivered scope
- Finance users can generate audited trial-balance, journal, Tally XML, Zoho CSV, GST purchase, TDS and provider-settlement exports over a bounded date range.
- E-invoice/e-way bill and statutory filing provider integrations, GST sales/return packs and certified accounting-product import acceptance remain.


## P362 delivered scope
- Accounting export audit runs can be listed by finance users; trial-balance exports now aggregate only posted entries within the selected date range.


## Section F — P363 implementation update — 2026-12-03
- Added the audited GST outward sales register for POS, ecommerce and separately itemized delivery-service tax snapshots.
- GAP-213 remains PARTIAL: GST return/credit-note adjustments, HSN/SAC classification, e-invoice/e-way bill and filing integrations remain. Local acceptance remains owner-deferred.


## P363 delivered scope
- Confirmed ecommerce refunds now reverse COGS for restocked returned quantities using original inventory issue cost, and historical missing reversals can be backfilled through the finance posting outbox.
- Ecommerce exchange replacement/price-difference settlement and disposal-loss accounting remain open.


## P364 delivered scope and numbering reconciliation
- Ecommerce restocked-return COGS reversal is tracked as P364; the repository already had P363 for the GST outward sales register, so the follow-up commit's duplicate P363 label is corrected in the roadmap. Future work continues at P365.


## P365 delivered scope
- Parent-level multi-store pickup planning now coordinates a pickup slot and secure pickup code for every child store and captures COD due per store. Store-side hand-off and COD collection remain next.


## P366 delivered scope
- Store Admin can prepare and hand over multi-store marketplace pickup orders, verify customer pickup codes and record exact COD receipts. Parent pickup progress is synchronized for the customer.
- Customer mobile pickup UI and store availability/route optimization remain.


## P367 delivered scope
- Store admins can publish dated pickup windows; marketplace customers can retrieve available windows per child store, and plan creation validates the selected windows.
- Atomic slot capacity holds/releases and customer mobile selection remain.


## P368 delivered scope
- Multi-store pickup now reserves each store's published slot capacity atomically, compensates partial reservations on failure and releases capacity when an eligible plan is cancelled before store preparation.
- Customer mobile slot selection and travel-time route optimization remain.


## P369 delivered scope
- Store admins can manage pickup windows in the dispatch view. Customers can select a published pickup slot for every child store, confirm the plan, see pickup codes/COD due and cancel before stores begin preparation.
- Road travel-time optimization and dynamic pickup sequencing remain.


## P370 delivered scope
- Multi-store pickup route order now uses configured road travel-time matrices and respects published pickup windows. Route estimates and explicit fallback reasons are persisted with the pickup run.
- Live traffic, missed-slot rerouting and customer-defined starting point remain. Local validation remains owner-deferred.


## P371 delivered scope
- Organization invitation approval is configurable per organization. Pending approval prevents email delivery; a separate tenant-owner approver with recent MFA must approve/reject, and invite creators cannot approve their own requests.
- Acceptance is blocked until approval. GAP-236 is resolved in source; local validation remains owner-deferred.


## P372 regression hardening
- Invitation creation now reads the organization approval policy in its own route transaction before deciding whether to queue email.


## P373 delivered scope
- Marketplace multi-currency checkout can retrieve a validated Frankfurter-compatible quote, record its source/as-of snapshot and preserve child local/settlement conversion evidence. Invalid or stale provider responses fail closed.
- Provider operations, multi-currency PSP settlement reconciliation and finance sign-off remain; local validation is owner-deferred.


## P374 delivered scope
- Customer mobile order details expose P370's optimized route distance/duration, per-store ETA and fallback warning. Live traffic and dynamic rerouting remain future functional gaps; local device/build acceptance remains owner-deferred.


## Section F — P375 implementation update — 2026-12-03
- Added customer-origin-aware route planning for multi-store pickup consolidation. A validated optional start coordinate contributes road distance, duration and ETA to the first pickup and route total.
- Idempotency binds the supplied origin; infeasible first-stop arrival falls back honestly to chronological slot order.
- GAP-185 remains PARTIAL for live traffic and post-dispatch rerouting; customer-defined starting point is now source-implemented.
- Local typecheck/build, contract execution, provider integration and mobile/browser acceptance remain owner-deferred.


## Section F — P376 implementation update — 2026-12-04
- Added an MFA-protected Store Admin native hand-off action for consolidated external-carrier deliveries. Carrier pickup/transit events are first observations; store confirmation applies them to the native delivery state machine.
- Requires order out_for_delivery, sequential queued/assigned/accepted → picked_up → in_transit progression, and immutable tenant-scoped evidence.
- Carrier-reported delivered remains awaiting recipient proof; native delivery completion still requires the existing OTP/signature/photo workflow.
- GAP-198 remains PARTIAL for named-carrier qualification and automated POD convergence. Local runtime validation remains owner-deferred.


## Section F — P379 implementation update — 2026-12-04
- Added per-store delivery fee and GST quote snapshots to marketplace preflight and parent saga context, converted to parent settlement currency using the saved FX snapshot.
- Customer marketplace order detail now shows aggregate delivery charges and a per-store fee/GST breakdown.
- GAP-183 remains PARTIAL: shared capacity reservation, single-courier dispatch and cross-store route/ETA orchestration remain functional work. Local validation remains owner-deferred.


## Section F — P380 implementation update — 2026-12-04
- Consolidated delivery routing now uses an OSRM-compatible matrix across every store pickup and the customer destination, optimizing pickup order against published windows with a 10-minute hand-off dwell.
- Per-store sequence, ETA, road distance/duration, destination ETA and explicit fallback warnings are persisted and exposed to carrier dispatch/customer mobile.
- GAP-183 remains PARTIAL for shared capacity reservation and complete courier lifecycle; GAP-198 remains PARTIAL for named carrier certification and automated recipient-proof convergence. Local validation remains owner-deferred.


## Section F — P381 implementation update — 2026-12-04
- Relocated all 18 root-level rollback scripts, including P376/P378/P379/P380, into the operator-managed database/migrations/rollback/ directory because automatic migration runners scan root-level SQL files.
- Added a contract to prevent future rollback scripts from being placed in the forward migration root. No functional gap count changed.


## Section F — P382 implementation update — 2026-12-04
- Added encrypted supplier PAN profiles, PAN-holder/legal-entity matching, masked-only reads and MFA maker-checker finance review with append-only tenant audit.
- This is manual finance review only; no government PAN issuer verification is claimed. GAP-204 remains PARTIAL for issuer verification, document storage, foreign supplier tax identity and statutory TDS reporting.


## Section F — P383 implementation update — 2026-12-04
- Added a bounded, finance-MFA-protected supplier TDS register CSV with masked PAN, legal entity, taxable base, effective rate, withheld amount, certificate and journal references.
- The export includes nil-rate certificate taxable bases, blocks formula injection, returns a SHA-256 digest and records an immutable tenant audit row. It is not an official eTDS/FVU filing file.
- GAP-204 remains PARTIAL for issuer verification, secure document storage, official statutory filing and three-way exception resolution. Local validation remains owner-deferred.


## Section F — P384 implementation update — 2026-12-04
- Added durable child delivery to parent run/leg mapping during signed carrier webhook sync, including a backfill for already-linked rows.
- Native OTP/signature/photo proof now atomically marks the child delivery and corresponding parent leg delivered; parent run becomes delivered only when every store leg has proof. Customer tracking shows proof confirmation time.
- GAP-198 remains PARTIAL for named carrier qualification, provider acceptance and automated exception recovery. Local validation remains owner-deferred.


## Section F — P385 implementation update — 2026-12-04
- GAP-218 and GAP-226 are DEFERRED for owner-local runtime, integration and browser acceptance, consistent with the project validation policy.
- GAP-228 is DEFERRED pending owner-authorized pnpm lockfile generation, registry/provenance review and frozen-install evidence. No generated lockfile or test result is invented.
- Current Section F status: 0 OPEN, 44 PARTIAL, 11 RESOLVED, 4 DEFERRED. Functional PARTIAL gaps remain active; Section F is not complete.


## Section F — P386 implementation update — 2026-12-04
- Added cross-store delivery slot reservation integrity checks and one-transaction child delivery claims before single-carrier dispatch. Conflicting store assignment/cancellation is blocked; deterministic provider rejection releases claims, while ambiguous outcomes remain locked for reconciliation.
- P386 completes the original GAP-183 functional scope when combined with P342/P345/P355/P357/P379/P380/P384; GAP-183 is marked RESOLVED at source level. Runtime acceptance remains owner-deferred.


## Section F — P387 implementation update — 2026-12-04
- Added idempotent carrier cancellation with explicit per-carrier capability and same-origin HTTPS cancel endpoint configuration. Cancellation is blocked once any store pickup or proof stage has begun.
- Confirmed cancellation releases all child carrier claims in one transaction; ambiguous outcomes remain reconcilable through provider lookup. Store-level fulfilment can resume after confirmed cancellation.
- GAP-198 remains PARTIAL for named carrier qualification, provider sandbox acceptance and manual exception release.


## Section F — P388 implementation update — 2026-12-04
- Added a tenant-wide customer loyalty wallet read model for all active store programmes, preserving each store's separate point balance and redemption policy.
- Customer mobile can view per-store available points, 30-day expiry totals, lifetime earned/redeemed, campaign clawback debt and a recent cross-store ledger.
- GAP-237 remains PARTIAL because points are not transferable or fungible across stores; local runtime/database/mobile acceptance remains owner-deferred.


## Section F — P388 implementation update — 2026-12-04
- Added configurable supplier PAN policy on TDS rules: optional, require finance-accepted PAN, or use a separately configured no-PAN rate. Preview and payment approval share the same policy calculation and persist effective-rate evidence.
- Lower/nil certificate application is gated on a finance-accepted PAN profile. Existing rules retain the optional default to avoid changing current payment behavior without tenant finance configuration.
- GAP-204 remains PARTIAL for government issuer verification, document storage, foreign supplier identity and official statutory filing.


## Section F — P389 implementation update — 2026-12-04
- Store Admin TDS rule workbench now exposes PAN policy and no-PAN rate configuration with statutory-use guidance.
- Added a date-bounded supplier TDS CSV download control with SHA-256 audit feedback, using the finance endpoint's existing permission/MFA controls.
- GAP-204 remains PARTIAL for government issuer verification, secure evidence storage, foreign supplier tax identity and official eTDS/FVU filing.


## Section F — P390 implementation update — 2026-12-04
- Hardened P388 PAN-aware TDS policy: corrected finance SQL template syntax and made supplier withholding entirely server-calculated, clearing client-supplied tax/certificate values before policy evaluation.
- Added focused source regression contracts. GAP-204 remains PARTIAL for government verification, secure documents, foreign tax identity and official filing.


## Section F — P391 implementation update — 2026-12-04
- Added finance maker-checker journal reversals with idempotent requests, reason codes, distinct MFA reviewer and append-only decision evidence.
- The reversal journal is posted only after approval and only if the selected fiscal period is open. Database guards protect request identity and enforce pending-to-approved/rejected transitions; original journal remains unchanged and reversal-of-reversal is blocked.
- GAP-212 is RESOLVED at source level; local migration/RLS/build and finance/accounting acceptance remain owner-deferred.


## Section F — P392 implementation update — 2026-12-04
- Child-tenant PSP dispute webhooks now link to the marketplace parent order and preserve the child store's settlement FX snapshot. Parent dispute events are idempotent and append-only.
- Customer mobile marketplace order details show disputes across child stores with provider reference, local amount, settlement impact, FX rate and evidence deadline.
- GAP-182 remains PARTIAL for seller transfer reversal/recovery and platform reserve/chargeback settlement convergence. Local runtime/database/mobile acceptance remains owner-deferred.


## Section F — P393 implementation update — 2026-12-04
- Added fresh carrier location ingestion and traffic-aware Google Routes re-evaluation. Each refresh updates remaining per-store ETAs and final ETA, records traffic versus static duration, and appends an immutable revision.
- Customer mobile shows the traffic-aware ETA comparison. GAP-185 is RESOLVED at source level; provider credentials and local runtime acceptance remain deferred.


## Section F — P394 implementation update — 2026-12-04
- Lost marketplace disputes now trigger idempotent seller transfer reversal attempts against the original Razorpay transfer. Provider transfer identity, amount, recipient and cumulative reversal totals are verified.
- Ambiguous provider outcomes remain reserved as `outcome_unknown` for same-key reconciliation. Unrecoverable balances become explicit seller-receivable shortfalls with append-only evidence.
- GAP-182 remains PARTIAL for platform reserve/future-payout netting, finance monitoring UI and provider sandbox acceptance. Local migration/RLS/build/provider acceptance remains owner-deferred.


## Section F — P395 implementation update — 2026-12-04
- Future Razorpay seller payouts now reserve existing seller-receivable shortfalls from the same store before transfer instructions are generated. Commission remains separate; the seller transfer amount is reduced by the recovery offset.
- Reservation is recorded in the payment allocation snapshot and recovery event log. It is finalized only after payment capture and transfer reconciliation; ambiguous attempts retain the reservation for safe reconciliation.
- Added `recovery_offset_minor` to transfer ledger rows and rollback migration. GAP-182 remains PARTIAL for platform-wide reserve controls and finance monitoring UI. Local database/provider acceptance remains owner-deferred.


## Section F — P396 implementation update — 2026-12-04
- Added Superadmin marketplace dispute recovery queue, cross-tenant filtering, summary totals, per-recovery event history and MFA-protected retry/reconciliation actions.
- Future-payout reservations are now linked to payment attempts and visible with attempt status. They are finalized only after capture/transfer reconciliation; existing P395 allocation snapshots are backfilled.
- Platform read policies are additive and do not remove user-scoped RLS. GAP-182 remains PARTIAL for expiry-driven reservation release, platform-wide reserve policy and provider/runtime acceptance.


## Section F — P397 implementation update — 2026-12-04
- Added safe reservation release for ambiguous marketplace payment-order creation only after two provider order searches return no exact match, with at least 24 hours between checks and an attempt age of at least 24 hours.
- The release transaction fails the uncreated attempt, releases only still-reserved recovery allocations, decrements seller reserved receivables and appends immutable recovery/parent-order events.
- Known provider orders, captured/payment-identified attempts and other ambiguous outcomes remain held. The Superadmin recovery event history exposes release evidence.
- GAP-182 remains PARTIAL for platform-wide rolling/percentage reserve policy, provider sandbox and owner-deferred runtime acceptance.


## Section F — P398 implementation update — 2026-12-04
- Added an MFA-protected platform-wide INR reserve policy (basis points and hold days) with immutable policy-version events. Changes apply only to new payment attempts.
- Seller net is calculated after commission and existing dispute-receivable offsets; the reserve is then withheld from the seller split. The allocation snapshot and provider transfer notes preserve the calculation. Per-seller reserve entries remain reserved while payment is pending, become held only after verified capture/transfer reconciliation, and retain append-only transition events.
- Superadmin now configures the policy and monitors reserved/held/released balances and per-store reserve entries.
- GAP-182 remains PARTIAL for matured reserve release/approval, provider sandbox, finance sign-off and local runtime acceptance.


## Section F — P399 implementation update — 2026-12-04
- Added matured reserve release requests with reason, MFA and distinct-user maker-checker approval. Release is blocked before hold maturity, before source payment capture or while the store has an outstanding seller-dispute receivable.
- Approval dispatches a stable-idempotency Razorpay Route transfer from the original payment to the seller Linked Account in the immutable payout snapshot.
- Provider transfer identity and amount are verified. Only provider status processed changes the reserve from held to released; pending/unknown/failed outcomes retain the hold and are reconcilable from Superadmin.
- GAP-182 remains PARTIAL for partial release/netting, provider sandbox, finance sign-off and local runtime acceptance.


## Section F — P400 implementation update — 2026-12-04
- Extended the existing marketplace Razorpay reconciliation worker to automatically reconcile approved, dispatching, outcome-unknown and pending seller reserve release transfers.
- Unknown outcomes are first checked against the source payment's transfer list; any resend uses the same provider idempotency key. Reserve release still requires exact transfer identity and provider status processed.
- Added a dedicated platform service identity setting and worker counters. The worker cannot create or approve release requests, preserving maker-checker separation.
- GAP-182 remains PARTIAL for partial release/netting, provider sandbox, finance sign-off and local runtime acceptance.


## Section F — P401 validation ownership update — 2026-12-04
- Reclassified GAP-181/189/190/193/200/229/230 as DEFERRED because source functionality is implemented and the remaining tasks are local native-device, map-provider, dependency-provenance, PostgreSQL/RLS/CI or finance acceptance.
- No local validation was run or represented as passed. Functional gaps remain PARTIAL until source functionality is completed.
- Current register: 0 OPEN, 34 PARTIAL, 14 RESOLVED, 11 DEFERRED (59 total).


## Section F — P402 implementation update — 2026-12-04
- Matured reserve approvals now offset the unreserved portion of seller-dispute receivables before paying residual cash to the seller.
- Allocations are locked/reserved during transfer processing; only provider-confirmed processed transfers apply the debt offset and release the reserve. Full netting completes without a provider transfer. Deterministic transfer failure frees temporary receivable reservations without changing the debt.
- Superadmin displays reserve total, recovery offset and residual transfer amount. GAP-182 remains PARTIAL for partial releases, finance journal mapping, provider sandbox and finance acceptance.


## Section F — P403 implementation update — 2026-12-04
- Added platform-wide marketplace commission accrual entries for every child store after capture and seller-transfer reconciliation match.
- Ledger stores local and settlement currency commission values using the original FX snapshot, alongside gross, recovery offset, reserve and seller transfer values. Duplicate webhooks/reconciliation retries are fingerprint-idempotent.
- Superadmin now exposes consolidated platform commission revenue summaries and per-store ledger detail. GAP-207 moved to RESOLVED in source.


## Section F — P404 implementation update — 2026-12-04
- Weighted-average valuation now refreshes when stock or batch cost layers change and when landed-cost/supplier-invoice variance adjustments change.
- Serialized recomputation preserves per-currency valuation and truthful coverage states without modifying FIFO consumption or posted COGS. GAP-217 remains PARTIAL for historical uncosted movement remediation and legacy opening-stock backfill requiring cost evidence.


## Section F — P405 implementation update — 2026-12-04
- Added a tenant-scoped Finance Control Tower and prioritized next actions for supplier AP/approvals, settlement reconciliation, journals, bank statement matching, finance posting outbox and inventory valuation exceptions.
- The Store Admin Accounting workspace now loads and displays the dashboard alongside trial-balance, financial statement and GST summaries, with detailed workflows remaining available below.
- GAP-202 moved to RESOLVED in source; runtime and browser acceptance remain owner-deferred.


## Section F — P406 implementation update — 2026-12-04
- Corrected reserve-netting recovery state transitions: fully cleared seller-dispute shortfalls now move to resolved, while partially offset shortfalls remain seller_receivable.
- Deterministic transfer rejection still releases only the temporary reserved amount and does not reduce the debt. GAP-182 remains PARTIAL for partial reserve release, finance journal mapping and external acceptance.


## Section F — P407 implementation update — 2026-12-04
- Added marketplace FX settlement reconciliation across each child store and the parent PSP payment. It validates local-to-settlement conversion, parent payment total, commission/recovery/reserve arithmetic and actual seller transfer amount/status.
- Reconciliation runs on payment capture, scheduled reconciliation and transfer webhooks; Superadmin exposes FX variance, allocation variance and transfer outcome.
- GAP-184 remains PARTIAL for PSP bank settlement batch matching, provider operational monitoring and finance sign-off.


## Section F — P408 implementation update — 2026-12-04
- Extended opening-stock cost seeding to safely backfill the exact uncosted remainder in partially costed stock and batch positions, preserving existing same-currency layers.
- Mixed-currency, overallocated, currency-mismatched and fully costed positions are blocked for finance review. Existing journal evidence and moving-average refresh remain active.
- GAP-206/GAP-217 remain PARTIAL for historical uncosted movement reconstruction and governed legacy cost evidence.


## Section F — P409 implementation update — 2026-12-04
- Added bulk import of up to 500 full-day delivery holiday/closure dates per store, with strict validation, duplicate rejection and idempotent upsert.
- Store Admin now provides a JSON import workbench; recurring slot generation automatically skips imported closure dates. GAP-197 remains PARTIAL for partial-day/special-hours/recurring exceptions and external holiday feeds.


## Section F — P434 implementation update — 2026-12-04
- Added date-effective FX conversion for PSP settlement statements whose currency differs from tenant functional currency.
- Persisted the selected FX rate identity/source and functional totals; posted the settlement journal in functional currency with explicit realized FX gain/loss balancing.
- GAP-184 remains PARTIAL for provider operational monitoring and finance sign-off; automated bank feeds remain outside this phase.
- Local TypeScript, PostgreSQL/RLS, concurrency and accounting acceptance remain owner-deferred.


## Section F — P435 implementation update — 2026-12-04
- Added best-effort marketplace FX quote success/failure telemetry with pair, provider source, latency, quote freshness and bounded failure classification.
- Added append-only observation storage, platform permission-gated bounded health API and Superadmin FX provider health panel.
- GAP-184 remains PARTIAL for finance sign-off and production operational acceptance; P434 FX settlement reconciliation and P435 provider telemetry are source-implemented.
- Local PostgreSQL/RLS, TypeScript/build, API and Superadmin browser acceptance remain owner-deferred.


## Section F — P436 implementation update — 2026-12-04
- Added encrypted foreign supplier TIN identity capture, supplier-portal submission and tenant procurement review/list APIs.
- MFA maker-checker review, masked identifiers, country-bound authenticated encryption and append-only event evidence are implemented.
- Treaty claims are not automatically used to reduce withholding. GAP-204 remains PARTIAL for secure document upload/storage, government verification, official eTDS/FVU filing and three-way exception resolution.
- Local migration/RLS, encryption-key, build/typecheck and supplier-portal browser acceptance remain owner-deferred.


## Section F — P437 correction — 2026-12-04
- Repaired the foreign tax profile service export and ensured the P436 supplier portal/procurement imports resolve to actual service implementations.
- Corrected the GAP-204 register description to remove duplicate and contradictory foreign tax identity wording.
- Runtime/typecheck acceptance remains owner-deferred.


## Section F — P438 implementation update — 2026-12-04
- Added secure supplier TDS certificate document upload and storage with raw binary transport, 2 MiB file limit, PDF/PNG/JPEG signature checks, AES-GCM encryption, tenant RLS and immutable content metadata.
- Finance review is MFA maker-checker; certificate verification is blocked until linked evidence is accepted. Supplier portal UI supports upload and displays evidence status.
- GAP-204 remains PARTIAL for government issuer verification, official eTDS/FVU filing and three-way exception resolution. Malware scanning and local acceptance remain deferred.


## Section F — P439 implementation update — 2026-12-04
- Fixed trailing-slash normalization in the supplier-portal encrypted evidence upload client and strengthened the source contract.
- P438 encrypted storage and finance acceptance gate remain unchanged. Local UI/build/API acceptance remains owner-deferred.


## Section F — P440 implementation update — 2026-12-04
- Added PO/GRN supplier invoice match exception creation, historical discrepancy backfill, tenant-scoped exception queue and immutable event history.
- MFA maker-checker finance decisions now gate cost variance application and supplier invoice payment; incomplete three-way matches are blocked from payment.
- GAP-204 remains PARTIAL for government issuer verification, official eTDS/FVU filing and statutory closeout. Local migration/build/API/Store Admin acceptance remains owner-deferred.


## Section F — P441 implementation update — 2026-12-04
- Hardened supplier invoice match exception lifecycle so rejected, disputed and credit-note-required cases can be re-reviewed by a different finance user, with the original opener and prior reviewer barred from the next decision.
- Accepted exceptions remain terminal; all review decisions append immutable event evidence. Store Admin exposes review actions until acceptance.
- Reconciled GAP-204 register text to show delivered P436/P438/P440 capabilities and the remaining government verification and official filing gaps.
\n\n## Section F — P442 implementation update — 2026-12-04\n- Added tenant-scoped retrieval of up to 100 most recent immutable opening/review events per supplier invoice exception, preserving chronological display and event metadata.\n- Store Admin now displays review history, including actor user ID, decision, timestamp and recorded note/backfill evidence.\n- GAP-204 remains PARTIAL for government issuer verification and official eTDS/FVU filing. Local PostgreSQL/RLS, API, TypeScript/build and browser acceptance remain owner-deferred.\n
## Section F — P443 implementation update — 2026-12-04
- Added PAN holder type to the server-authoritative TDS preview and the audited withholding register, with masked PAN retained and no sensitive PAN material exported.
- Added source contract coverage. GAP-204 remains PARTIAL for government issuer verification and official eTDS/FVU filing; local build, PostgreSQL/RLS and browser acceptance remain owner-deferred.

## Section F — P444 implementation update — 2026-12-04
- Added a bounded tenant-scoped TDS filing data-completeness preflight with finance permission and recent MFA, reporting missing TDS section, missing/unaccepted PAN profile, missing PAN holder classification and missing TDS journal evidence. Store Admin displays summary and exception rows without PAN disclosure.
- Explicitly not statutory validation or filing. GAP-204 remains PARTIAL for government issuer verification and official eTDS/FVU submission. Local API/build/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P445 implementation update — 2026-12-04
- Added tenant-scoped date-bounded outward GST rate summary for posted POS and completed paid/refunded ecommerce lines, grouped by source and CGST/SGST/IGST/cess basis-point components. Store Admin exposes the report.
- GAP-203 remains PARTIAL for HSN/SAC classification, full statutory return adjustments/reconciliation and official filing. The report is not a statutory return. Local build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P446 implementation update — 2026-12-04
- Added a bounded tenant/date-scoped supplier invoice tax-component discrepancy report and Store Admin review action for tax amounts that do not equal CGST/SGST/IGST/cess components.
- GAP-203 remains PARTIAL; HSN/SAC classification, statutory ITC eligibility/adjustments, reverse charge and official filing remain outstanding. This source reconciliation report does not make statutory eligibility decisions. Local acceptance remains owner-deferred.

## Section F — P447 implementation update — 2026-12-04
- Added validated product HSN/SAC classification, audited MFA maintenance, POS/ecommerce transaction snapshots and GST export/rate-wise summary propagation. Existing historical lines remain nullable pending governed backfill.
- GAP-203 remains PARTIAL for historical classification coverage, statutory HSN summary rules, return adjustments, reverse charge and official filing. Migration/build/POS/ecommerce/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P448 implementation update — 2026-12-04
- Added tenant/date/store-scoped HSN/SAC transaction snapshot coverage reporting for POS and ecommerce, including classified/unclassified counts, coverage percentage and unclassified taxable value; surfaced in Store Admin.
- GAP-203 remains PARTIAL for historical classification, statutory code validation/HSN summary requirements, return adjustments, reverse charge and official filing. Local build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P449 implementation update — 2026-12-04
- Added HSN/SAC source provenance and a bounded historical candidate preview. Finance maker-checker approval applies current catalogue codes only after explicit historical-applicability confirmation, requester/reviewer separation and stale-source revalidation; RLS and append-only evidence are included.
- GAP-203 remains PARTIAL. This is governed data backfill, not statutory code validation or filing. Migration/rollback, PostgreSQL/RLS/concurrency, build/API/browser acceptance remains owner-deferred.

## Section F — P450 implementation update — 2026-12-04
- Extended the HSN/SAC outward GST summary with quantities and catalogue unit codes, grouped separately by HSN/SAC, unit, source and tax-rate components.
- GAP-203 remains PARTIAL; certified statutory UQC mapping/format, code verification, return adjustments, reverse charge and official filing remain outstanding. Local build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P451 implementation update — 2026-12-04
- Added optional HSN/SAC capture on supplier invoice lines, purchase register export and date-bounded supplier input HSN/SAC tax summary in Store Admin.
- GAP-203 remains PARTIAL; supplier-provided codes require verification, historical invoices remain unclassified, and ITC eligibility/statutory adjustments/reverse charge/official filing remain outstanding. Local migration/build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P452 implementation update — 2026-12-04
- Added supplier invoice line reverse-charge classification, Store Admin entry, GST purchase register export and separate grouping in supplier input HSN summary.
- GAP-203 remains PARTIAL; actual RCM liability/journals, ITC eligibility, statutory return preparation and official filing remain outstanding. Local migration/build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P453 implementation update — 2026-12-04
- Added independent finance review for supplier invoice lines marked reverse charge, with note, recent MFA, invoice-creator separation, duplicate prevention and tenant-isolated append-only evidence; Store Admin exposes the queue.
- This records applicability only, not tax calculation or journal posting. GAP-203 remains PARTIAL for statutory RCM calculation/accounting, ITC, payment, return disclosure and filing. Local migration/build/PostgreSQL/RLS/API/browser acceptance remains owner-deferred.

## Section F — P454 implementation update — 2026-12-04
- Added RCM assessment evidence capture after P453 independent applicability review, with exact taxable-base match, component-sum validation, ITC treatment/reference/note, maker separation, RLS and append-only evidence; Store Admin exposes capture.
- No tax journal or statutory return is posted. GAP-203 remains PARTIAL for verified rates, liability/ITC accounting, payment/settlement, return disclosure and official filing. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P455 implementation update — 2026-12-04
- Added transactional, idempotent RCM accrual journal posting after independent applicability review and tax assessment; configured component liability/offset account types are validated and invoice FX snapshot is applied. Posting evidence is tenant-scoped and append-only; Store Admin exposes the action.
- GAP-203 remains PARTIAL. This does not verify statutory rates, remit GST, determine legal ITC eligibility or file returns. Local migration/build/PostgreSQL/RLS/concurrency/FX/accounting/API/browser acceptance remains owner-deferred.

## Section F — P456 implementation update — 2026-12-04
- Added maker-checker RCM payment requests with challan/payment references, liability allocations, bank account validation, outstanding balance revalidation and transactional liability-clearing/bank-credit journal posting; Store Admin exposes the workflow.
- Records an external payment already made and does not initiate a bank transfer or verify GSTN challans. GAP-203 remains PARTIAL for government verification, statutory return disclosure/filing and tax-owner acceptance. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P457 implementation update — 2026-12-04
- Extended automatic and manual bank statement reconciliation to approved RCM payment requests, validating account, amount, date, approval and posted journal; challan reference supports external-reference matching.
- GAP-203 remains PARTIAL. Bank statement matching is not government challan/CIN verification or statutory filing. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P458 implementation update — 2026-12-04
- Added a bounded GST return preparation JSON pack with outward/inward HSN/SAC summaries, input tax exceptions, classification coverage and RCM evidence; export SHA-256 and immutable audit metadata are recorded. Store Admin exposes recent-MFA download.
- The pack is not a statutory return, GSTN-validated or submitted. GAP-203 remains PARTIAL for statutory formats, adjustments/reconciliation, provider validation/submission and tax-owner acceptance. Local migration/build/PostgreSQL/RLS/API/browser acceptance remains owner-deferred.

## Section F — P459 implementation update — 2026-12-04
- Added a date-bounded GST component reconciliation across outward tax, supplier input tax, HSN/SAC coverage, input-tax exceptions and RCM assessments/payments; Store Admin exposes preliminary differences and control indicators.
- The result is not final tax payable or a statutory return. GAP-203 remains PARTIAL for legal ITC/set-off, return adjustments, full RCM treatment, GSTN validation/submission and tax-owner acceptance. Local build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P460 implementation update — 2026-12-04
- Added outstanding supplier TDS liability reporting and challan-referenced payment requests with account allocations, independent recent-MFA maker-checker approval and transactional balanced liability-clearing journal posting; Store Admin exposes the workflow.
- Records external payment only; no bank transfer initiation, Income Tax Department challan verification or Form 26Q/24Q filing. GAP-204 remains PARTIAL. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P461 implementation update — 2026-12-04
- Extended bank statement automatic/manual matching to approved supplier TDS payment requests, checking bank account, amount, date, challan reference, approved status and posted journal.
- GAP-204 remains PARTIAL; bank matching is not Income Tax Department challan/CIN verification or eTDS/FVU filing. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P462 implementation update — 2026-12-04
- Added a date-bounded supplier TDS compliance JSON pack containing audited withholding register, masked PAN/foreign TIN profiles, rules, certificates/document review status and challan payment requests; pack and embedded register digests are recorded in immutable tenant audit. Store Admin exposes recent-MFA download.
- Pack is not Form 24Q/26Q or official eTDS/FVU. GAP-204 remains PARTIAL for government issuer/challan verification, filing and statutory acceptance. Local migration/build/PostgreSQL/RLS/API/browser acceptance remains owner-deferred.

## Section F — P463 implementation update — 2026-12-04
- Strengthened TDS readiness checks for liability accounts, effective-dated rules, certificate validity and remittance state; added outstanding liability and approved-but-unmatched challan reporting to Store Admin.
- Internal readiness only, not government issuer/challan verification or statutory eTDS/FVU filing. GAP-204 remains PARTIAL. Local build/API/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## Section F — P464 implementation update — 2026-12-04
- Added supplier invoice ITC review with evidence, note, invoice-creator separation and immutable tenant audit. Reverse-charge lines require eligible RCM assessment before ITC can be marked eligible; GST purchase summaries and preparation pack include ITC treatment.
- GAP-203 remains PARTIAL; this is an internal finance decision, not legal ITC certification or GSTN filing. Statutory blocked-credit rules, reversals/adjustments and external acceptance remain. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P465 implementation update — 2026-12-04
- Added component-level ITC reversal requests with evidence, reason, per-component cap, reserved pending/approved balance and independent approval. GST purchase summary and preparation pack include reversal totals and net eligible ITC.
- Approval does not yet post a journal or statutory return adjustment; P466 continues accounting. GAP-203 remains PARTIAL. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## Section F — P466 implementation update — 2026-12-04
- Added balanced, atomic journal posting for approved supplier invoice ITC reversal requests. Requires approved supplier invoice, approved reversal request and a distinct poster from requester, reversal reviewer, invoice creator and original ITC/RCM reviewers.
- Uses invoice FX snapshot and the original input-tax source accounts; RCM reversals reuse account mappings from original RCM journal evidence. Finance supplies the offset account. Store Admin exposes posting and journal reference.
- Corrected P465's double-escaped digit regex in reversal request validation. GAP-203 remains PARTIAL; statutory GST blocked-credit rules, return adjustment/filing and external acceptance remain. Local validation owner-deferred.

## Section F — P467 implementation update — 2026-12-04
- Extended GST component reconciliation and GST preparation pack with posted ITC reversal journal totals, journal references, offset-account grouping, and separate approved-but-unposted/pending/rejected counts. Posted reversals use posting date; unposted requests use invoice date.
- Store Admin clarifies that internal reversal journal posting does not establish statutory set-off or final tax payable. GAP-203 remains PARTIAL for statutory set-off, full GST adjustments/amendments, GSTN validation and filing. Local build/API/PostgreSQL/RLS/FX/browser acceptance owner-deferred.

## Section F — P468 implementation update — 2026-12-04
- Added maker-checker GST return adjustment register for customer/supplier credit/debit notes, prior-period corrections, advance adjustments and other supported adjustment categories. Amounts are tenant functional-currency minor units; service derives component tax and binds each record to a return period, source and evidence reference.
- Approved/pending/rejected entries flow into GST reconciliation and preparation pack. GST summary now explicitly labels its output-minus-input value as preliminary before statutory set-off and return adjustments.
- GAP-203 remains PARTIAL; no GSTN filing, statutory tax determination or final set-off is claimed. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.

## Section F — P469 implementation update — 2026-12-04
- Added GSTR-3B ITC utilization preview with opening electronic credit ledger evidence, invoice-FX converted eligible supplier credits, approved reversal deductions and input/output adjustment classification. Both permitted cross-utilization directions have separately configurable CGST/SGST sequence; CGST and SGST cannot offset each other; cess remains same-head.
- RCM tax liability is cash-only and RCM ITC is reported separately but excluded pending verified payment evidence. Preview reports cash requirement before cash-ledger balance and does not file a return.
- GAP-203 remains PARTIAL for complete statutory adjustments, RCM ITC/payment verification, GSTN validation/authentication/filing. Local validation owner-deferred.

## Section F — P470 implementation update — 2026-12-04
- RCM payment allocations can now reference a tenant-owned RCM assessment and its original journal component liability account. The service validates RCM applicability, account mapping, FX-converted component cap and cumulative pending/approved allocations; aggregate liability totals remain capped.
- Payment request list exposes bank statement match state and linked assessment IDs. Store Admin instructs finance to provide assessment linkage for invoice-specific RCM ITC evidence. Aggregate legacy allocations remain valid but are not invoice-specific ITC evidence.
- Corrected RCM payment digit-only amount validation. GAP-203 remains PARTIAL for independent government challan/GSTN verification and statutory filing. Local migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.

## Section F — P471 implementation update — 2026-12-04
- GSTR-3B ITC preview now includes RCM credit only to the extent of approved, journal-posted, assessment-linked component allocations that are bank-statement matched. It reuses the original RCM journal liability-account mapping; partial payments contribute only their paid component amount. Unlinked aggregate payments remain excluded.
- RCM cash-only liability is reduced by bank-matched payments; unpaid eligible RCM amounts remain excluded from ITC. Reconciliation and GST preparation pack expose payment/bank-match/linkage counts.
- GAP-203 remains PARTIAL because government challan/GSTN verification and filing are not implemented. Local build, PostgreSQL/RLS, concurrency, FX, bank, API and browser acceptance owner-deferred.

## Section F — P472 implementation update — 2026-12-04
- Fixed the GST preparation pack's missing RCM payment service import and bounded payment evidence to the requested return period.
- Added GSTR-1 and GSTR-3B source-readiness matrices, including blocker codes for missing outward HSN/SAC, pending adjustments, unresolved ITC reviews/reversals, input-tax component exceptions and incomplete RCM assessment/journal evidence. RCM bank-match and aggregate-only payment warnings are included.
- Electronic submission remains NOT CONFIGURED; no GSTN validation, filing or statutory acceptance is claimed. GAP-203 remains PARTIAL; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.

## Section F — P473 implementation update — 2026-12-04
- Added tenant-scoped encrypted GST GSP connector configuration, independent MFA approval/rejection and disable lifecycle.
- Added readiness-gated GSTR-1/GSTR-3B snapshot preparation, payload digest, idempotent submission records and independent review in Store Admin. Approval remains `approved_waiting_transport`; no outbound GSTN/GSP request is made.
- GAP-203 remains PARTIAL for provider-specific protocol, GSTN validation/acknowledgement and actual statutory filing. Runtime/build/database/RLS/browser/GSP sandbox acceptance remains owner-deferred.

## Section F — P474 implementation update — 2026-12-04
- Added idempotent, tenant-scoped capture of provider-reported response status, acknowledgement metadata, response digest and evidence reference for approved-waiting-transport GST submissions.
- Independent MFA review records `recorded_unverified`; raw response is not stored and no GSTN/provider status is treated as authoritative. GAP-203 remains PARTIAL for real provider transport, signature verification, authoritative acknowledgement and statutory filing.
- Contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser/provider sandbox acceptance remains owner-deferred.

## Section F — P475 implementation update — 2026-12-04
- Added effective-dated tenant HSN/SAC/UQC reference catalogue with source provenance, independent MFA approval and non-overlapping approved periods.
- Added POS/ecommerce sales snapshot validation for missing/unmapped code and UQC mismatches. The master is tenant-maintained and not official CBIC/GSTN certification. GAP-203 remains PARTIAL; runtime and source-data acceptance owner-deferred.

## Section F — P476 implementation update — 2026-12-04
- GST preparation pack now includes date-bounded P475 HSN/SAC/UQC catalogue validation. GSTR-1 readiness blocks unmapped codes, missing UQC mappings and UQC mismatches.
- Pack digest covers the validation results and explicitly labels tenant-curated catalogue matches as non-official. GAP-203 remains PARTIAL; build/PostgreSQL/RLS/API/browser/tax acceptance owner-deferred.

## Section F — P477 implementation update — 2026-12-04
- Added optional UQC capture on supplier invoice lines and purchase summary grouping by UQC.
- Added purchase HSN/SAC/UQC catalogue matching and integrated results as source-review warnings in the audited GST pack. Supplier-entered values remain unverified; GAP-203 remains PARTIAL. Runtime and data acceptance owner-deferred.

## Section F — P478 implementation update — 2026-12-04
- Added tenant-scoped immutable GST ITC utilization preview snapshots, SHA-256, idempotency and independent MFA review. Approved previews are included in the audited GST preparation pack.
- This remains a preliminary internal calculation, not statutory set-off or GSTN filing. GAP-203 remains PARTIAL; runtime/build/database/API/browser/tax acceptance owner-deferred.

## Section F — P479 implementation update — 2026-12-04
- Added period-scoped opening electronic cash ledger and tax liability evidence with functional-currency validation, idempotency and independent MFA review.
- Approved evidence is included in the GST preparation pack; missing evidence warnings are emitted. Values are manually transcribed and not portal-verified. GAP-203 remains PARTIAL; runtime/build/database/API/browser acceptance owner-deferred.

## Section F — P480 implementation update — 2026-12-04
- Audited GST preparation pack now compares component-level preliminary cash requirement against approved opening cash ledger evidence and includes opening tax-liability evidence references.
- Missing evidence and cash shortfall are warnings only; no GST Portal verification, statutory cash payable determination or filing is claimed. GAP-203 remains PARTIAL; runtime/build/database/API/browser/tax acceptance owner-deferred.

## Section F — P481 implementation update — 2026-12-04
- Enforced customer/supplier credit/debit direction semantics and strictly earlier original return periods for prior-period corrections at service and database layers.
- GST pack summarizes adjustment sides/directions/amounts and adds return-specific blockers for invalid prior-period references. GAP-203 remains PARTIAL; runtime/build/database/API/browser/tax acceptance owner-deferred.

## Section F — P482 implementation update — 2026-12-04
- Added GSTR-1/GSTR-3B period readiness sign-off with blocker gating, exact warning acknowledgements, source-pack SHA-256, idempotency and independent MFA review.
- Approval rechecks source digest; GST submission preparation now requires the exact approved period review and stores its ID. Transport remains disabled. GAP-203 remains PARTIAL; runtime/build/database/API/browser/tax acceptance owner-deferred.

## Section F — P483 implementation update — 2026-12-04
- Added partial marketplace seller reserve release accounting with cumulative released/pending amounts, idempotent requests, one unresolved request at a time, portion-level transfer/netting finalization, rejection and failure rollback.
- GAP-182 remains PARTIAL for accounting journal mapping, provider sandbox acceptance, finance sign-off and runtime validation. Contract authored, not executed; migration/rollback, PostgreSQL/concurrency, build and browser acceptance owner-deferred.

## Section F — P485 implementation update — 2026-12-04
- Bound Superadmin reserve hold/release journal references and accounting exception joins to the reserve tenant. Added a bounded latest-100 exception detail list to the authorized platform response.
- Preserved P484's dedicated marketplace seller cash-clearing account. GAP-182 remains PARTIAL for finance sign-off, provider sandbox and runtime accounting acceptance; local PostgreSQL/RLS/build/query-performance/Superadmin acceptance remains owner-deferred.

## Section F — P486 implementation update — 2026-12-04
- Added safe historical seller-reserve release cash-clearing reclassification: confirmed legacy 1010 credits are offset by a new balanced journal to dedicated 1020 marketplace seller clearing, tenant-correlated and idempotent. Original posted journal lines are never mutated.
- Ambiguous historical clearing amounts are preserved as explicit finance exceptions. GAP-182 remains PARTIAL. Contract authored, not executed; migration/PostgreSQL/RLS/concurrency/build/provider/finance acceptance remains owner-deferred.
- Next: P487 — reserve journal integrity reconciliation and controlled exception disposition.

## Section F — P487 implementation update — 2026-12-04
- Added a bounded, permission-gated read-only seller-reserve journal integrity API and Superadmin panel. It flags missing/unbalanced hold, confirmed release and required historical clearing reclassification journals using tenant-correlated joins.
- No accounting mutation is performed. GAP-182 remains PARTIAL; contract authored, not executed. API/PostgreSQL/RLS/query-performance/build/browser/finance acceptance remains owner-deferred.
- Next: P488 — governed exception disposition and evidence-backed closure.


## P488 implementation update — 2026-12-04
- Added evidence-backed reserve exception proposals and independent approval/rejection workflow. The original exception row is never changed; each request and decision is immutable.
- Corrected disposition requires the exact same-release P486 reclassification journal to be balanced and tenant-matched. GAP-182 remains PARTIAL; no global gap count or status promotion is claimed.


## P489 implementation update — 2026-12-04
- Hardened exception proposal lifecycle against concurrent submissions and idempotency-key reuse with changed payloads. Pending/approved dispositions block duplicate proposals; rejected requests can be resubmitted.
- GAP-182 remains PARTIAL; no gap-count or status promotion is claimed.


## P490 implementation update — 2026-12-04
- Added a tenant-filterable exception disposition summary derived from immutable proposal and reviewer evidence, with Superadmin counts alongside the queue.
- Monitoring does not alter exceptions or journals and does not treat escalation/accepted rationale as proof of accounting correction. GAP-182 remains PARTIAL.


## P491 implementation update — 2026-12-04
- Added account-level journal integrity diagnostics for reserve hold, release and legacy cash-clearing reclassification, validating expected account mapping and amounts rather than balance alone.
- Read-only only; no journal repair/posting. GAP-182 remains PARTIAL.


## P492 implementation update — 2026-12-04
- Added read-only checks that compare stored confirmed-transfer ID, processed status, source payment, seller recipient, amount and INR currency against the reserve release request. Netted-only releases must not carry a provider transfer ID.
- Superadmin labels this as stored-evidence verification, not a live provider call. GAP-182 remains PARTIAL.


## P493 implementation update — 2026-12-04
- Independent approval now revalidates corrected journal evidence at decision time under a request row lock, preventing approval against missing, unbalanced or cross-release/cross-tenant evidence.
- GAP-182 remains PARTIAL.


## P494 implementation update — 2026-12-04
- Corrected reserve exception approval now requires the source release to remain confirmed and the reclassification journal to debit legacy 1010 and credit dedicated 1020 for the exact release amount, with no unexpected account balances.
- GAP-182 remains PARTIAL.


## P495 implementation update — 2026-12-04
- Chargeback ledger posting outbox now schedules bounded exponential retries, dead-letters after ten failed attempts and supports MFA/finance-permission manual retry. Superadmin dispute workspace displays queue health and retry controls.
- GAP-139 remains PARTIAL for provider chargeback automation, provider sandbox and runtime acceptance.


## P496 implementation update — 2026-12-04
- Added an operator batch action to reconcile aged provider evidence submissions for the selected dispute. Only records older than five minutes, in ambiguous/in-progress states and with a provider submission ID are eligible; up to 25 may be processed, with independent per-record results.
- Recent MFA and existing reconciliation permission are required. No automatic resend or financial mutation. GAP-102 remains PARTIAL.


## P497 implementation update — 2026-12-04
- Superadmin chargeback posting queue now exposes a due-posting execution control (up to 100) backed by the existing finance journal-management + recent-MFA endpoint, with examined/posted/blocked/failed totals and queue refresh.
- GAP-139 remains PARTIAL because external provider chargeback automation and runtime/provider acceptance are not supplied by internal ledger posting.


## P498 implementation update — 2026-12-04
- Extended aged evidence submission reconciliation to a tenant-wide queue with provider/dispute identity, preview and bounded batch processing across disputes. Every item uses its own dispute ID and the existing identity-checked provider lookup; per-item failures remain isolated.
- Recent MFA and existing reconciliation permission remain required. GAP-102 remains PARTIAL.


## P499 implementation update — 2026-12-04
- Provider-rejected evidence submissions now observe capped exponential retry scheduling and dead-letter after ten attempts. Pre-dispatch failures are immediately retryable; outcome_unknown/provider_processing remain reconciliation-only. The UI displays the next retry time.
- GAP-102 remains PARTIAL. No blind resend for ambiguous outcomes.


## P500 implementation update — 2026-12-04
- Corrected P499 artifact payload integrity: restored complete source text for the evidence retry migration/rollback, submission service, RefundDisputes UI and regression contract. P499 retry logic is now present as source rather than SHA text. Runtime acceptance remains unverified.


## P501 implementation update — 2026-12-04
- Corrected the P499/P500 source payload issue by restoring the exact original source blobs into the Git tree for migration, rollback, service, UI and regression contract. Verified the original migration blob contains SQL source text rather than a SHA string.
- GAP-102 remains PARTIAL; runtime acceptance remains deferred.


## P502 implementation update — 2026-12-04
- Added a read-only tenant-scoped chargeback ledger integrity check for outbox/ledger/journal correlation, posted status, source identity, expected debit/credit accounts and exact amounts, and journal balance. Superadmin displays flagged records.
- GAP-139 remains PARTIAL; this is not external PSP chargeback automation or finance certification.


## P503 implementation update — 2026-12-04
- Added the Superadmin control to load P502's bounded chargeback ledger integrity audit and display issue count plus flagged outbox IDs/codes. No automatic repair/posting. GAP-139 remains PARTIAL.


## P504 implementation update — 2026-12-04
- Restored full P503 Superadmin chargeback integrity UI and contract payloads from verified original blobs, correcting the P503 tree entries that had stored SHA text. Backend diagnostic endpoint/service remain unchanged.


## P505 implementation update — 2026-12-04
- Added row-level retry for failed provider evidence submissions, bound to the exact stored submission ID and current evidence fingerprint. UI enables retry only after next_attempt_at and below the ten-attempt limit; API still enforces the due-time guard.
- Ambiguous/in-progress states remain provider-reconciliation-only. GAP-102 remains PARTIAL.


## P506 implementation update — 2026-12-04
- Exchange receipt settlement state now reflects the complete replacement/refund lifecycle: even exchanges require a posted replacement bill; customer-due exchanges require one or more confirmed tenders; confirmed customer refunds require the replacement bill to be posted or are flagged for reconciliation.
- GAP-211 remains PARTIAL for remaining COGS/disposal/price-difference and end-to-end return convergence.


## P507 implementation update — 2026-12-04
- Confirmed ecommerce refunds now reclassify cost for disposed returns into inventory shrinkage 5400 while restocked returns debit inventory 1200; both credit original COGS 5000 using original weighted issue cost. Disposal does not add saleable stock.
- GAP-211 remains PARTIAL for exchange replacement/price-difference settlement and full return/POD lifecycle convergence.


## P508 implementation update — 2026-12-04
- Restored the full P507 finance service and disposal-loss regression contract source payloads from verified original blobs. The earlier P507 tree entries contained SHA strings rather than source text; this phase corrects the actual tree entries.


## P509 implementation update — 2026-12-04
- Return COGS/disposal cost allocation now blocks later return posting while an earlier processed return on the same order/variant remains unconfirmed, and counts earlier confirmed quantities regardless of whether rounding required a journal. Prior cost includes both inventory-restock and disposal-loss journals.
- GAP-211 remains PARTIAL for exchange price-difference and complete lifecycle convergence.


## P510 implementation update — 2026-12-04
- Exchange receipt settlement recovery now reports expected due/refund, confirmed and pending tender/refund totals, and remaining variance. Exact confirmed amount is required for settled status; underpayment/partial refund remains pending and overpayment/over-refund requires reconciliation.
- GAP-211 remains PARTIAL.


## P511 implementation update — 2026-12-04
- Exchange receipt now reports journal debit/credit totals, line count and balanced flag, and flags missing posted journals expected for the return, posted replacement bill and confirmed refund sources. Read-only; no finance repair. GAP-211 remains PARTIAL.


## P512 implementation update — 2026-12-04
- Paid return approvals now reserve the approved refund amount without dispatching it. Store completion requires all recorded return lines to be restocked or disposed, captures an immutable attestation and only then creates/dispatches the refund. Superadmin exposes the completion action.
- The note is an operator attestation for all goods in the return scope; exact line-level approved quantity/value and full POD coupling remain open. GAP-211 remains PARTIAL.


## P513 implementation update — 2026-12-04
- Return requests persist exact requested order-line quantities. The existing storefront defaults to full-order returns; supported clients may submit partial lines. Store inspection is limited to approved line scope and cannot exceed quantity. Completion requires exact quantity for every requested line.
- Requested scope is immutable and tenant-RLS protected. GAP-211 remains PARTIAL.


## P514 implementation update — 2026-12-04
- Authenticated storefront customers can now choose partial return lines/quantities using an order-line selector. The API returns remaining quantities and rejects requests beyond active return reservations. Legacy P512 returns are backfilled into immutable scope; guest storefront retains full-order default.
- GAP-211 remains PARTIAL for line-value refund calculation and complete POD linkage.


## P515 implementation update — 2026-12-04
- Paid return approval now derives its default refund from the original line total and approved return quantity. Cumulative rounding preserves exact total across separate partial returns; concurrent open requests on a line are rejected. Supervisor override may reduce, not increase, calculated value.
- GAP-211 remains PARTIAL for POD correlation and end-to-end return lifecycle.


## P516 implementation update — 2026-12-04
- Delivery returns require OTP-verified POD before request creation. The return request stores an immutable, tenant-isolated link to the exact delivery proof; inspection completion verifies that proof and delivered state still match. Legacy proof-backed returns are backfilled.
- GAP-211 remains PARTIAL for remaining delivery/marketplace and guest lifecycle convergence.


## P517 implementation update — 2026-12-04
- Hardened return POD linkage so a database row cannot cross-link a return request, order, delivery or proof identity; proof driver and timestamp are constrained to the immutable delivery proof. Inspection completion rechecks the exact chain.
- GAP-211 remains PARTIAL.


## P518 implementation update — 2026-12-04
- Guest checkout users can now view returnable lines scoped to their guest session/store and select specific quantities through the storefront. Older guest payloads remain full-order default.
- GAP-211 remains PARTIAL for remaining return lifecycle convergence.


## P519 implementation update — 2026-12-04
- Commerce chargeback evidence submission now requires a complete reason/fulfilment-specific evidence set and an unexpired provider deadline. Superadmin exposes readiness and missing categories.
- GAP-139 remains PARTIAL; provider submission integration and sandbox acceptance remain open.


## P520 implementation update — 2026-12-04
- Commerce chargeback evidence can be submitted through the configured provider adapter under P212 governance after completeness/deadline checks. Outcomes are durable and ambiguous submissions are not blindly replayed.
- GAP-139 remains PARTIAL; provider sandbox acceptance remains open.


## P521 implementation update — 2026-12-04
- Pending/unknown commerce chargeback evidence submissions with provider references can now be reconciled through P212-governed provider reads. Accepted/rejected/pending/unknown results are persisted; no-reference records remain manual review.
- GAP-139 remains PARTIAL; provider sandbox acceptance remains open.


## P522 implementation update — 2026-12-04
- Added exchange quotes for return-line quantities against replacement variants. Quote engine snapshots original return value, replacement ecommerce price/tax, GST jurisdiction and customer due/refund difference. Quotes expire after 15 minutes and reserve return lines against concurrent return/exchange requests.
- GAP-211 remains PARTIAL; payment settlement, replacement inventory and fulfilment remain open.


## P523 implementation update — 2026-12-04
- Customers and guest sessions can list, accept and cancel exchange quotes; storefront now selects return/replacement lines and reviews the price difference. Acceptance checks paid/completed order and quote expiry.
- GAP-211 remains PARTIAL; payment/refund collection, inspection and replacement fulfilment remain open.


## P524 implementation update — 2026-12-04
- Store staff can inspect accepted exchange return lines with restock/dispose intent and complete only when every requested quantity is accounted for. Superadmin exposes the queue and MFA-protected inspection controls.
- GAP-211 remains PARTIAL; inventory posting, price-difference collection/refund and replacement fulfilment remain open.


## P525 implementation update — 2026-12-04
- Customer acceptance locks and validates the quote/order, expires stale quotes, and creates one immutable settlement intent for even exchange, customer payment due or customer refund due. Legacy accepted quotes are backfilled; storefront displays settlement state and cancellation is blocked once settlement starts.
- Provider settlement, replacement inventory and fulfilment remain open. GAP-211 remains PARTIAL.


## P526 implementation update — 2026-12-04
- Store staff can reserve every replacement quote line against explicitly selected warehouse/location only after inspection completion and price-difference settlement. Reservations are idempotently linked to the exchange; partial failures compensate earlier reservations and expose compensation-required state.
- GAP-211 remains PARTIAL; payment/refund provider processing and replacement fulfilment remain open.


## P527 implementation update — 2026-12-04
- Store staff can recover exchange replacement reservation batches left processing for at least five minutes. The workflow rechecks settled/inspected state, reconnects already-created inventory reservations and compensates partial holds if the batch cannot complete.
- Compensation failures are surfaced as `compensation_required`. GAP-211 remains PARTIAL.


## P528 implementation update — 2026-12-04
- Store operators can retry compensation for exchange replacement reservation batches marked `compensation_required`. The service discovers all quote-linked active holds, retries idempotent release and retains the exception until none remain.
- GAP-211 remains PARTIAL.


## P529 implementation update — 2026-12-04
- Store inspection captures warehouse/location/batch for restock disposition; destination is required for new restock writes and forbidden for disposal. Destination identity is part of idempotency and database tenant constraints.
- Legacy records remain readable. Actual stock movement/COGS accounting remains open; GAP-211 remains PARTIAL.


## P530 implementation update — 2026-12-04
- Corrected malformed literal newline escape sequences in P529 inspection source. No new functional scope; the explicit destination rules remain intact. Build/test validation is deferred.


## P531 implementation update — 2026-12-04
- Completing exchange inspection creates durable restock/disposal effect records. Store staff can process restock receipts through inventory with exact destination/batch and idempotent line identity; legacy missing destinations are flagged for manual review.
- Disposal is not treated as saleable stock and remains pending finance accounting. GAP-211 remains PARTIAL.


## P532 implementation update — 2026-12-04
- Finance can post completed exchange inspection accounting after the exchange difference is settled. Restocked units debit inventory 1200; disposed units debit shrinkage 5400; both reverse original COGS 5000 with cumulative cost allocation and chronology controls.
- GAP-211 remains PARTIAL; provider collection/refund and replacement fulfilment remain open.


## P533 implementation update — 2026-12-04
- Authenticated customers can start Razorpay payment-link collection for positive exchange price differences. Signed return/webhook confirmation validates the exact quote, settlement, payment link, amount and currency; ambiguous provider outcomes are not blindly retried.
- Guest collection, exchange refunds and replacement fulfilment remain open. GAP-211 remains PARTIAL.


## P534 implementation update — 2026-12-04
- Unknown exchange payment-link attempts can now be reconciled against the exact Razorpay reference and tenant/quote identity under P212 governance. Captures settle the exchange, pending links remain available and expired links can be replaced without blind duplicate creation.
- GAP-211 remains PARTIAL.


## P535 implementation update — 2026-12-04
- Store staff can initiate the exchange refund through an MFA-protected flow after inspection and refund-due state. The system validates original payment and cumulative refund ceiling, dispatches under P212 governance and reconciles unknown outcomes. Signed refund callbacks settle or flag manual review.
- GAP-211 remains PARTIAL; replacement fulfilment remains open.


## P536 implementation update — 2026-12-04
- Store staff can create and dispatch replacement fulfilment after exchange settlement and replacement stock reservation. The workflow snapshots delivery address and lines, issues stock idempotently and exposes per-line failures for retry.
- Carrier booking/tracking/POD remain open; GAP-211 remains PARTIAL.


## P537 implementation update — 2026-12-04
- Store staff can assign carrier/tracking details to an inventory-issued exchange replacement. Existing carrier webhooks now update exchange shipment state; a delivered carrier event only sets `awaiting_recipient_proof`.
- Carrier booking and proof-of-delivery remain open. GAP-211 remains PARTIAL.


## P538 implementation update — 2026-12-04
- Customer can request a delivery OTP and confirm exchange replacement delivery with recipient name/signature. OTP is rate-limited, expires after five minutes and is timing-safe verified; successful proof completes the exchange.
- Photo evidence and guest proof remain open. GAP-211 remains PARTIAL.


## P539 implementation update — 2026-12-04
- Exchange recipient proof can include a validated JPEG/PNG photo. Content signature and size are checked; SHA-256 is stored and verified when the customer retrieves the image privately.
- Guest proof remains open. GAP-211 remains PARTIAL.


## P540 implementation update — 2026-12-04
- Finance can post the replacement-sale journal after inspection and settlement. Returned value is applied against exchange credit payable, price difference is posted to clearing, and replacement revenue/GST comes from quote-line tax snapshots.
- Journal posting is idempotent and MFA/finance-permission gated. Automatic orchestration remains open; GAP-211 remains PARTIAL.


## P541 implementation update — 2026-12-04
- Added durable orchestration of exchange return COGS/disposal before replacement-sale finance journal, with resumable checkpoints, bounded processing lease and finance/MFA execution. Delivered exchanges can now complete the return COGS accounting step.
- GAP-211 remains PARTIAL; guest exchange lifecycle and runtime/finance acceptance remain outstanding.


## P542 implementation update — 2026-12-04
- Repaired the finance service source artifact from P541, restored the full module plus exchange accounting orchestrator and added a regression guard against source truncation/blob-reference substitution.
- GAP-211 remains PARTIAL; build and finance acceptance remain owner-deferred.


## P543 implementation update — 2026-12-04
- Added tenant-scoped finance diagnostics for exchange settlement amount/status, confirmed provider payment/refund, COGS effect/journal, replacement-sale journal, POD evidence and orchestration state. Read-only endpoint surfaces issue codes.
- GAP-211 remains PARTIAL.


## P544 implementation update — 2026-12-04
- Added bounded operator-triggered processing for settled exchange accounting backlog, capped at 25 quotes per request and using the recoverable COGS/sale journal orchestrator. Individual failures do not stop the batch.
- GAP-211 remains PARTIAL; scheduled automation and runtime/finance acceptance remain outstanding.


## P545 implementation update — 2026-12-04
- Added a continuously polling exchange accounting worker with tenant membership scoping, bounded batch/poll settings, one-shot execution, graceful shutdown, package command, environment template and runbook.
- GAP-211 remains PARTIAL; worker rollout and runtime/finance acceptance remain outstanding.


## P546 implementation update — 2026-12-04
- Exchange accounting orchestration now uses durable due-time backoff, dead-letters after eight failures and supports audited finance/MFA manual retry. Worker skips not-yet-due and dead-lettered records.
- GAP-211 remains PARTIAL.


## P547 implementation update — 2026-12-04
- Added guest exchange payment session and reconciliation, replacement delivery OTP/signature confirmation and private photo retrieval. Identity is resolved only from the verified guest checkout token.
- GAP-211 remains PARTIAL; guest end-to-end provider/SMS/storage and runtime acceptance remain outstanding.


## P548 implementation update — 2026-12-04
- Added guest exchange settlement status view for payment attempt and refund progress, plus explicit imports for existing quote create/accept/cancel/list routes.
- GAP-211 remains PARTIAL.


## P549 implementation update — 2026-12-04
- Added exchange customer refund reconciliation worker using existing provider-governed refund lookup/dispatch, explicit opt-in, tenant service identity, conservative polling, cooldown and bounded batches.
- GAP-211 remains PARTIAL.


## P550 implementation update — 2026-12-04
- Added worker-driven reconciliation for customer-due exchange payment links through existing exact-reference P212-governed provider reads. Added bounded polling/batch, cooldown, package command and runbook.
- GAP-211 remains PARTIAL.


## P551 implementation update — 2026-12-04
- Added direct carrier booking for exchange replacement fulfilments using existing carrier adapter configuration, idempotency and lookup recovery. Tracking and provider shipment evidence feed the existing carrier webhook and customer proof lifecycle.
- GAP-211 remains PARTIAL.


## P552 implementation update — 2026-12-04
- Added background tracking reconciliation for exchange replacement carrier shipments, with durable next-poll time, bounded polling/batch, five-minute success interval and exponential backoff/disablement after twelve consecutive failures.
- GAP-211 remains PARTIAL.


## P553 implementation update — 2026-12-04
- Added background recovery for ambiguous exchange carrier booking outcomes, using stable provider idempotency and lookup-before-retry. Eight attempts or definitive rejection moves records to manual review.
- GAP-211 remains PARTIAL.


## P554 delivered scope
- Concurrency-safe exchange carrier tracking poll claims using tenant-scoped row locks and SKIP LOCKED.
- Two-minute lease owner/expiry with expired-lease recovery and owner-fenced success/failure updates.
- Poll attempt count increments on claim so process crashes remain visible in attempt history.


## P555 implementation update — 2026-12-04
- Added Store Admin Exchanges tab covering return inspection, restock/dispose, inspection completion, replacement inventory issue, carrier booking and tracking assignment. Added fulfilment tracking metadata and fixed malformed UI state declaration.
- GAP-211 remains PARTIAL.


## P556 delivered scope
- Restored executable source for the leased exchange carrier tracking poller after detecting a hash-only source-file write in P554's commit.
- Added source-integrity assertions to prevent the same corruption from passing the contract unnoticed.


## P557 implementation update — 2026-12-04
- Completed exchange fulfilment detail metadata consumed by Store Admin Exchanges workbench: carrier code, tracking code and dispatch timestamp.
- GAP-211 remains PARTIAL.


## P558 implementation update — 2026-12-04
- Added guest and authenticated customer visibility into exchange replacement fulfilment, carrier tracking, delivery state, replacement issue counts and proof verification summary.
- GAP-211 remains PARTIAL.


## P559 delivered scope
- Store Admin can explicitly reconcile exchange carrier shipments in creating, outcome_unknown or manual_review states.
- The API verifies exact tenant/store/exchange quote linkage and uses existing provider lookup identity checks; it does not blindly create another shipment.


## P560 delivered scope
- Concurrency-safe exchange carrier booking recovery claims using tenant-scoped row locks and SKIP LOCKED.
- Two-minute lease owner/expiry with expired-lease recovery and owner-fenced success/failure updates.
- Existing provider lookup-before-retry, stable idempotency, bounded backoff and manual-review controls are preserved.


## P561 delivered scope
- Store Admin Accounting workspace displays exchange lifecycle reconciliation issue codes and orchestration state.
- Finance users can process a bounded due batch or retry a dead-lettered quote through existing permission/MFA-protected APIs.
- Dead-lettered orchestration is a distinct reconciliation issue, not conflated with ordinary failed attempts.


## P562 delivered scope
- Exchange finance reconciliation now includes operational fulfillment integrity: replacement inventory issue counts, carrier booking/tracking state and verified recipient proof.
- Store Admin displays carrier, tracking, inventory and POD diagnostics. Reconciliation remains read-only; it does not alter fulfilment or accounting state.


## P563 delivered scope
- Customer Mobile exchange status UI for regular orders and marketplace child orders, with replacement fulfilment, carrier/tracking, issued inventory and POD summary.
- Authenticated customer route added; existing guest-token route retained. Service enforces customer/order/quote/tenant identity and does not expose OTP or photo secrets.


## P564 delivered scope
- Customer Mobile exchange status now includes settlement amount/type/status, latest payment attempt and refund confirmation state, alongside carrier/tracking, replacement inventory and POD.
- Authenticated route added; existing guest-token settlement-status route is preserved.


## P565 delivered scope
- Customer Mobile supports paying customer-due exchange differences and reconciling pending/unknown exchange payment outcomes for regular and marketplace child orders.
- Existing provider session and reconciliation APIs are reused; checkout URL is HTTPS validated before launching.


## P566 delivered scope
- Customer Mobile now lets customers accept or decline quoted exchange offers before expiry, then refreshes the exchange state.
- Existing server-side quote validation and reservation/settlement rules remain authoritative; client does not mutate quote state directly.


## P567 delivered scope
- Customer Mobile exchange quote request builder for completed/paid orders: return line and quantity, replacement variant and quantity, reason, idempotent submission.
- Authenticated and guest API paths reuse existing server-side eligibility, line reservation and quote calculation rules.


## P568 delivered scope
- Multi-line exchange request builder with add/remove return lines, add/remove replacement variants and per-line quantity editing.
- Existing server-side line bounds, duplicate checks, reservation locking, price/tax snapshot and idempotency checks remain authoritative.


## P569 delivered scope
- Exchange request return-line selection uses server-computed remaining quantities after previous returns and active exchange reservations.
- Client hides exhausted lines and validates quantities; server-side reservation/eligibility remains authoritative.


## P570 implementation update — 2026-12-04
- Added durable Customer Mobile exchange quote idempotency: request key is persisted before submission, scoped to the entire draft and reused after ambiguous network failures. Key removal occurs only after successful server response. Authenticated and guest flows are both retained.
- GAP-211 remains PARTIAL; local build/device/API acceptance is outstanding.


## P571 implementation update — 2026-12-04
- Extended durable exchange idempotency to persist the complete request draft (return/replacement lines, quantities and reason) and restore it when the matching order is reopened under the same tenant/store/customer mode. Original key remains available for safe retry.
- GAP-211 remains PARTIAL; device/API acceptance remains outstanding.


## P572 implementation update — 2026-12-04
- Added duplicate-aware exchange draft recovery. A server-created quote matching the saved draft reason and complete return/replacement line/quantity sets clears the stale local key and is shown for review instead of restoring a duplicate request.
- GAP-211 remains PARTIAL; device/API acceptance remains outstanding.


## P573 implementation update — 2026-12-04
- Added server-authoritative reconciliation when restoring exchange drafts: exhausted lines are removed, quantities are clamped to latest remaining amounts, and an empty eligible draft is cleared. Failed reads do not erase a saved request.
- GAP-211 remains PARTIAL; device/API acceptance remains outstanding.


## P574 implementation update — 2026-12-04
- Customer exchange cards now expose the full quote breakdown from server snapshot: return and replacement lines, quantities, returned/replacement values, difference and settlement type.
- GAP-211 remains PARTIAL; local device/API acceptance remains outstanding.


## P575 implementation update — 2026-12-04
- Customer exchange quote history now returns tenant-correlated product identity and stable line ordering for returned items. Customer Mobile displays product name/SKU rather than only internal order-line IDs.
- GAP-211 remains PARTIAL; local DB/API/mobile acceptance remains outstanding.


## P576 implementation update — 2026-12-04
- Added per-order, tenant/store and guest/authenticated scoped exchange draft storage, preserving multiple in-progress order drafts. Existing matching legacy draft is migrated with its original idempotency key.
- GAP-211 remains PARTIAL; device/API acceptance remains outstanding.


## P577 implementation update — 2026-12-04
- Completed P576 scoped storage integration in Customer Mobile. Submit, restore and cleanup now share the per-order key; draft content is persisted before network submission, and matching legacy drafts migrate with the original idempotency key.
- GAP-211 remains PARTIAL; Expo/SecureStore/multi-order API acceptance remains outstanding.


## P578 implementation update — 2026-12-04
- Completed paid orders now open a Customer Mobile return workflow. Customers select returnable items and quantities using server-computed remaining values; authenticated and guest submissions include the selected line scope rather than defaulting to all lines.
- GAP-211 remains PARTIAL; local build/API/concurrency acceptance remains outstanding.


## P579 implementation update — 2026-12-04
- Customer Mobile return/cancellation requests now persist a scoped idempotency key and complete request body before network submission. Same draft retries reuse the key; successful submission clears only the scoped request.
- GAP-211 remains PARTIAL; device/API/concurrency acceptance remains outstanding.


## P580 implementation update — 2026-12-04
- Customer Mobile order details now display return/cancellation request progress and linked refund state for guest and authenticated customers. Returned line history carries readable product identity and quantity.
- GAP-211 remains PARTIAL; local DB/API/device acceptance remains outstanding.


## P581 implementation update — 2026-12-04
- Per-order exchange and return request keys are now indexed in SecureStore and cleaned when complete or stale. Logout enumerates and deletes every remaining scoped record to avoid leaving customer request details on shared devices.
- GAP-211 remains PARTIAL; device logout acceptance remains outstanding.


## P582 implementation update — 2026-12-04
- Added immediate post-submit refresh for customer return requests: order list and same order detail are reloaded to show the newly created request, updated remaining quantities and exchange state.
- GAP-211 remains PARTIAL; local build/API/device acceptance remains outstanding.


## P583 implementation update — 2026-12-04
- Corrected return history UX to distinguish no requests from an unavailable history endpoint. The customer sees an empty state only after a successful read and a retry message on read failure.
- GAP-211 remains PARTIAL; local build/API/device acceptance remains outstanding.


## P584 implementation update — 2026-12-04
- Customer return history now exposes provider refund references, confirmation timestamp and refund events; Customer Mobile renders the evidence timeline to distinguish submitted/pending/failed from confirmed refunds.
- GAP-211 remains PARTIAL; local DB/API/provider/device acceptance remains outstanding.


## P585 implementation update — 2026-12-04
- Store Admin Accounting workbench can now reconcile exchange customer payment outcomes and dispatch/reconcile exchange customer refunds through finance/MFA-gated routes, using existing provider audit/identity/amount controls.
- GAP-211 remains PARTIAL; local build, finance and Razorpay sandbox acceptance remains outstanding.


## P586 implementation update — 2026-12-04
- Exchange finance workbench now validates provider refund evidence and exposes status, confirmed amount, provider reference, event integrity, attempt count and last error. Remediation remains an explicit finance/MFA action from P585.
- GAP-211 remains PARTIAL; local DB/API/finance/provider acceptance remains outstanding.


## P587 implementation update — 2026-12-04
- Exchange lifecycle reconciliation now detects incomplete or inconsistent confirmed payment evidence and customer-due amount mismatch. Store Admin displays payment link/reference, confirmed amount/time and evidence issue count.
- Diagnostics are read-only; GAP-211 remains PARTIAL.


## P588 implementation update — 2026-12-04
- Prevented confirmed provider payment reference reuse across exchange attempts and multiple confirmed attempts for one settlement using transaction advisory locking plus database partial unique indexes. Migration halts for manual review if historical duplicates exist.
- GAP-211 remains PARTIAL.


## P589 implementation update — 2026-12-04
- Flags exchange payment attempts stuck requesting/unknown beyond 15 minutes and ready links past expiry. Store Admin shows latest attempt state, expiry, last update and provider error. Diagnostics remain read-only.
- GAP-211 remains PARTIAL.


## P590 implementation update — 2026-12-04
- Added read-only detection for provider payment reference reuse across confirmed attempts and multiple confirmed attempts for one exchange settlement. Store Admin displays both counts to support manual historical-data review.
- GAP-211 remains PARTIAL.


## P591 implementation update — 2026-12-04
- Exchange refund confirmation now serializes provider reference consumption and rejects reuse. Database partial unique index enforces the invariant; migration stops for manual review if historical duplicates exist.
- GAP-211 remains PARTIAL.


## P592 implementation update — 2026-12-04
- Confirmed exchange refund evidence now correlates exact settlement amount and currency with the immutable refund-confirmed event, provider refund reference and payload hash, as well as the original payment reference.
- GAP-211 remains PARTIAL.


## P593 implementation update — 2026-12-04
- Flags pending-dispatch/submitted/outcome-unknown exchange refunds with no update for 15 minutes; Store Admin shows stale count, last update and confirmation time. Read-only; no automatic refund redispatch.
- GAP-211 remains PARTIAL.


## P594 implementation update — 2026-12-04
- Exchange refund dispatch now acquires a two-minute tenant-scoped lease before provider calls, releases its own token in a finally block, and rejects concurrent dispatch. The background worker filters active leases.
- GAP-211 remains PARTIAL.


## P595 implementation update — 2026-12-04
- Exchange refund worker now honors durable next-attempt time; dispatch applies capped exponential backoff and moves ten-attempt failures/definitive rejection to manual review. Store Admin shows next retry and last attempt timestamps.
- GAP-211 remains PARTIAL.


## P596 implementation update — 2026-12-04
- Store Admin now offers a finance-reviewed reopen action for manual-review exchange refunds. It requires a reason, records prior attempts immutably, and reopens to outcome_unknown so provider status is reconciled before another dispatch. API requires finance journal-management permission and recent MFA.
- GAP-211 remains PARTIAL.


## P597 implementation update — 2026-12-04
- Store Admin now displays immutable exchange refund review event count, latest reviewer, timestamp, reason and prior dispatch-attempt count in the lifecycle reconciliation view.
- GAP-211 remains PARTIAL.


## P598 delivered scope
- Tenant-scoped expiring lease for ambiguous refund-dispute evidence reconciliation.
- Row-locked claim prevents concurrent provider status lookups for one submission.
- Lease token required to apply reconciliation result; active lease excludes the submission from stale reconciliation queue.
- Success/provider lookup failure release the lease; two-minute expiry recovers abandoned process claims.
- GAP-102 remains PARTIAL pending provider sandbox and runtime acceptance.


## P599 implementation update — 2026-12-04
- Store Admin now displays the latest ten immutable exchange refund review events with reviewer, timestamp, action, reason and prior dispatch-attempt count.
- GAP-211 remains PARTIAL.


## P600 implementation update — 2026-12-04
- Customer Mobile now displays exchange payment/refund provider references, confirmation timestamps, payment/refund events and refund dispatch diagnostics using the shared authenticated/guest settlement-status API.
- GAP-211 remains PARTIAL.


## P601 delivered scope
- Exchange refund manual-review reopening now uses a maker-checker request/decision lifecycle rather than one-step reopening.
- Immutable tenant-scoped request/decision records with RLS and mutation guards.
- Independent reviewer and recent MFA required; requester self-approval blocked.
- Approval checks refund and settlement remain in manual_review and dispatch-attempt count has not changed.
- Store Admin lists pending requests and exposes approve/reject actions.
- GAP-211 remains PARTIAL pending local and provider acceptance.


## P602 delivered scope
- Bounded latest-ten history API for exchange refund maker-checker requests and decisions.
- Tenant correlation across quote, request and decision records.
- Store Admin history display includes requester, reviewer, decision, request/decision notes, timestamps and prior dispatch-attempt snapshot.
- Pending and rejected requests remain visible; no financial state mutation occurs in this read-only history surface.
- GAP-211 remains PARTIAL pending local and provider acceptance.


## P603 implementation update — 2026-12-04
- Completed the exchange settlement-status projection so authenticated and guest Customer Mobile clients receive provider references, confirmation timestamps, refund diagnostics and immutable payment/refund event timelines.
- GAP-211 remains PARTIAL.


## P604 delivered scope
- Compare incoming provider dispute event time with the current last-applied provider event time.
- Retain stale snapshots as provider events with an explicit ignored note.
- Do not update dispute status, evidence deadline or last-provider-event timestamp for stale events.
- Suppress chargeback journal enqueue, customer notifications, marketplace parent-dispute sync and seller-transfer recovery for stale snapshots.
- GAP-139 remains PARTIAL pending provider integration and runtime acceptance.


## P605 implementation update — 2026-12-04
- Authenticated/guest exchange settlement status now returns the latest 20 payment and refund events plus total counts; Customer Mobile tells customers when history is truncated.
- GAP-211 remains PARTIAL.


## P607 delivered scope
- Allow manual proposal of a missing provider evidence submission ID with HTTPS support/dashboard evidence and a rationale.
- Require independent reviewer approval/rejection with recent MFA; requester self-approval is forbidden.
- Revalidate ambiguous source state, missing reference and inactive reconciliation lease at review time.
- Attach approved reference but retain outcome_unknown until provider lookup confirms the actual status.
- Immutable tenant-scoped request/decision records and Superadmin review controls.
- GAP-102 remains PARTIAL pending provider sandbox and runtime acceptance.


## P608 delivered scope
- Durable processing status, lease token and lease expiry for chargeback posting outbox.
- Atomic due/expired claim with row locking.
- Recheck pending next-attempt time and processing lease expiry before claim.
- Clear lease on success/failure; recover expired processing claims after worker crash.
- Preserve exponential retry schedule and ten-attempt dead-lettering.
- GAP-139 remains PARTIAL pending local runtime and provider acceptance.


## P609 delivered scope
- When a terminal chargeback posting is blocked because its reserve journal is not yet posted, release the lease and defer 30 seconds.
- Reverse the claim-only attempt increment for this dependency-blocked outcome.
- Preserve attempt budget for actual posting failures and abandoned processing claims.
- GAP-139 remains PARTIAL pending local concurrency and finance/provider acceptance.


## P610 delivered scope
- Correlate terminal chargeback postings to the reserve outbox event.
- Detect missing reserve events, terminal posting before reserve completion, reserve/terminal amount or currency mismatch, and contradictory won/lost terminal outcomes.
- Keep the audit read-only; no automatic financial repair or provider status inference.
- GAP-139 remains PARTIAL pending local database, finance and provider acceptance.


## P611 delivered scope
- Audit provider dispute records directly so missing expected terminal postings are discoverable.
- Flag won/lost disputes without the matching posted release/write-off journal.
- Flag terminal outbox entries inconsistent with the current provider dispute outcome.
- Expose findings through the existing tenant-scoped finance integrity endpoint; audit remains read-only.
- GAP-139 remains PARTIAL pending local database, finance and provider acceptance.


## P612 delivered scope
- Render dispute-level chargeback integrity findings using the dispute ID when the outbox ID is absent.
- Label outbox/dispute identifiers and use stable list keys.
- Correct P611 regression contract escaping and assert the existing route/UI integration.
- GAP-139 remains PARTIAL pending local browser/API/database/finance acceptance.


## P613 delivered scope
- Add a continuously polling worker for due commerce chargeback outbox entries across active tenants.
- Delegate to existing row-lock/lease-fenced posting logic; preserve reserve prerequisite, retry budget, capped backoff and dead-letter controls.
- Provide bounded poll/batch configuration, one-shot mode, graceful shutdown and per-tenant failure isolation.
- Provider webhooks remain authoritative for dispute outcomes. GAP-139 remains PARTIAL pending runtime, finance and provider acceptance.


## P614 delivered scope
- Add tenant-scoped two-minute lease fencing to commerce order-dispute evidence status reconciliation.
- Reject concurrent operator/worker provider lookups; only the lease owner may persist a result.
- Persist reconciliation attempt count, last reconciliation time/error and next due time.
- Apply capped retry backoff and stop automatic polling after ten attempts while retaining manual review.
- GAP-139 remains PARTIAL pending PostgreSQL/RLS, multi-worker, provider and finance acceptance.


## P615 delivered scope
- Require an 8–500 character finance review reason for dead-lettered chargeback retry.
- Record actor, prior attempt count, reason and timestamp in an append-only tenant-scoped event in the same transaction as requeue.
- Surface manual retry count and latest review evidence in the Superadmin chargeback queue.
- GAP-139 remains PARTIAL pending local PostgreSQL/RLS, finance, provider and runtime acceptance.


## Section F — P616 delivered scope
- Added tenant-scoped lease-fenced polling for open/evidence-submitted commerce disputes using the configured provider adapter map and existing provider-read governance.
- Provider snapshots reuse the canonical webhook synchronizer; terminal disputes are excluded and failed polls receive capped exponential backoff. Migration, rollback, worker command, runbook and source contract are included.
- This is source delivery, not provider certification. Local migration/RLS/concurrency/build/browser and provider sandbox acceptance remain owner-deferred; global gap counts/statuses are unchanged.


## Section F — P617 delivered scope
- Added operational visibility for P616 provider polling in the store dispute list/detail APIs and Superadmin panel: last/next poll, retry count, lease expiry and last error.
- The UI is read-only and does not bypass the provider webhook/synchronization authority. Local build/API/browser acceptance remains owner-deferred; global gap classifications unchanged.


## Section F — P618 delivered scope
- Hardened P616 provider polling to require HTTPS consistently with the audit-governance storage contract, and corrected the polling diagnostic fallback rendering expressions.
- Strengthened the source contract. No functional GAP is claimed resolved; local typecheck/build, database and provider acceptance remain owner-deferred.


## Section F — P619 delivered scope
- Hardened the provider poller's PostgreSQL claim statement and lease/retry interval expressions to use bounded row-lock syntax and numeric interval arithmetic. Added source-contract assertions.
- Runtime SQL and multi-worker validation remain owner-deferred; no global GAP status is changed.


## Section F — P620 delivered scope
- Provider dispute polling validates optional provider-returned dispute ID, payment reference, amount and currency against stored dispute identity before applying a snapshot. Existing status-only adapter payloads remain supported.
- Provider sandbox/contract compatibility and local validation remain owner-deferred; no global GAP status is changed.


## Section F — P621 delivered scope
- Provider dispute polling now bounds response memory during streaming at 64 KiB, even when Content-Length is missing or inaccurate, and cancels oversized responses before parsing.
- Source-level contract added; local validation/provider sandbox remain owner-deferred and global GAP classifications unchanged.


## Section F — P622 delivered scope
- Provider polling retries now use capped exponential backoff with bounded ±20% jitter to reduce synchronized retry bursts while preserving the six-hour ceiling.
- Source contract updated; runtime/provider acceptance remains owner-deferred and global GAP classifications unchanged.


## Section F — P623 delivered scope
- Commerce dispute polling now rejects unsafe provider adapter URL components and malformed API tokens at startup, in addition to HTTPS-only transport.
- Source contract updated; deployment/provider validation remains owner-deferred and global GAP classifications unchanged.


## Section F — P624 delivered scope
- Aligned provider adapter map-key validation with the provider-operation governance code grammar so unsupported codes fail fast at worker startup.
- Source contract updated; deployment/provider acceptance remains owner-deferred and global GAP classifications unchanged.


## Section F — P625 delivered scope
- Provider polling now rejects snapshots with event timestamps more than five minutes in the future before synchronizing dispute status, protecting stale-event ordering from provider clock skew.
- Source contract updated; provider/runtime acceptance remains owner-deferred and global GAP classifications unchanged.


## Section F — P626 delivered scope
- Applied the documented provider adapter validation guards in the worker itself: governance-compatible provider code, nonblank CR/LF-free API token, HTTPS-only URL and no embedded URL credentials/query/fragment.
- Updated the source contract to assert the actual parser. Deployment and runtime acceptance remain owner-deferred; global GAP classifications unchanged.


## Section F — P627 delivered scope
- Added provider event-ID shape validation before persistence: nonblank and capped at the database's 180-character column size.
- Source contract updated; provider/runtime acceptance remains owner-deferred and global GAP classifications unchanged.


## Section F — P628 delivered scope
- Isolated commerce dispute provider polling at the tenant boundary: failures while claiming or processing one tenant no longer abort the complete polling cycle for other active tenants.
- Tenant-scoped error logging and aggregate failure counting added; dispute-level retry/backoff, lease fencing and event synchronization remain unchanged.
- P628 source contract authored, not executed. Local TypeScript/build, PostgreSQL/RLS, tenant failure-injection and provider sandbox acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P629.


## Section F — P629 delivered scope
- Scheduled dispute evidence reconciliation now isolates candidate-query and batch failures per tenant and proceeds to later active tenants.
- Existing per-submission service reconciliation, accepted/rejected/pending/unknown outcome counters and retry/lease bounds are preserved.
- Source contract authored, not executed. PostgreSQL/RLS, worker concurrency, build/typecheck and provider acceptance remain owner-deferred; no global GAP classifications changed.
- Next phase: P630.


## Section F — P630 delivered scope
- Provider polling summaries now expose tenantErrors independently from per-dispute failed counts; tenant-level failures still contribute to the aggregate failed count.
- Added source contract, not executed. Runtime, PostgreSQL/RLS, build and multi-tenant fault-injection acceptance remain owner-deferred; no global GAP classifications changed.
- Next phase: P631.


## Section F — P631 delivered scope
- Fixed tenant-level dispute evidence reconciliation diagnostics to emit newline-delimited JSON rather than a literal `\\n` suffix.
- Added a focused source contract, not executed. Runtime/build and log-collector acceptance remain owner-deferred; no global GAP classifications changed.
- Next phase: P632.


## Section F — P632 delivered scope
- Provider adapter configuration now validates string types, rejects padded/CRLF bearer tokens and caps token length at 4,096 characters. HTTPS-only URL restrictions remain in force.
- Repaired P628's source contract assertion for the subsequently added tenantErrors summary field. P632 contract authored, not executed; provider acceptance remains owner-deferred. No global GAP classifications changed.
- Next phase: P633.


## Section F — P633 delivered scope
- Enforced JSON media-type validation before bounded provider response parsing. Unexpected HTML/text proxy pages cannot reach dispute event synchronization.
- Source contract authored, not executed; adapter compatibility and provider sandbox acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P634.


## Section F — P634 delivered scope
- Provider dispute timestamps are now length-bounded before parsing; evidenceDueAt must be a string when present and must parse as a valid date. Existing occurredAt clock-skew guard remains.
- Source contract authored, not executed. Provider-specific timestamp compatibility and runtime acceptance remain owner-deferred; no global GAP classifications changed.
- Next phase: P635.


## Section F — P635 delivered scope
- Provider snapshot body reading now rejects malformed or negative Content-Length headers and retains the existing 64 KiB limit for declared and streamed bytes.
- Source contract authored, not executed; provider/runtime acceptance remains owner-deferred. No global GAP classifications changed.
- Next phase: P636.


## Section F — P636 delivered scope
- Tightened provider event ID validation to reject surrounding whitespace and CR/LF while retaining nonblank and 180-character constraints.
- Source contract authored, not executed; provider compatibility and runtime acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P637.


## Section F — P637 delivered scope
- Provider HTTP request timeout is now configurable through COMMERCE_DISPUTE_PROVIDER_REQUEST_TIMEOUT_MS, default 10 seconds and bounded from 1 to 30 seconds.
- Source contract authored, not executed; provider latency and production acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P638.


## Section F — P638 delivered scope
- Provider snapshot response decoding now rejects malformed UTF-8 bytes before JSON parsing.
- Source contract authored, not executed; configured provider encoding compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P639.


## Section F — P639 delivered scope
- Hardened provider snapshot shape validation to reject JSON arrays and primitive payloads before event synchronization.
- Source contract authored, not executed; provider compatibility and runtime acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P640.


## Section F — P640 delivered scope
- Required explicit UTC/numeric timezone offsets on provider dispute timestamps; date parsing no longer accepts ambiguous local-time strings.
- Source contract authored, not executed; validate provider formats in sandbox before production. No global GAP classifications changed.
- Next phase: P641.


## Section F — P641 delivered scope
- Added amount/currency format and identity checks for optional provider snapshot fields before synchronization.
- Source contract authored, not executed; verify provider field formats in sandbox. No global GAP classifications changed.
- Next phase: P642.


## Section F — P643 delivered scope
- Added regression coverage for the P642 provider snapshot regex correction, including positive assertions for the intended source expressions and negative assertions for their over-escaped predecessors.
- Contract authored, not executed; local test/build, PostgreSQL/RLS and provider sandbox acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P644.

## Section F — P644 delivered scope
- Provider snapshot currency values must be canonical uppercase three-letter codes before they can be compared with the stored dispute currency. This avoids silently accepting malformed casing at the provider boundary.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred; no global GAP classifications changed.
- Next phase: P645.


## Section F — P645 delivered scope
- Provider event IDs now reject C0, DEL and C1 control characters in addition to existing whitespace and length guards.
- Source contracts authored, not executed; provider compatibility and local validation remain owner-deferred. No global GAP classifications changed.
- Next phase: P646.

## Section F — P646 delivered scope
- Unsafe JavaScript numeric amountMinor values are rejected before string-based minor-unit format and identity validation.
- Source contract authored, not executed; provider and runtime acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P647.


## Section F — P647 delivered scope
- Cancel provider response streams for malformed/negative Content-Length and declared bodies above the response limit.
- Source contract authored, not executed. Runtime/provider acceptance remains owner-deferred; no global GAP classifications changed.
- Next phase: P648.

## Section F — P648 delivered scope
- Cancel non-successful provider HTTP response bodies before emitting the bounded HTTP error.
- Source contract authored, not executed. Runtime/provider acceptance remains owner-deferred; no global GAP classifications changed.
- Next phase: P649.

## Section F — P649 delivered scope
- Cancel provider response bodies rejected by media-type validation before returning the content-type error.
- Source contract authored, not executed. Runtime/provider acceptance remains owner-deferred; no global GAP classifications changed.
- Next phase: P650.

## Section F — P650 delivered scope
- Release the bounded provider response reader lock in a finally block to ensure deterministic stream resource cleanup.
- Source contract authored, not executed. Runtime/provider acceptance remains owner-deferred; no global GAP classifications changed.
- Next phase: P651.


## Section F — P651 delivered scope
- Added a consolidated regression contract for the provider polling transport security boundary: HTTPS, no redirects, governed authorization/correlation and bounded request timeout.
- Contract authored, not executed; provider sandbox and runtime acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P652.

## Section F — P652 delivered scope
- Added a consolidated regression contract for provider snapshot financial identity, supported dispute statuses and timestamp-skew validation.
- Contract authored, not executed; provider compatibility and runtime acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P653.


## Section F — P653 delivered scope
- Centralized best-effort response cancellation so cancellation errors do not overwrite the primary provider validation/transport error.
- Source contract authored, not executed; runtime acceptance remains owner-deferred. No global GAP classifications changed.
- Next phase: P654.

## Section F — P654 delivered scope
- Provider response streams are cancelled after read failures/oversized payloads and their reader locks are always released.
- Source contract authored, not executed; runtime acceptance remains owner-deferred. No global GAP classifications changed.
- Next phase: P655.

## Section F — P655 delivered scope
- Content-Length headers must be decimal digit strings and safe integers before declared-size checks.
- Source contract authored, not executed; provider compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P656.

## Section F — P656 delivered scope
- Provider timestamps now require full explicit-offset timestamp structure and valid calendar/time components before parsing.
- Source contract authored, not executed; provider compatibility and runtime acceptance remain owner-deferred. No global GAP classifications changed.
- Next phase: P657.

## Section F — P657 delivered scope
- Applied Gregorian leap-year rules directly and rejected year zero in provider timestamp validation.
- Source contract authored, not executed; provider compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P658.

## Section F — P658 delivered scope
- Rejected Unicode line/paragraph separators in provider event identifiers alongside existing control-character guards.
- Source contract authored, not executed; provider compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P659.

## Section F — P659 delivered scope
- Preserved configured provider API base-path prefixes when resolving dispute endpoint URLs.
- Source contract authored, not executed; provider sandbox acceptance remains owner-deferred. No global GAP classifications changed.
- Next phase: P660.

## Section F — P660 delivered scope
- Centralized provider dispute endpoint construction and identifier URL encoding in a dedicated helper.
- Source contract authored, not executed; provider sandbox and local validation remain owner-deferred. No global GAP classifications changed.
- Next phase: P661.

## Section F — P661 delivered scope
- Canonicalized provider event hashes from normalized consumed snapshot fields to avoid property-order/irrelevant-extension drift.
- Source contract authored, not executed; provider event compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P662.

## Section F — P662 delivered scope
- Malformed provider JSON now returns a stable bounded diagnostic.
- Source contract authored, not executed; provider compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P663.

## Section F — P663 delivered scope
- Added a regression contract for canonical hash coverage of all consumed provider snapshot fields.
- Contract authored, not executed; no global GAP classifications changed.
- Next phase: P664.

## Section F — P664 delivered scope
- Added a regression contract excluding unconsumed provider extension fields from canonical event hashing.
- Contract authored, not executed; no global GAP classifications changed.
- Next phase: P665.

## Section F — P665 delivered scope
- Added a regression contract for stable malformed-JSON diagnostics that do not expose parser-specific text.
- Contract authored, not executed; no global GAP classifications changed.
- Next phase: P666.

## Section F — P666 delivered scope
- Canonical event hashes now substitute persisted dispute/payment identity and financial values for omitted optional provider fields.
- Source contract authored, not executed; provider compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P667.

## Section F — P667 delivered scope
- Rejected array/object provider amount and currency fields before coercion; retained strict amount/currency format and identity validation.
- Source contract authored, not executed; provider compatibility remains owner-deferred. No global GAP classifications changed.
- Next phase: P668.

## Section F — P668 delivered scope
- Aligned the Snapshot TypeScript amount type with accepted string-or-number provider values.
- Source contract authored, not executed; typecheck/build remains owner-deferred. No global GAP classifications changed.
- Next phase: P669.

## Section F — P669 delivered scope
- Added regression coverage for canonical uppercase currency values and stored-currency identity.
- Contract authored, not executed; no global GAP classifications changed.
- Next phase: P670.

## Section F — P670 delivered scope
- Added regression coverage for safe numeric and bounded decimal-string amount handling.
- Contract authored, not executed; no global GAP classifications changed.
- Next phase: P671.

## Section F — P671 delivered scope
- Made strict timestamp validator indexing safe under the repository's strict TypeScript compiler settings.
- Source contract authored, not executed; typecheck/build remains owner-deferred.
- Next phase: P672.

## Section F — P672 delivered scope
- Added one aggregate package command for all provider polling contracts P643–P671.
- Package contract authored, not executed; local test execution remains owner-deferred.
- Next phase: P673.

## Section F — P673 delivered scope
- Added a regression contract verifying aggregate command coverage for every phase-specific provider poll contract.
- Contract authored, not executed.
- Next phase: P674.

## Section F — P674 delivered scope
- Added secret-safe provider polling configuration, operation and recovery runbook guidance.
- Local validation and provider acceptance remain owner-deferred.
- Next phase: P675.

## Section F — P675 delivered scope
- Reconciled README checkpoint and linked the aggregate validation command and polling runbook.
- No global GAP classifications changed.
- Next phase: P676.


## P695–P699 continuation update — 2026-12-05
- P695 requires exact provider submission ID on status lookup responses.
- P696–P697 add reusable sensitive-diagnostic redaction across provider response and exception paths.
- P698 enforces dispute identity correlation when provider responses include a dispute ID; P699 corrects formatting discovered during source review.
- These are targeted security/integrity fixes, not Section F closeout. Source tests remain unexecuted; database, provider, browser/mobile and production acceptance remain owner-deferred.
- Next phase: P700. Prioritize end-to-end recovery/convergence workflows and multiple functional gaps per phase rather than isolated contracts.

## Section F — P700 delivered scope
- Added stale-dispatch recovery: abandoned dispatching rows move to unknown/manual review with append-only events; worker is tenant-isolated, bounded and concurrency-safe by design.
- No automatic resend without proven adapter idempotency and immutable request snapshots. Source contract authored, not executed; local DB/build/provider/Superadmin acceptance remains owner-deferred. No GAP status promotion.
- Next phase: P701.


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


## Section F — P743 delivered scope
- Tenant enumeration failures are now classified through the same stable worker-failure taxonomy used by tenant-level recovery failures and exposed as a structured `tenantEnumerationFailure` object in the poll heartbeat.
- Action-required enumeration failures elevate heartbeat severity to critical, while the existing tenant failure warning threshold and tenant-isolated per-code breakdown remain unchanged.
- Added P743 source-contract coverage and package command. Contract authored, not executed. Runtime, PostgreSQL fault injection, TypeScript build, alert routing and production operations acceptance remain owner-deferred. No functional GAP status promoted.
- Latest completed phase: P743. Next phase: P744.


## Section F — P744 delivered scope
- Corrected the recovery heartbeat alert boolean so action-required tenant-enumeration failures set both critical severity and the alert signal. Previously severity could be critical while the boolean alert remained false when tenant-level error volume was below threshold.
- Preserved the existing threshold-based warning behavior for ordinary tenant failures. Added P744 source-contract coverage and package command. Contract authored, not executed; runtime, build, PostgreSQL fault injection and alert-routing acceptance remain owner-deferred. No functional GAP status promoted.
- Latest completed phase: P744. Next phase: P745.


## Section F — P745 delivered scope
- Added durable, poll-correlated recovery failure history. Tenant failure classes and tenant-enumeration failures are persisted with stable failure codes, scope, severity, action-required state, occurrence counts and bounded diagnostic context.
- Added a uniqueness guard for poll/scope/failure-code replay, operational indexes and restricted mutation privileges for append-only history. Failure-history persistence errors are separately logged and do not suppress the worker heartbeat.
- Added P745 source-contract coverage and package command. Contract authored, not executed. Migration/rollback, runtime, build, PostgreSQL privilege/RLS review, retention policy and Superadmin history UI remain owner-deferred. No functional GAP status promoted.
- Latest completed phase: P745. Next phase: P746.


## Section F — P746 delivered scope
- Added a durable recovery failure incident registry keyed by worker, failure scope and stable failure code. Repeated observations update last-seen time, occurrence totals, severity and latest poll correlation instead of creating duplicate incidents.
- Added explicit open/acknowledged/resolved lifecycle metadata with paired actor/timestamp constraints. Recurrence reopens a resolved incident and clears stale acknowledgement/resolution metadata; acknowledged active incidents remain acknowledged.
- Added P746 source-contract coverage and package command. Contract authored, not executed. Migration/rollback, authenticated acknowledgement/resolution API, retention, PostgreSQL concurrency and Superadmin UI remain owner-deferred.
- Latest completed phase: P746. Next phase: P747.


## Section F — P747 delivered scope
- Added a platform-permission-protected read-only Superadmin API for recovery incidents, with bounded pagination and filters for status, severity and action-required state.
- Response includes incident lifecycle/acknowledgement/resolution metadata and aggregate open, acknowledged, resolved, active-critical and active-action-required counts. Results prioritize open and critical incidents.
- Added P747 route-contract coverage and package command. Contract authored, not executed. Permission catalog/role grants, browser/UI acceptance, API build and PostgreSQL runtime validation remain owner-deferred.
- Latest completed phase: P747. Next phase: P748.


## Section F — P748 delivered scope
- Provisioned the dedicated recovery-incident read permission and idempotently granted it to the existing Platform Operations and Platform Security roles.
- Added a scoped rollback that removes only this permission and its grants, leaving unrelated role permissions untouched. Added P748 migration-contract coverage and package command.
- Contract authored, not executed. Migration/rollback, deployed role assignment review and authenticated browser/API acceptance remain owner-deferred.
- Latest completed phase: P748. Next phase: P749.


## Section F — P749 delivered scope
- Added MFA-protected incident acknowledgement and resolution endpoints. Both require a dedicated platform manage permission, strict reason validation, UUID identity validation and guarded open/acknowledged lifecycle transitions.
- Operator actions write platform audit events with actor, incident and reason. Repeated acknowledgement is idempotent; resolved incidents cannot be acknowledged/resolved again through these transitions. Added role grants, rollback and focused route contracts.
- Contract authored, not executed. Migration, MFA/API integration, audit persistence, concurrency and browser acceptance remain owner-deferred.
- Latest completed phase: P749. Next phase: P750.


## Section F — P750 delivered scope
- Added a dedicated Superadmin Recovery Incidents workspace with status, severity and action-required filters, summary cards, prioritized incident rows, occurrence and timestamp visibility, diagnostic/poll correlation and refresh.
- Added reason-captured acknowledge/resolve actions wired to P749 MFA-protected APIs. Resolved incidents remain visible in history without active actions.
- Added P750 UI source-contract coverage and package command. Contract authored, not executed. Browser, role/MFA, API integration, responsive layout and production build acceptance remain owner-deferred.
- Latest completed phase: P750. Next phase: P751.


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
- Store Admin now requires parcel weight, dimensions and the existing carrier-account pickup-location name before booking, with optional courier ID. API validation and persistent tenant/store shipment fields are backed by a constrained migration and isolated rollback.
- Immutable order-line snapshots and parcel data are passed into the carrier adapter. This is the input foundation only; P769 will implement the actual Shiprocket-specific API lifecycle. Test authored and registered, not executed. GAP-196 and GAP-198 remain PARTIAL.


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
