# Supermarket SaaS — Continuation State

Last reconciled: 2026-12-06
Repository: https://github.com/ravikirana32/supermarket-saas
Branch: main
Latest completed product phase at this checkpoint: P786
Latest known commit: P786 commit (see latest continuation checkpoint below).
Next product phase: P787

## Latest continuation delta — P730–P731
- P695 requires exact provider submission ID matching on successful status lookups.
- P696 redacts bearer credentials, token-like assignments, URLs and email addresses from provider diagnostics.
- P697 applies the shared sanitizer to dispatch and reconciliation exception paths before persisting diagnostics.
- P698 checks optional provider dispute identity against the requested dispute on both submit and status responses; P699 corrects source formatting for those guards.
- Source contracts and regression tests were authored, not executed. Section F remains incomplete; no functional gap is promoted to RESOLVED by these changes alone.

## P773 checkpoint
## P773 — Delhivery exchange replacement tracking convergence
- Extended the existing Store Admin carrier tracking refresh path to load the exchange replacement fulfilment identity and persist Delhivery scan history directly to the exchange fulfilment event stream. This makes carrier scans visible to the existing replacement-order history consumers instead of sending exchange-only shipments through the delivery-only webhook resolver.
- Scan history writes are tenant/fulfilment/tracking scoped and suppress exact repeated status/note observations. The carrier shipment provider status and tracking code are refreshed while in-flight NDR, pickup and cancellation operation states are protected from stale tracking overwrites.
- Added a focused P773 source-contract suite. Tests are authored but not executed. TypeScript build, API integration, PostgreSQL/RLS, event replay/concurrency and Store Admin/customer mobile browser/device acceptance remain owner-deferred. No GAP status is promoted from source-only evidence.
- Latest main baseline was P772 commit 4a5ea3b4d9292a02a05ffe26d53af3b942e8a32e; P773 is committed as one commit. Next phase: P774, selected from the remaining Section F functional gaps after inspecting current source and the master register.

## P774 checkpoint
## P774 — Delhivery exchange replacement cancellation and NDR lifecycle
- Implemented exchange-aware cancellation history and safe replay handling for existing Delhivery shipment cancellation operations.
- Completed the Delhivery NDR action and provider-result APIs already referenced by the delivery router: reattempt, edit details, defer delivery, persisted provider action IDs, exact waybill outcome correlation and exchange fulfilment event history. Unknown post-submit outcomes remain manual-review states; no blind retry.
- Store Admin shipment list distinguishes exchange replacement fulfilments. Added focused P774 source-contract coverage and an API package script. Tests are authored, not executed; runtime/build/database/provider/browser/device acceptance remains owner-deferred. No gap status promotion.
- Baseline: P773 commit e0cb22384056b3bb4f39adef995ee4e5bf4245a4. P774 is a single commit on main. Next phase P775 must be selected from the remaining open Section F register after source inspection.

## Source of truth
- Implemented code on `main` is authoritative; do not rebuild historical phases.
- `docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md` is authoritative for functional gaps and status.
- `docs/roadmap/MASTER-ROADMAP.md` is the roadmap.
- `docs/roadmap/PHASE-TRACKER.md` is the phase history.
- `docs/roadmap/SECTION-F-KICKOFF.md` is the Section F execution log.
- Read only the latest relevant entries and files needed for the next phase. Do not fetch every historical phase or replay chat transcripts.

## Product and architecture continuity
- Preserve the existing supermarket SaaS architecture, tenancy boundaries, authorization, MFA, RLS, audit trails, idempotency and existing user workflows.
- Preserve all existing functionality. Make focused, end-to-end changes.
- Continue Section F until every functional gap is resolved. Do not call deferred local acceptance work a functional gap.
- P441 supplier invoice exception lifecycle supports independent re-review after rejected, disputed and credit-note-required decisions; original opener and previous reviewer cannot perform the next review; accepted is terminal; decisions are append-only.
- P442 adds tenant-scoped bounded event history to the exception queue and Store Admin review-history display. GAP-204 remains PARTIAL for government issuer verification and official eTDS/FVU filing.
- P441 remaining GAP-204 scope includes government issuer verification and official eTDS/FVU filing. Do not claim live government verification or filing without a real configured provider and confirmed response.

## Execution rules
- Continue autonomously without asking permission between phases.
- One coherent Git commit per completed phase; push to `main`.
- Before writing, inspect the current branch head and relevant source/contracts. Never overwrite newer work.
- Update the gap register, master roadmap, phase tracker and Section F kickoff after each phase.
- Add focused regression/source contract tests. Report tests as authored versus executed accurately.
- Local PostgreSQL/migrations/RLS, concurrency, TypeScript/build, API, browser/mobile and production acceptance remain owner-deferred unless actually run and verified.
- Do not claim a phase, gap or application is 100% complete without evidence.

## P628 checkpoint
- Wrapped each tenant's claim-and-poll cycle in tenant-level error isolation. A claim/database failure for one tenant is logged with tenant context and counted without aborting polling for later active tenants.
- Existing dispute-level retry/backoff, lease fencing, canonical event synchronization and per-dispute error recovery are unchanged.
- Added P628 source contract. Contract authored but not executed; TypeScript build, PostgreSQL, RLS, multi-tenant failure injection and provider sandbox acceptance remain owner-deferred.
- No gap status promotion. Next phase: P629.

## P629 checkpoint
- Added tenant-level error isolation to scheduled dispute evidence reconciliation. Candidate lookup/database failures for one tenant are logged and counted without stopping subsequent tenants.
- Existing per-submission reconciliation service, status outcome counters and bounded retry/lease eligibility are preserved.
- Added P629 source contract. Contract authored but not executed; PostgreSQL/RLS, worker concurrency, TypeScript/build and provider sandbox acceptance remain owner-deferred.
- No gap status promotion. Next phase: P630.

## P630 checkpoint
- Added a dedicated tenantErrors counter to commerce dispute provider polling summaries. Tenant-level claim/batch failures are now distinguishable from per-dispute provider failures while remaining included in the aggregate failed count.
- Added P630 source contract. Authored but not executed; worker runtime, PostgreSQL/RLS, TypeScript/build and multi-tenant fault injection remain owner-deferred.
- No gap status promotion. Next phase: P631.

## P631 checkpoint
- Corrected tenant-level dispute evidence reconciliation error logging to emit a real newline-delimited JSON record rather than a literal escaped `\\n` suffix.
- Added P631 source contract for log framing. Contract authored but not executed; runtime/build and log-collector acceptance remain owner-deferred.
- No gap status promotion. Next phase: P632.

## P632 checkpoint
- Tightened dispute poll adapter configuration parsing: require string URL/token values, cap bearer tokens at 4,096 characters, reject surrounding whitespace and CR/LF, and retain HTTPS/credential/query/fragment restrictions.
- Corrected the P628 source contract to assert the current tenantErrors summary shape introduced by P630.
- P632 contract authored, not executed. Configuration deployment and provider sandbox acceptance remain owner-deferred. No GAP status promotion.

## P632 checkpoint
- Tightened provider adapter parsing: URL/token must be strings; bearer tokens are capped at 4,096 characters and reject surrounding whitespace and CR/LF. Existing HTTPS and URL-component guards remain.
- Reconciled the P628 contract with the P630 tenantErrors summary shape. Source contracts authored, not executed; provider deployment acceptance remains deferred.
- Next phase: P633.

## P634 checkpoint
- Bounded provider occurredAt/evidenceDueAt timestamp strings to 64 characters before parsing; evidenceDueAt must be a string when present. Existing invalid-date and five-minute future-skew guards remain.
- P634 source contract authored, not executed. Provider-specific timestamp compatibility and runtime acceptance remain owner-deferred. No GAP status promotion.

## P635 checkpoint
- Provider response Content-Length is now validated as a non-negative safe integer when present; malformed/negative values fail with `provider_snapshot_content_length_invalid` before body consumption. The 64 KiB declared and streamed byte ceilings remain.
- P635 source contract authored, not executed. Provider/runtime acceptance remains owner-deferred; no GAP status promotion.

## P636 checkpoint
- Tightened provider event IDs: require a nonblank, already-trimmed single-line identifier within the existing 180-character database limit. Padded and CR/LF-bearing IDs are rejected before canonical synchronization.
- P636 source contract authored, not executed; provider compatibility/runtime acceptance remain owner-deferred. No GAP status promotion.

## P637 checkpoint
- Made the dispute provider HTTP request timeout configurable through COMMERCE_DISPUTE_PROVIDER_REQUEST_TIMEOUT_MS, defaulting to 10 seconds and bounded to 1–30 seconds. Existing AbortSignal cancellation remains.
- P637 source contract authored, not executed; provider latency/runtime acceptance remain owner-deferred. No GAP status promotion.

## P638 checkpoint
- Provider response bodies now decode UTF-8 in fatal mode. Malformed byte sequences fail with `provider_snapshot_encoding_invalid` rather than silently inserting replacement characters into JSON fields.
- P638 source contract authored, not executed; real provider encoding compatibility remains owner-deferred. No GAP status promotion.

## P639 checkpoint
- Provider snapshot parsing now rejects arrays and primitive JSON values; only a non-null JSON object proceeds to event-field validation.
- P639 source contract authored, not executed; provider compatibility/runtime acceptance remain owner-deferred. No GAP status promotion.

## P640 checkpoint
- Provider occurredAt/evidenceDueAt timestamps now require an explicit UTC `Z` or numeric timezone offset before date parsing, avoiding environment-dependent local-time interpretation.
- P640 source contract authored, not executed. Confirm configured provider timestamp formats before deployment; no GAP status promotion.

## P641 checkpoint
- Provider snapshot amountMinor values, when supplied, must be non-negative integer minor-unit strings/numbers within the 18-digit bound and match the stored dispute amount. Supplied currency codes must be three-letter ISO-style codes and match the stored currency.
- P641 source contract authored, not executed; configured provider field compatibility remains owner-deferred. No GAP status promotion.

## P642 checkpoint
- Corrected over-escaped regex character classes in provider polling validation for event-ID CR/LF rejection, integer minor-unit digits and explicit timestamp timezone offsets.
- P636/P640/P641 contracts still need alignment with these corrected source expressions; next phase P643 should update those assertions and add a combined regression contract.
- Source contracts are authored but not executed. Provider format compatibility, PostgreSQL/RLS, build and runtime acceptance remain owner-deferred. No GAP status promotion.

## Chat efficiency protocol
1. Start from this file and the current `main` head.
2. Inspect the latest commit list (small page) and the current phase/gap entries.
3. Fetch only the source files, tests and docs required for the next phase.
4. Keep responses to a compact phase summary: phase, commit, delivered scope, gap status/count delta, tests authored/executed/deferred, next phase.
5. Do not paste full historical roadmaps, source files or prior chat summaries into the conversation.
6. If a new chat is needed, tell the user to continue with: "Continue Supermarket SaaS from the current main branch using docs/roadmap/CONTINUATION-STATE.md. Preserve all execution rules and continue Section F autonomously."

## Current checkpoint — reconciled 2026-12-05
- Latest completed product phase: P631 — dispute evidence tenant log framing correction.
- P627 product baseline commit: `d2602b13fdabc857c803bc221322f4d2ae1712b2`; latest completed phase P631 commit: `9c576020d07d44c105278669444026e174d4d501`.
- Next product phase: P633.
- P616–P631 extend tenant-scoped commerce dispute polling and evidence reconciliation with tenant-level failure isolation, separate tenant error telemetry and newline-delimited structured logs with lease fencing, operational visibility, PostgreSQL claim correctness, provider identity and payload bounds, retry jitter, configuration validation, clock-skew protection and event-ID persistence validation.
- These are source deliveries. Provider sandbox, database/RLS/concurrency, build, browser and production acceptance remain owner-deferred unless separately evidenced.
- Continue from current `main`; do not replay earlier phases.


## P443 checkpoint
- P443 adds supplier PAN holder classification to the TDS withholding preview and audited CSV register; masked PAN remains the only PAN representation in reporting.
- Contract authored but not executed. Local build, PostgreSQL/RLS and browser acceptance remain owner-deferred. GAP-204 remains PARTIAL for government issuer verification and official eTDS/FVU filing.
- Next phase: P444. Continue from current main; do not replay historical phases.


## P444 checkpoint
- Added a finance-permission/recent-MFA, tenant-scoped and 5,000-row-bounded supplier TDS filing data-readiness preflight. It identifies missing TDS section, missing/unaccepted PAN profile, missing PAN holder classification and missing TDS payment journal; Store Admin shows summary and bounded exception rows without PAN material.
- Explicitly internal completeness diagnostics only; not statutory validation or government filing. GAP-204 remains PARTIAL. Contract authored, not executed; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P445. Continue from current main without replaying history.


## P445 checkpoint
- Added outward GST rate-wise management summary grouped by POS/ecommerce source and CGST/SGST/IGST/cess basis-point components; Store Admin exposes date-filtered output.
- Not a complete GSTR-1/3B return or filing integration. GAP-203 remains PARTIAL. Contract authored, not executed; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P446. Continue autonomously from current main.


## P446 checkpoint
- Added tenant/date-scoped supplier input GST component discrepancy reporting and Store Admin review, bounded to 5,000 rows. It flags tax totals that differ from CGST/SGST/IGST/cess components without making ITC eligibility claims.
- GAP-203 remains PARTIAL for HSN/SAC, statutory adjustments/ITC, reverse charge and filing. Contract authored, not executed; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P447. Continue autonomously from current main.


## P447 checkpoint
- Added validated product HSN/SAC classification across catalogue create/list/CSV and bulk import/export plus MFA/audited update API. Pricing snapshots classification to POS/ecommerce sales lines; GST sales export and rate-wise summary include it.
- Migration added; existing historical lines remain unclassified until governed backfill. GAP-203 remains PARTIAL. Contract authored, not executed; migration/build/POS/ecommerce/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P448. Continue autonomously from current main.


## P448 checkpoint
- Added HSN/SAC transaction snapshot coverage for POS and ecommerce by date/store, with classified/unclassified counts, coverage basis points and unclassified taxable value in Store Admin.
- Presence-only coverage; not code validation or statutory return certification. GAP-203 remains PARTIAL. Contract authored, not executed; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P449. Continue autonomously from current main.


## P449 checkpoint
- Added HSN/SAC provenance, bounded historical POS/ecommerce backfill preview, and a recent-MFA finance maker-checker request/approval flow. Approval revalidates unchanged catalogue code and null source line; source changes abort the transaction. RLS and append-only evidence included.
- Finance must explicitly confirm current catalogue code historical applicability. GAP-203 remains PARTIAL; contract authored, not executed; migration/rollback, PostgreSQL/RLS/concurrency/build/API/browser acceptance owner-deferred.
- Next phase: P450. Continue autonomously from current main.


## P450 checkpoint
- Extended outward GST HSN/SAC summary with sale quantity and catalogue unit code, grouped by source, HSN/SAC, unit and tax-rate components.
- Management preparation only; not certified statutory UQC/HSN output. GAP-203 remains PARTIAL. Contract authored, not executed; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P451. Continue autonomously from current main.


## P451 checkpoint
- Added optional validated HSN/SAC on supplier invoice lines, Store Admin entry, GST purchase register export and date-bounded input purchase HSN summary with tax components/unclassified differences.
- Supplier-provided codes require verification; historical invoices remain unclassified. GAP-203 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser acceptance owner-deferred.
- Next phase: P452. Continue autonomously from current main.


## P452 checkpoint
- Added per-line supplier invoice reverse-charge classification, Store Admin input, GST purchase export and separate HSN/SAC summary grouping. Existing invoice lines default false; this reflects supplier-document entry only.
- GAP-203 remains PARTIAL; no statutory RCM liability/journal or ITC eligibility is inferred. Contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser acceptance owner-deferred.
- Next phase: P453. Continue autonomously from current main.


## P453 checkpoint
- Added a tenant-scoped supplier invoice reverse-charge review queue and independent finance decision (applicable/not applicable) with recent MFA, note, invoice-creator separation, duplicate prevention, forced RLS and append-only evidence. Store Admin exposes review actions.
- Applicability review only; no statutory RCM tax/ITC calculation or journal posting. GAP-203 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P454. Continue autonomously from current main.


## P454 checkpoint
- Added per-line supplier RCM assessment after independent applicability review. Taxable base must match invoice line; CGST/SGST/IGST/cess must sum to total. Stores ITC treatment, calculation reference and note; invoice creator cannot assess. RLS and immutable events included; Store Admin exposes capture.
- No journal or statutory return is posted. GAP-203 remains PARTIAL for verified rates, RCM liability/ITC journals, payment/settlement and filing. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P455. Continue autonomously from current main.


## P455 checkpoint
- Added idempotent RCM accrual journal posting after independent applicability review and assessment. Finance supplies component liability/offset account codes; account types are validated, invoice FX snapshot converts to functional currency, and a balanced journal plus append-only posting evidence commits transactionally. Posting actor differs from invoice creator/reviewer/assessor.
- GAP-203 remains PARTIAL; this is internal accrual posting only, not GSTN remittance/filing or legal ITC/rate verification. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/FX/accounting/API/browser acceptance owner-deferred.
- Next phase: P456. Continue autonomously from current main.


## P456 checkpoint
- Added RCM payment requests with challan/payment references, liability allocations, bank asset validation and independent recent-MFA maker-checker approval. Approval rechecks outstanding liability and posts balanced liability-debit/bank-credit journal transactionally; immutable allocation/event evidence and RLS included. Store Admin exposes request/review.
- Records external payment already made; does not initiate transfer or verify GSTN challans. GAP-203 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P457. Continue autonomously from current main.


## P457 checkpoint
- Extended bank statement automatic/manual matching to approved RCM payment requests with tenant bank account, exact amount, bounded date, challan-reference and posted-journal checks. Store Admin manual matching supports the new source type.
- GAP-203 remains PARTIAL; bank matching does not verify government challan/CIN or file returns. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P458. Continue autonomously from current main.


## P458 checkpoint
- Added a date-bounded JSON GST return preparation pack combining outward/inward GST HSN/SAC summaries, input-tax exceptions, classification coverage and RCM evidence. SHA-256 digest and immutable tenant export audit are recorded; Store Admin exposes recent-MFA download.
- Review pack only, not statutory GSTR-1/3B, GSTN validated or submitted. GAP-203 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser download acceptance owner-deferred.
- Next phase: P459. Continue autonomously from current main.


## P459 checkpoint
- Added date-bounded GST component reconciliation combining outward/input tax components, input-tax exceptions, HSN/SAC coverage, RCM assessments and approved payment evidence; Store Admin exposes preliminary component differences.
- Explicitly not final tax payable or statutory filing. GAP-203 remains PARTIAL for ITC/set-off, return adjustments, full RCM treatment and GSTN acceptance. Contract authored, not executed; local build/API/PostgreSQL/RLS/browser acceptance owner-deferred.
- Next phase: P460. Continue autonomously from current main.


## P460 checkpoint
- Added outstanding supplier TDS liability reporting and challan-referenced payment requests with allocations, independent recent-MFA maker-checker approval, balance revalidation and balanced liability-debit/bank-credit journal posting. Store Admin exposes request/review; tenant RLS and immutable evidence included.
- Records external payment only; no bank transfer initiation, government challan verification or eTDS/FVU filing. GAP-204 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P461. Continue autonomously from current main.


## P461 checkpoint
- Extended bank statement automatic/manual matching to approved supplier TDS challan payment requests with tenant bank account, exact amount, bounded date, challan reference and posted journal checks. Store Admin manual matching supports TDS source type.
- GAP-204 remains PARTIAL; bank matching is not Income Tax Department challan/CIN verification or eTDS/FVU filing. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P462. Continue autonomously from current main.


## P462 checkpoint
- Added a date-bounded audited supplier TDS compliance JSON pack combining withholding register CSV, masked domestic PAN/foreign TIN profiles, rules, lower/nil certificates/document review status and challan payment requests. Includes embedded register and pack SHA-256 plus immutable tenant audit; Store Admin download requires recent MFA.
- Not Form 24Q/26Q or official eTDS/FVU; government issuer/challan verification and filing remain outstanding. GAP-204 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser acceptance owner-deferred.
- Next phase: P463. Continue autonomously from current main.


## P463 checkpoint
- Strengthened TDS readiness with liability-account validation, effective-dated rule/section and certificate validity checks; added current outstanding TDS liability balances and approved-but-unmatched challan counts. Store Admin surfaces remittance readiness.
- Internal readiness only, not government issuer/challan verification or Form 24Q/26Q/eTDS/FVU filing. GAP-204 remains PARTIAL. Contract authored, not executed; local build/PostgreSQL/RLS/API/browser acceptance owner-deferred.
- Next phase: P464. Continue autonomously from current main.


## P464 checkpoint
- Added supplier invoice ITC review queue with evidence-backed eligible/ineligible/blocked decisions, invoice-creator separation, recent MFA, forced RLS and append-only events. Reverse-charge ITC eligible requires applicable RCM review and eligible RCM assessment. Purchase HSN summary and GST pack include ITC classification.
- Internal review only, not legal ITC certification or GSTN filing. GAP-203 remains PARTIAL for statutory blocked-credit rules, reversals/adjustments and external acceptance. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P465. Continue autonomously from current main.


## P465 checkpoint
- Added component-level ITC reversal requests with reason/evidence/note, per-component eligible balance caps, pending/approved reservations and independent maker-checker approval. GST purchase summary reports approved/pending reversal and net eligible ITC; GST pack includes reversal evidence.
- Approval records reversal only; accounting journal and statutory return adjustment remain P466/future. GAP-203 remains PARTIAL. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.
- Next phase: P466. Continue autonomously from current main.


## P466 checkpoint
- Added recent-MFA, tenant-scoped journal posting for approved ITC reversal requests. Posting requires invoice approval and a user distinct from requester, reversal reviewer, invoice creator and original ITC/RCM reviewers. It converts component amounts using invoice FX snapshot, credits original component accounts (or original RCM offset mappings) and debits a finance-selected active offset account.
- Journal, unique posting record and append-only event commit in one transaction; exact retries return the existing posted journal and conflicting offset account is rejected. Store Admin exposes posting and journal reference.
- Fixed P465's double-escaped digit-only amount validation in service and route. Contract authored, not executed; migration/rollback, PostgreSQL/RLS/concurrency, FX/accounting, build/API/browser acceptance owner-deferred. GAP-203 remains PARTIAL.
- Next phase: P467 — continue statutory GST return adjustments and reconciliation evidence; do not claim GSTN filing without provider acceptance.


## P467 checkpoint
- Extended GST component reconciliation and GST preparation pack with posted ITC reversal journal totals, offset-account grouping, journal references, and distinct approved-unposted/pending/rejected counts. Posted requests use posting date for period assignment; unposted requests use invoice date. Supplier reversal listing exposes invoice date and journal metadata.
- Internal accounting evidence only; not statutory ITC set-off, final tax payable or GSTN filing. Contract authored, not executed; TypeScript/build/API/PostgreSQL/RLS/FX/browser acceptance owner-deferred. GAP-203 remains PARTIAL.
- Next phase: P468 — continue statutory GST return adjustment/reconciliation functionality and external integration readiness without claiming filing absent verified provider acceptance.


## P468 checkpoint
- Added functional-currency GST return adjustment register for customer/supplier credit/debit notes, prior-period corrections, advances and other supported adjustment categories. Records carry return period, optional original period, taxable base, tax components, HSN/SAC, source/evidence, idempotency fingerprint and independent MFA review. Tenant RLS, immutable scope, guarded transitions and append-only events included.
- Approved/pending/rejected adjustments feed GST component reconciliation and the GST preparation pack. GST summary labels output-minus-input as preliminary before statutory set-off/adjustments; legacy netTaxPayable field is compatibility-only.
- GAP-203 remains PARTIAL. Contract authored, not executed; migration/rollback, PostgreSQL/RLS/concurrency, build/API/browser acceptance owner-deferred. This does not implement GSTN filing or legal tax calculations.
- Next phase: P469 — continue GST reconciliation/return coverage and external provider readiness without claiming filing absent verified acceptance.


## P469 checkpoint
- Added a preliminary GSTR-3B ITC utilization preview using user-entered opening electronic credit ledger balances with evidence reference, approved non-RCM supplier ITC eligible lines converted using invoice FX snapshots, approved reversal deductions and tax-side classified GST adjustments.
- Applies IGST credit to IGST first, then CGST/SGST in separately configurable permitted order; CGST and SGST credits each first offset their own liability before either offsets IGST; CGST credit offsets CGST then IGST; SGST offsets SGST then IGST; cess offsets cess only. No CGST-to-SGST cross-use. RCM liability is cash-only; RCM ITC is shown separately and excluded pending verified payment evidence.
- GST adjustment records now carry input/output tax side; customer credit/debit notes map to output, supplier credit/debit notes to input. Contract authored, not executed; migration/rollback, PostgreSQL/RLS/FX/build/API/browser acceptance owner-deferred. GAP-203 remains PARTIAL; preview does not file/validate with GSTN.
- Next phase: P470 — improve RCM ITC payment evidence matching and return readiness; do not claim filing absent authorized GSP/GSTN provider integration and verified acceptance.


## P470 checkpoint
- RCM payment allocations can be linked to exact tenant-owned RCM assessments and component liability accounts from original RCM journal evidence. The service validates applicable RCM review, original liability-account mapping, invoice FX conversion, cumulative pending/approved allocation caps and total outstanding liability.
- Aggregate legacy RCM payment allocations remain supported but cannot prove invoice-specific RCM ITC. Payment request list exposes assessment IDs and bank statement match status; Store Admin prompts for assessment linkage.
- Fixed RCM payment digit-only amount regex in service and route. Contract authored, not executed; migration/rollback, PostgreSQL/RLS/concurrency, bank-match, build/API/browser acceptance owner-deferred. GAP-203 remains PARTIAL.
- Next phase: P471 — include only approved, assessment-linked, bank-matched RCM payments in GSTR-3B ITC preview and reconcile RCM liability payment evidence.


## P471 checkpoint
- GSTR-3B ITC preview now includes RCM ITC only where an applicable/eligible RCM assessment has an approved, journal-posted, assessment-linked payment allocation and the full external payment request is bank-statement matched. Component mapping is read from the original RCM journal event; partial payments contribute only the paid amount. Aggregate unlinked RCM payments are excluded from invoice-specific ITC.
- Current-period RCM cash liability is reduced by bank-matched payment amounts. Unpaid eligible RCM components remain excluded and are reported separately. GST component reconciliation and preparation pack expose RCM payment evidence counts and linkage status.
- Contract authored, not executed; PostgreSQL/RLS/concurrency/FX/bank/build/API/browser acceptance owner-deferred. GAP-203 remains PARTIAL; bank match is not government challan/GSTN verification and filing remains outstanding.
- Next phase: P472 — continue GST return validation/readiness, GSTR-1/3B reconciliation completeness and authorized GSP/GSTN integration readiness without claiming filing absent verified provider acceptance.


## P472 checkpoint
- Fixed the missing RCM payment service import in the GST preparation pack and filtered RCM payment evidence by requested return period.
- Added separate GSTR-1/GSTR-3B readiness matrices with blocker codes and warnings for outward HSN/SAC classification, pending output/input adjustments, ITC review/reversal/journal issues, input tax component exceptions and RCM review/assessment/journal/payment evidence. Aggregate-only and unbanked RCM payments are surfaced as warnings.
- Electronic submission remains explicitly NOT CONFIGURED. The matrix is source-evidence completeness only, not GSTN validation or filing. Contract authored, not executed; build/API/PostgreSQL/RLS/data-fixture/browser acceptance owner-deferred. GAP-203 remains PARTIAL.
- Next phase: P473 — implement a governed GSTN/GSP connector configuration and submission lifecycle, while keeping actual provider transport disabled until authorized provider credentials/endpoints are supplied.


## P473 checkpoint
- P473 adds encrypted tenant-scoped GST GSP connector setup, independent MFA review/disable, source-readiness-gated GSTR-1/GSTR-3B immutable snapshots, SHA-256, idempotency and Store Admin review queue.
- External transport is intentionally disabled. No GSP/GSTN request, acknowledgement, challan/CIN verification or statutory filing is claimed. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, TypeScript/build, PostgreSQL/RLS/concurrency, API/browser and provider sandbox acceptance remain owner-deferred.
- Next phase: P474. Continue from current main without replaying history.


## P474 checkpoint
- Added idempotent tenant-scoped manual GST provider receipt evidence capture linked to approved-waiting-transport submissions, including acknowledgement metadata, provider-reported status, response SHA-256 and evidence reference.
- Independent MFA review records `recorded_unverified`; no raw response, callback verification, authoritative GSTN acknowledgement or filing status is claimed. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, TypeScript/build, PostgreSQL/RLS/concurrency, API/browser and provider acceptance remain owner-deferred.
- Next phase: P475. Continue from current main without replaying history.


## P475 checkpoint
- Added tenant-maintained effective-dated HSN/SAC/UQC reference catalogue with source provenance, independent MFA approval, overlap prevention, forced RLS and append-only audit.
- Added POS/ecommerce snapshot match report for missing/unmapped codes and UQC mapping/mismatch. This is not an official government master or statutory certification. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, build, PostgreSQL/RLS/concurrency, API/browser and authoritative source-data acceptance remain owner-deferred.
- Next phase: P476. Continue from current main without replaying history.


## P476 checkpoint
- GST return preparation pack now includes date-bounded tenant HSN/SAC/UQC catalogue validation and GSTR-1 blockers for unmapped code, missing UQC and UQC mismatch. Pack digest covers these results.
- Explicitly non-authoritative tenant reference matching; no official CBIC/GSTN validation or filing is claimed. GAP-203 remains PARTIAL.
- Contract authored but not executed. TypeScript/build, PostgreSQL/RLS/query plan, API/browser and tax-master acceptance remain owner-deferred.
- Next phase: P477. Continue from current main without replaying history.


## P477 checkpoint
- Added optional UQC capture to supplier invoice lines, purchase summary grouping and date-bounded purchase HSN/SAC/UQC comparison against approved tenant catalogue. Audited GST pack includes purchase classification review warnings.
- Supplier-provided values remain unverified; no official GSTN/CBIC validation or ITC eligibility is claimed. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, build, PostgreSQL/RLS/query plan, API/browser and supplier-data acceptance remain owner-deferred.
- Next phase: P478. Continue from current main without replaying history.


## P478 checkpoint
- Added tenant-scoped immutable GSTR-3B ITC utilization preview snapshots with SHA-256, idempotency and independent recent-MFA approval/rejection. Approved previews are included in the audited GST preparation pack.
- Opening credit ledger is user-entered; this remains preliminary internal calculation, not statutory set-off or GSTN filing. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, build, PostgreSQL/RLS/concurrency, API/browser and tax-advisor acceptance remain owner-deferred.
- Next phase: P479. Continue from current main without replaying history.


## P479 checkpoint
- Added tenant-scoped opening electronic cash ledger and opening tax liability evidence by return period, with functional-currency checks, idempotency, independent MFA review and append-only audit.
- Approved evidence is included in GST pack; missing evidence is warned. Portal balances are manually transcribed and not verified. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, build, PostgreSQL/RLS/concurrency, API/browser and tax-advisor acceptance remain owner-deferred.
- Next phase: P480. Continue from current main without replaying history.


## P480 checkpoint
- Audited GST preparation pack now reconciles approved ITC preview and opening cash ledger by tax component, calculates preliminary cash due/available/shortfall and includes opening tax-liability evidence references.
- Missing evidence/cash shortfall are warnings only. Portal balances are manually transcribed and unverified; no statutory payable, set-off or filing is claimed. GAP-203 remains PARTIAL.
- Contract authored but not executed. Build, API/browser, PostgreSQL/RLS/query plan and tax-advisor acceptance remain owner-deferred.
- Next phase: P481. Continue from current main without replaying history.


## P481 checkpoint
- Enforced customer/supplier credit/debit direction semantics and strictly earlier original return period for prior-period corrections in service and PostgreSQL trigger.
- GST pack now summarizes output/input adjustment direction and amounts and blocks invalid prior-period references in the corresponding readiness classification. GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, build, PostgreSQL/RLS/concurrency, API/browser and tax-advisor acceptance remain owner-deferred.
- Next phase: P482. Continue from current main without replaying history.


## P482 checkpoint
- Added exact-period GSTR-1/GSTR-3B source readiness sign-off with blocker gating, exact warning acknowledgements, immutable normalized source pack, SHA-256, idempotency and independent MFA review.
- Reviewer revalidates the digest; GST submission preparation requires and stores the exact approved period review ID. Transport remains disabled; GAP-203 remains PARTIAL.
- Contract authored but not executed. Migration/rollback, build, PostgreSQL/RLS/concurrency, API/browser and tax-advisor acceptance remain owner-deferred.
- Next phase: P483. Continue from current main without replaying history.


## P483 checkpoint
- Added cumulative partial marketplace seller reserve releases, explicit amount/idempotency, one unresolved request per reserve, partial/full transfer and netting finalization, failure rollback and independent rejection.
- Superadmin displays released/pending/available reserve amounts. GAP-182 remains PARTIAL for accounting journal mapping, provider sandbox, finance sign-off and runtime acceptance.
- Contract authored but not executed. Migration/rollback, PostgreSQL/concurrency, TypeScript/build, Razorpay sandbox, API/browser and finance sign-off remain owner-deferred.
- Next phase: P484. Continue from current main without replaying history.


## P484–P485 checkpoint
- P484 added double-entry reserve payout accrual, hold and release journals, historical reconciliation exceptions, and Superadmin journal references/exception count. It intentionally uses the dedicated `1020-MARKETPLACE-SELLER-CASH-CLEARING` account, separate from SaaS payment clearing.
- P485 tenant-binds hold/release journal references and accounting exception joins; exposes a bounded latest-100 exception detail list to authorized platform readers. No change to the dedicated P484 cash-clearing account.
- P485 contract authored but not executed. PostgreSQL/RLS, query-performance, build and Superadmin acceptance remain owner-deferred. GAP-182 remains PARTIAL for finance sign-off, provider sandbox and runtime accounting acceptance.
- Next phase: P486. Continue autonomously from current main; do not replay historical phases.

## P486 checkpoint
- P486 adds an additive tenant-bound balanced reclassification journal for confirmed historical reserve releases whose legacy P066 journal credited 1010 SaaS payment clearing instead of dedicated 1020 marketplace seller cash clearing. Original posted journals remain immutable; idempotent source keys prevent duplicate reclassification; ambiguous cases become explicit exceptions.
- Contract authored but not executed. Migration/rollback, PostgreSQL/RLS, concurrency, build, provider sandbox and finance acceptance remain owner-deferred. GAP-182 remains PARTIAL.
- Next product phase: P487. Continue autonomously from current main; do not replay historical phases.

## P487 checkpoint
- P487 adds bounded, permission-gated read-only diagnostics for missing/unbalanced reserve hold, confirmed release and required historical cash-clearing reclassification journals. A Superadmin panel displays flagged cases; no accounting mutation occurs.
- Contract authored but not executed. API/PostgreSQL/RLS/query-performance/build/browser/finance acceptance remains owner-deferred. GAP-182 remains PARTIAL.
- Next product phase: P488. Continue autonomously from current main; do not replay historical phases.


## P488 checkpoint
- Added append-only seller-reserve exception resolution proposals and independent decisions, with tenant-bound journal validation and Superadmin queue/review controls.
- Corrected actions reference the exact release's balanced P486 reclassification journal. Original exception rows and posted accounting journals remain immutable.
- P486 contract paths were corrected in P488 because the previous relative paths resolved under `backend/database` rather than repository-root `database`.
- GAP-182 remains PARTIAL; finance sign-off, provider sandbox and local PostgreSQL/RLS/build/browser acceptance are still outstanding.


## P489 checkpoint
- Serialized reserve exception proposal lifecycle and added content-bound idempotency replay checks. Pending/approved decisions block a second proposal; rejected decisions allow a new proposal.
- GAP-182 remains PARTIAL; runtime/concurrency acceptance remains owner-deferred.


## P490 checkpoint
- Added a tenant-filterable reserve exception disposition summary and Superadmin counts. States are derived from append-only exception, proposal and reviewer records; no accounting rows are modified.
- GAP-182 remains PARTIAL. Continue finance/provider settlement verification and actual exception closure controls.


## P491 checkpoint
- Added read-only exact account/amount validation for reserve hold, confirmed release and historical clearing reclassification journals, plus Superadmin diagnostics.
- GAP-182 remains PARTIAL. Finance sign-off, Razorpay provider sandbox and runtime acceptance remain outstanding.


## P492 checkpoint
- Added tenant-filterable persisted Razorpay transfer snapshot checks for confirmed reserve releases and Superadmin visibility. Provider ID/status/source/recipient/amount/currency are compared to release records; this does not call Razorpay or certify sandbox behavior.
- GAP-182 remains PARTIAL; finance sign-off and real provider settlement acceptance remain outstanding.


## P493 checkpoint
- Corrected disposition approval now rechecks the referenced P486 reclassification journal at review time, verifying same tenant, same release, correct source type and balanced totals while locking the request row.
- GAP-182 remains PARTIAL; database concurrency/runtime acceptance remains outstanding.


## P494 checkpoint
- Corrected disposition approval now revalidates the confirmed release and exact account-level 1010 debit / 1020 credit mapping for the release amount, rejecting unexpected account balances.
- GAP-182 remains PARTIAL; local database/finance acceptance remains outstanding.


## P495 checkpoint
- Added chargeback posting outbox retry scheduling/backoff, dead-lettering after ten failures and an MFA/finance-permission manual retry route. Superadmin dispute workspace exposes posting attempts, next retry and errors.
- GAP-139 remains PARTIAL; provider chargeback automation, sandbox and runtime acceptance remain outstanding.


## P496 checkpoint
- Added aged provider evidence submission discovery and batch status reconciliation for the selected dispute, bounded to 25 records and gated by recent MFA plus existing reconciliation permission. It reuses provider identity checks and append-only history; per-record failures do not abort the batch.
- GAP-102 remains PARTIAL; provider-native certification and runtime acceptance remain outstanding. Next: continue Section F functional gaps from the live register.


## P497 checkpoint
- Added Superadmin execution of the existing bounded finance chargeback posting reconciliation worker, showing examined/posted/blocked/failed totals and refreshing the posting queue. Existing finance permission and recent-MFA route controls remain authoritative.
- GAP-139 remains PARTIAL; provider-native dispute automation and external acceptance remain outstanding.


## P498 checkpoint
- Added tenant-wide aged provider evidence reconciliation queue preview and batch action across disputes, with provider/dispute identity, bounded 25-item processing, per-item result isolation, MFA and reconciliation permission controls.
- GAP-102 remains PARTIAL; provider-specific adapter certification and runtime acceptance remain outstanding. Continue Section F using the live gap register.


## P499 checkpoint
- Added durable provider evidence submission retry governance: definitive rejections receive capped exponential backoff and dead-letter after ten attempts; pre-dispatch failures can be retried immediately; ambiguous/in-progress submissions require provider reconciliation and are never blindly resent. UI exposes next retry time.
- GAP-102 remains PARTIAL; provider-specific certification and runtime acceptance remain outstanding.


## P500 checkpoint
- Restored the intended P499 source files after detecting the prior commit contained literal blob SHA strings in place of source payloads. Full migration/rollback, retry service, UI and contract content are now restored in this correction commit.
- P499 retry behavior is source-delivered but not executed. GAP-102 remains PARTIAL; PostgreSQL/provider/API/build/browser acceptance remains owner-deferred.


## P501 checkpoint
- Corrected P499/P500 file tree entries to point to the verified original source blobs for retry migration, rollback, service, UI and contract. This supersedes the inaccurate P500 restoration note; the prior commits had still written blob SHA strings as file contents.
- Source payloads now require direct post-commit verification before treating P499 behavior as present. GAP-102 remains PARTIAL; tests and local acceptance remain outstanding.


## P502 checkpoint
- Added read-only chargeback posting integrity diagnostics correlating tenant outbox, chargeback ledger, journal source identity/status, expected account mapping/amounts and balance; Superadmin exposes bounded results.
- GAP-139 remains PARTIAL for provider-native chargeback automation and external acceptance. Continue from the current main branch and live gap register.


## P503 checkpoint
- Completed the Superadmin presentation for the P502 chargeback ledger integrity audit: bounded load action, issue count and flagged outbox references. This is read-only; no accounting repair is performed.
- GAP-139 remains PARTIAL. Continue with source gaps in the live register.


## P504 checkpoint
- Restored P503 Superadmin chargeback integrity panel and UI contract from verified original source blobs. This corrects the P503 tree entries that contained literal blob IDs instead of source text; P502 backend diagnostics remain unchanged.
- Post-commit verification of full UI and contract contents is required. Tests/build/browser acceptance remain owner-deferred.


## P505 checkpoint
- Added exact-record manual retry for failed evidence submissions. Retry requires the same current evidence fingerprint to resolve to the exact requested submission ID, and is gated by the backoff deadline and ten-attempt limit in both UI and service. Ambiguous outcomes are still reconciled, never resent blindly.
- GAP-102 remains PARTIAL; provider certification and runtime acceptance remain outstanding.


## P506 checkpoint
- Corrected exchange settlement state derivation to prevent premature settled status for even exchanges without a posted replacement bill, customer-due exchanges without confirmed tenders, and confirmed refunds whose replacement bill is not posted. Failed/ambiguous states remain distinct.
- GAP-211 remains PARTIAL for full COGS, disposal loss, price-difference settlement and lifecycle convergence.


## P507 checkpoint
- Added disposed-return accounting on confirmed ecommerce refunds. Original weighted issue cost is reclassified from COGS 5000 to inventory shrinkage 5400 for disposed goods; restocked goods continue to debit inventory 1200. Disposal does not increase saleable stock.
- GAP-211 remains PARTIAL for exchange replacement/price-difference settlement and complete return/POD convergence.


## P508 checkpoint
- Corrected P507 finance service and regression contract Git tree entries to point at verified original source blobs. This supersedes the initial P507 commit's file bodies, which were literal blob IDs. The intended P507 disposal accounting logic is now present as source text.
- P507 contract remains authored, not executed. GAP-211 remains PARTIAL; local finance/database/build acceptance remains deferred.


## P509 checkpoint
- Hardened cumulative return cost allocation chronology: later return cost posting is blocked while an earlier processed return for the same order/variant has no confirmed refund; prior quantity includes earlier confirmed returns even if a zero-rounded delta produced no journal; prior cost includes both restock and disposal journals.
- GAP-211 remains PARTIAL for exchange replacement/price-difference settlement and full return/POD convergence.


## P510 checkpoint
- Added amount-aware exchange settlement reconciliation: exact expected customer due/refund values are compared with confirmed tender/refund totals; pending amounts and signed variances are exposed in the receipt. Partial amounts remain pending; over-settlement and ambiguous provider outcomes require reconciliation.
- GAP-211 remains PARTIAL for broader exchange price-difference and return lifecycle convergence.


## P511 checkpoint
- Added exchange receipt journal integrity evidence: per-journal debit/credit totals, minimum line count and balance; expected posted source journals for the return, posted replacement bill and confirmed refunds are checked for missing entries. The projection is read-only.
- GAP-211 remains PARTIAL for remaining exchange price-difference and lifecycle functionality.


## P512 checkpoint
- Added inspection-gated return refund lifecycle: paid return approval records a reserved refund amount, and refund creation/dispatch is deferred until all recorded inspection lines are final and an immutable completion attestation is written. Store endpoint requires recent MFA; Superadmin includes the completion action and status.
- Migration, rollback and focused contract authored, not executed. GAP-211 remains PARTIAL; line-level return valuation, exchange price-difference settlement and complete POD lifecycle remain open.


## P513 checkpoint
- Added immutable requested return line scope/quantities. Legacy storefront request payloads default to all order lines; supported API clients may submit partial quantities. Inspection is constrained to approved scope and completion requires exact quantity for each requested line.
- Migration/rollback and source contract authored, not executed. GAP-211 remains PARTIAL; refund valuation and POD convergence remain outstanding.


## P514 checkpoint
- Added authenticated customer partial-return line selection, tenant-owned returnable-line lookup and reservation-aware remaining quantities. Closed returns continue consuming quantity; only rejected requests release it. Legacy P512 return scope is backfilled from completed inspection or conservatively full-order for uncompleted requests.
- Contract authored, not executed. GAP-211 remains PARTIAL; guest partial selection, refund valuation and POD integration remain outstanding.


## P515 checkpoint
- Added exact value-based partial return refunds using original order-line totals and BigInt milli-quantity cumulative rounding. Open concurrent requests on the same line are blocked; previous completed scopes are included in value allocation. Store review shows expected refund value and overrides cannot exceed it.
- Vitest/source contracts authored, not executed. GAP-211 remains PARTIAL; POD lifecycle convergence remains outstanding.


## P516 checkpoint
- Added POD-to-return linkage for delivery orders. A return request requires OTP-verified recipient proof, stores an immutable tenant-scoped link to exact delivery/proof/driver/timestamp, and rechecks proof identity at inspection completion. Legacy proof-backed requests are backfilled.
- Migration/rollback and source contract authored, not executed. GAP-211 remains PARTIAL; carrier/marketplace and guest return lifecycle work remains.


## P517 checkpoint
- Strengthened P516 return POD linkage with composite FKs binding the request, order, delivery, proof, driver and proof timestamp. Inspection completion rechecks exact correlation; Store Admin displays delivery/driver/time.
- GAP-211 remains PARTIAL; exchange price-difference and remaining return/marketplace lifecycle scope continue.


## P518 checkpoint
- Added rate-limited guest returnable-line lookup scoped to session user/store, optional guest return line scope, and guest storefront partial-return selector. Legacy guest requests without a line scope continue to default to full-order scope.
- Contract authored, not executed. GAP-211 remains PARTIAL for full guest lifecycle and delivery/marketplace convergence.


## P519 checkpoint
- Added reason/fulfilment-aware evidence completeness and deadline gating for commerce chargeback evidence submission. Readiness is visible in Superadmin; no external provider submission is claimed.
- GAP-139 remains PARTIAL; next phase continues provider-facing dispute evidence workflow.


## P520 checkpoint
- Added provider-facing commerce chargeback evidence submission, P212 outbound governance, payload-bound idempotency, append-only outcome history and Superadmin controls. Provider acceptance advances the dispute state; unknown outcomes remain held for reconciliation.
- GAP-139 remains PARTIAL; next phase should add provider status reconciliation for pending/unknown submissions.


## P521 checkpoint
- Added read-only provider status reconciliation for pending/unknown commerce chargeback evidence submissions with exact provider identity and P212 provider-read governance. Append-only outcomes are retained; submissions without provider references remain manual review, never blindly resent.
- GAP-139 remains PARTIAL; next phase continues chargeback provider workflow and settlement evidence convergence.


## P522 checkpoint
- Added ecommerce exchange quote API and immutable tenant-scoped quote/line/event records. Return value uses cumulative original line allocation; replacement value uses ecommerce price/tax quote. Signed difference is classified as even, customer due or customer refund. Quotes expire after 15 minutes and share advisory locks with returns.
- Migration/rollback and source contract authored, not executed. GAP-211 remains PARTIAL; settlement and replacement fulfilment are next.


## P523 checkpoint
- Added customer/guest exchange quote list, accept and cancel; quote expiry persistence; storefront line selection and price-difference review. Fixed cumulative return/exchange milli-unit arithmetic.
- GAP-211 remains PARTIAL. Next phase: exchange inspection, inventory reservation and replacement settlement execution.


## P524 checkpoint
- Added store-side exchange inspection for accepted quotes, exact per-line restock/dispose quantities, immutable completion attestation and Superadmin controls. Quote cancellation is blocked after inspection starts.
- GAP-211 remains PARTIAL. Next phase: inventory movements/COGS for exchange returns, customer due/refund settlement and replacement fulfilment.


## P525 checkpoint
- Added authenticated order-customer quote acceptance and durable settlement intents. Even exchanges settle at zero; positive difference creates payment due; negative difference creates refund due. Stale quotes expire with evidence, and acceptance is idempotent. Legacy accepted quotes are backfilled; storefront shows settlement status and quote cancellation cannot reverse a settled/in-progress settlement.
- Migration/rollback and source contract authored, not executed. GAP-211 remains PARTIAL; provider collection/refund, replacement stock and fulfilment remain outstanding.


## P526 checkpoint
- Added store-controlled replacement inventory reservations for inspected, settled exchanges. Exact quote-line coverage, explicit warehouse/location selection, tenant-scoped reservation evidence and compensation for partial failure are implemented.
- GAP-211 remains PARTIAL. Next work: settlement collection/refund execution and recovery for interrupted/compensation-required reservation batches.


## P527 checkpoint
- Added stale exchange replacement reservation recovery with a five-minute guard, inspection/settlement revalidation, stable inventory reservation discovery, missing-link repair and compensating release of partial holds.
- GAP-211 remains PARTIAL. Next work: exchange return inventory/COGS accounting and customer due/refund settlement execution.


## P528 checkpoint
- Added explicit compensation recovery for exchange replacement reservation batches, including discovery of unlinked active inventory holds and idempotent release retries. Exception state is cleared only after no active holds remain.
- GAP-211 remains PARTIAL. Next work: return inventory/COGS accounting and customer due/refund settlement execution.


## P529 checkpoint
- Added exchange inspection warehouse/location/batch provenance and tenant ownership constraints, with legacy-row compatibility and destination-bound idempotency.
- GAP-211 remains PARTIAL. Next work: actual exchange return restock movements and disposal/COGS accounting.


## P530 checkpoint
- Corrected two malformed literal newline sequences in the P529 exchange inspection service. This is a source-integrity correction, not a new functional capability. TypeScript build and regression execution remain deferred.
- GAP-211 remains PARTIAL. Next work resumes exchange inventory movement and accounting.


## P531 checkpoint
- Added durable exchange inspection inventory effects and bounded restock receipt posting via inventory service. Failed effects remain retryable; legacy missing-location rows go to manual review; disposal accounting remains a distinct pending effect.
- GAP-211 remains PARTIAL. Next work: disposal COGS/shrinkage posting and settlement execution.


## P532 checkpoint
- Added finance/MFA-protected exchange return COGS accounting for restock and disposal effects, based on original ecommerce inventory issue cost with cumulative allocation and earlier-effect chronology guard.
- GAP-211 remains PARTIAL. Next work: harden settlement collection/refund execution and replacement order fulfilment.


## P533 checkpoint
- Added authenticated Razorpay collection for exchange customer-due settlements, including durable attempts, signed return/webhook confirmation and exact identity/amount/currency checks. Unknown attempts require reconciliation before retry.
- GAP-211 remains PARTIAL. Next work: provider payment-link reconciliation, exchange refund execution and replacement fulfilment.


## P534 checkpoint
- Added exact-reference Razorpay payment-link reconciliation for exchange customer-due attempts, P212-governed provider reads, captured-payment confirmation and expired-link recovery.
- GAP-211 remains PARTIAL. Next work: customer refund settlement execution and replacement fulfilment.


## P535 checkpoint
- Added exchange customer-refund intent and Razorpay dispatch/reconciliation using original confirmed payment identity, cumulative refund guard, P212 provider governance and signed webhook confirmation.
- GAP-211 remains PARTIAL. Next work: replacement order/fulfilment convergence and guest exchange payment/refund support.


## P536 checkpoint
- Added durable replacement fulfilment and idempotent inventory issue after settlement and stock reservation, with address/line snapshots and interrupted-dispatch recovery.
- GAP-211 remains PARTIAL. Next work: carrier/POD integration and guest exchange settlement flows.


## P537 checkpoint
- Added carrier tracking assignment and carrier webhook handling for exchange replacement fulfilments, with immutable event evidence and a mandatory recipient-proof intermediate state.
- GAP-211 remains PARTIAL. Next work: proof-of-delivery and guest exchange payment/refund support.


## P538 checkpoint
- Added customer OTP and signature proof for exchange replacement delivery, with expiry, rate limits, timing-safe validation and immutable proof evidence. Valid proof completes the exchange quote.
- GAP-211 remains PARTIAL. Next work: guest exchange payment/refund and photo proof coverage.


## P539 checkpoint
- Added optional photo evidence to exchange delivery proof with strict JPEG/PNG validation, 600 KiB size limit, SHA-256 integrity verification and customer-owned private retrieval.
- GAP-211 remains PARTIAL. Next work: guest exchange settlement/proof support and final exchange lifecycle reconciliation.


## P540 checkpoint
- Added idempotent replacement-sale finance journal for exchange quotes with exact exchange credit, price difference, replacement revenue and GST composition.
- GAP-211 remains PARTIAL. Next work: automatically orchestrate COGS and replacement-sale journals and reconcile all settlement effects.


## P541 checkpoint
- Added durable ordered orchestration for exchange return COGS/disposal followed by replacement-sale journal, persisted recovery checkpoints, 15-minute processing lease, finance/MFA execution and status listing. COGS posting now accepts fulfilled exchanges.
- GAP-211 remains PARTIAL. Next work: guest exchange lifecycle support, settlement/POD reconciliation and cross-ledger completeness diagnostics.


## P542 checkpoint
- Restored the complete finance service source and P541 exchange accounting orchestrator after a source-artifact serialization defect. Added explicit source-integrity regression coverage. P541 route/migration retained.
- GAP-211 remains PARTIAL. Next work: continue guest exchange flows and full exchange settlement/accounting convergence.


## P543 checkpoint
- Added read-only exchange financial lifecycle reconciliation with bounded tenant-scoped issue listing across settlement, provider confirmations, return COGS, replacement-sale journal, delivery proof and orchestration.
- GAP-211 remains PARTIAL. Next work: guest exchange lifecycle support and actionable recovery for flagged settlement/accounting discrepancies.


## P544 checkpoint
- Added finance/MFA-protected, tenant-scoped batch processor for settled exchanges with pending COGS or missing replacement-sale journal. Processes up to 25 quotes sequentially through the recoverable orchestrator; reports per-quote results.
- GAP-211 remains PARTIAL. Next work: scheduled automation, guest exchange coverage and correction workflows for reconciliation exceptions.


## P545 checkpoint
- Added exchange accounting background worker with active-tenant service-user membership scoping, bounded poll/batch, one-shot mode, graceful shutdown and package command. Runbook documents configuration/monitoring/acceptance.
- GAP-211 remains PARTIAL. Next work: guest exchange lifecycle, provider evidence convergence and reconciliation remediation.


## P546 checkpoint
- Added durable retry/backoff and dead-letter governance for exchange accounting worker. Eight failures dead-letter; due-only retries use capped exponential backoff; finance/MFA manual retry is available after review.
- GAP-211 remains PARTIAL. Next work: remaining guest exchange support and operational reconciliation exception workflows.


## P547 checkpoint
- Added guest-checkout-session scoped exchange payment-session creation/reconciliation and OTP/signature/photo proof for replacement delivery. Guest identity is derived from the verified tenant/store token.
- GAP-211 remains PARTIAL. Next work: guest exchange refund visibility/recovery and full exchange settlement/accounting reconciliation.


## P548 checkpoint
- Added guest exchange settlement/payment/refund status endpoint and corrected missing explicit imports for quote operations in storefront routes. Data is resolved against the verified guest session.
- GAP-211 remains PARTIAL. Next work: guest exchange refunds/reconciliation and remaining lifecycle consistency gaps.


## P549 checkpoint
- Added tenant-scoped exchange refund worker for refund_due/refund_pending records, provider lookup-before-redispatch, explicit refund opt-in, service-user membership, conservative polling/cooldown and bounded batches. Failed/manual-review records are excluded.
- GAP-211 remains PARTIAL. Next work: exchange settlement/ledger evidence completeness and exception resolution.


## P550 checkpoint
- Added exchange customer-due payment reconciliation worker for stale requesting/unknown/ready payment-link attempts. Uses existing exact-reference P212-governed provider read, bounded polling/batch, tenant service identity and cooldown.
- GAP-211 remains PARTIAL. Next work: cross-check exchange provider callbacks, refund/payment status convergence and lifecycle completeness.


## P551 checkpoint
- Added carrier booking for exchange replacement fulfilments using existing provider adapter with idempotency, lookup recovery and tracking evidence. Store endpoint is MFA/permission gated; carrier webhook and customer POD proof remain authoritative for delivery completion.
- GAP-211 remains PARTIAL. Next work: carrier tracking reconciliation worker and final exchange settlement/POD/accounting convergence.


## P552 checkpoint
- Added exchange-only carrier tracking poller with durable due schedule, immutable event ingestion, five-minute success reschedule, capped exponential failure backoff and disablement after twelve consecutive failures.
- GAP-211 remains PARTIAL. Next work: complete exchange carrier/POD/accounting reconciliation and continue other Section F open gaps.


## P553 checkpoint
- Added exchange carrier booking recovery worker with provider lookup-before-retry, stable idempotency, durable due-time scheduling, capped backoff and manual-review stop after eight attempts/definitive rejection.
- GAP-211 remains PARTIAL. Next work: reconcile carrier shipment, tracking, customer POD, fulfilment and accounting completion states.


## P554 checkpoint
- Added tenant-scoped SKIP LOCKED claims, two-minute worker leases, expired-lease reclaim, attempt-on-claim accounting and lease-owner-fenced completion/failure updates to the exchange carrier tracking poller.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/concurrency, TypeScript/build, carrier sandbox/webhook and production acceptance remain owner-deferred.
- Next phase: P555. Continue from current main without replaying earlier phases.


## P555 checkpoint
- Added Store Admin exchange operations workbench for return inspection/restock/disposal, inspection completion, replacement fulfilment, inventory issue, carrier booking and tracking assignment. Fulfilment API returns carrier/tracking details.
- GAP-211 remains PARTIAL. Next work: carrier booking/tracking exception visibility, guest/provider acceptance and remaining Section F gaps.


## P556 checkpoint
- Restored full leased exchange carrier tracking worker source after correcting a hash-only file-content issue from P554. Added source contract assertions for source length, imports, runOnce, leased claims and hash-only corruption detection.
- GAP-211 remains PARTIAL. Contract authored but not executed; migration/rollback, PostgreSQL/RLS/multi-worker concurrency, TypeScript/build and carrier sandbox acceptance remain owner-deferred.
- Next phase: P557. Continue from current main without replaying earlier phases.


## P557 checkpoint
- Completed exchange fulfilment detail response metadata for carrier code, tracking code and dispatched timestamp consumed by Store Admin. Source contract added; no accounting/stock mutation.
- GAP-211 remains PARTIAL. Next work: carrier/POD/accounting exception monitoring and remaining Section F gap closure.


## P558 checkpoint
- Added authenticated and guest exchange fulfilment status visibility for carrier/tracking, delivery state, inventory issue counts and POD verification summary, with tenant/order/quote/customer ownership checks.
- GAP-211 remains PARTIAL. Next work: reconcile carrier events, proof and finance completion; continue remaining Section F gaps.


## P559 checkpoint
- Added explicit operator reconciliation for uncertain/manual-review exchange carrier shipments, with tenant/store/quote correlation, provider lookup identity validation, recent MFA and commerce order-management authorization. Store Admin displays shipment identity/status and the recovery action.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/concurrency, TypeScript/build, carrier sandbox/webhook and browser acceptance remain owner-deferred.
- Next phase: P560. Continue from current main without replaying earlier phases.


## P560 checkpoint
- Added tenant-scoped SKIP LOCKED claims, two-minute recovery leases, expired-lease reclaim and lease-owner-fenced completion/failure updates to the exchange carrier booking recovery worker. Existing provider lookup/idempotency/backoff/manual-review logic remains intact.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/multi-worker concurrency, TypeScript/build, carrier sandbox/webhook and production acceptance remain owner-deferred.
- Next phase: P561. Continue from current main without replaying earlier phases.


## P561 checkpoint
- Added Store Admin Accounting visibility for exchange lifecycle discrepancies and orchestration state, bounded process-due execution, dead-letter metadata and manual retry through existing finance/MFA controls. Reconciliation distinguishes dead-lettered orchestration.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, API, PostgreSQL/RLS, finance workflow and browser acceptance remain owner-deferred.
- Next phase: P562. Continue from current main without replaying earlier phases.


## P562 checkpoint
- Extended exchange lifecycle reconciliation to flag incomplete replacement stock issue, missing carrier tracking, carrier booking manual-review states, fulfilled-but-not-delivered mismatches and delivered-without-verified-proof. Output includes carrier/provider identity, tracking, line issue counts and proof timestamp; Store Admin displays the diagnostics.
- GAP-211 remains PARTIAL. Contract authored but not executed; SQL plan, PostgreSQL/RLS, API, TypeScript/build, finance and browser acceptance remain owner-deferred.
- Next phase: P563. Continue from current main without replaying earlier phases.


## P563 checkpoint
- Restored customer exchange fulfilment status service and added authenticated customer status route while preserving guest route. Customer Mobile now displays exchange replacement fulfilment, carrier/tracking, inventory issue counts and POD verification for regular and marketplace child orders.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, API, PostgreSQL/RLS and mobile browser/device acceptance remain owner-deferred.
- Next phase: P564. Continue from current main without replaying earlier phases.


## P564 checkpoint
- Added authenticated customer exchange settlement-status route and Customer Mobile display of settlement type/amount/status, latest payment attempt/expiry and refund status/confirmation for regular and marketplace child orders. Guest route remains supported.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, authenticated/guest API, PostgreSQL/RLS and mobile browser/device acceptance remain owner-deferred.
- Next phase: P565. Continue from current main without replaying earlier phases.


## P565 checkpoint
- Added Customer Mobile Pay exchange difference action for payment_due and Check exchange payment for pending/unknown states, for authenticated and guest orders and marketplace child orders. Checkout URL is HTTPS validated before opening; reconciliation reuses provider-read APIs.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, Razorpay sandbox, deep-link/return, API and mobile device acceptance remain owner-deferred.
- Next phase: P566. Continue from current main without replaying earlier phases.


## P566 checkpoint
- Added Customer Mobile accept/decline controls for quoted exchange offers with expiry display and refreshed state, supporting authenticated/guest and marketplace child orders.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, authenticated/guest API, expiry/race and mobile device acceptance remain owner-deferred.
- Next phase: P567. Continue from current main without replaying earlier phases.


## P567 checkpoint
- Added Customer Mobile exchange quote request builder for completed/paid orders with return-line/quantity and replacement variant/quantity selection, reason and idempotent authenticated/guest quote submission. Order details now expose line IDs/variant IDs and refresh to show the new quote.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, authenticated/guest API, inventory reservation concurrency and mobile device acceptance remain owner-deferred.
- Next phase: P568. Continue from current main without replaying earlier phases.


## P568 checkpoint
- Extended Customer Mobile exchange request builder to multiple return lines and replacement variants with per-line quantities, one reason and idempotent authenticated/guest submission.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, API, multi-line reservation concurrency and mobile device acceptance remain owner-deferred.
- Next phase: P569. Continue from current main without replaying earlier phases.


## P569 checkpoint
- Customer Mobile exchange request builder now loads server-computed returnable lines, hides exhausted lines and bounds selected quantities to remaining amounts after prior returns/active exchanges. Multi-line requests remain supported.
- GAP-211 remains PARTIAL. Contract authored but not executed; TypeScript/build, authenticated/guest API, concurrent reservation and mobile device acceptance remain owner-deferred.
- Next phase: P570. Continue from current main without replaying earlier phases.


## P570 checkpoint
- Added durable Customer Mobile exchange quote idempotency. Key is persisted before submission, scoped to tenant/store/order/guest mode and the full multi-line draft, reused for unchanged drafts after ambiguous failures, and cleared only after successful response.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo build, device SecureStore/network-interruption and authenticated/guest API acceptance remain deferred.
- Next phase: P571. Continue from current main without replaying earlier phases.


## P571 checkpoint
- Customer Mobile persists the full exchange draft with its idempotency key and restores it when reopening the matching order under the same tenant/store and guest/authenticated context. Safe retry retains the original key; success clears the draft.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo/device/app-kill/API acceptance remains deferred.
- Next phase: P572. Continue from current main without replaying earlier phases.


## P572 checkpoint
- Customer Mobile now checks server-loaded quotes against a saved exchange draft before restoration. A matching quote (same reason and full return/replacement line/quantity sets) clears the stale draft/key and directs the customer to the existing quote.
- GAP-211 remains PARTIAL. Contract authored but not executed; Expo/device/authenticated/guest recovery acceptance remains deferred.
- Next phase: P573. Continue from current main without replaying earlier phases.


## P573 checkpoint
- Restored exchange drafts are reconciled against fresh server remaining quantities. Exhausted lines are removed, quantities are clamped, and fully ineligible drafts are cleared. Failed reads preserve the draft.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo/device/concurrency/API acceptance remains deferred.
- Next phase: P574. Continue from current main without replaying earlier phases.


## P574 checkpoint
- Customer Mobile exchange quote cards now show returned/replacement line identities and quantities, returned and replacement monetary values, signed difference and settlement type. Existing expiry, decision, settlement and fulfilment controls remain.
- GAP-211 remains PARTIAL. Contract authored but not executed; Expo/device/currency/API acceptance remains deferred.
- Next phase: P575. Continue from current main without replaying earlier phases.


## P575 checkpoint
- Enriched exchange quote returned-line history with tenant-correlated product name, SKU and order line number; Customer Mobile displays readable product identity with UUID fallback.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/API/Expo/device acceptance remains deferred.
- Next phase: P576. Continue from current main without replaying earlier phases.


## P576 checkpoint
- Exchange drafts are stored independently by tenant, store, order and guest/authenticated mode. Submit, restore and cleanup use the scoped key; matching prior single-key drafts migrate without losing their idempotency key.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo/SecureStore/multi-order and guest/authenticated acceptance remain deferred.
- Next phase: P577. Continue from current main without replaying earlier phases.


## P577 checkpoint
- Completed per-order exchange draft storage integration across submit, restore and cleanup, including migration of matching legacy drafts without losing the original idempotency key. P577 corrects incomplete source wiring in P576.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo/SecureStore/multi-order and guest/authenticated acceptance remain deferred.
- Next phase: P578. Continue from current main without replaying earlier phases.


## P578 checkpoint
- Customer Mobile now supports selected return lines and per-line quantities for completed paid orders. Remaining quantities are server-derived; only selected scope is submitted through authenticated/guest APIs. In-progress order cancellation remains supported.
- GAP-211 remains PARTIAL. Contract authored but not executed; Expo/device/API/concurrency acceptance remains deferred.
- Next phase: P579. Continue from current main without replaying earlier phases.


## P579 checkpoint
- Customer Mobile cancellation/return requests now persist complete request body and scoped idempotency key before network submission; unchanged retries reuse it, success clears the scoped record. Applies to selected return-line requests and cancellation requests for eligible in-progress orders.
- GAP-211 remains PARTIAL. Contract authored but not executed; Expo/SecureStore/API/concurrency acceptance remains deferred.
- Next phase: P580. Continue from current main without replaying earlier phases.


## P580 checkpoint
- Customer Mobile now loads and displays cancellation/return request history for authenticated and guest orders, including request state, reason, selected line quantities, store resolution and refund state. Returned line records include product name/SKU/line number.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/API/Expo/device acceptance remains deferred.
- Next phase: P581. Continue from current main without replaying earlier phases.


## P581 checkpoint
- Added indexed SecureStore cleanup for all per-order exchange and return/cancellation drafts. Records are registered on save/restore, unregistered on completion/stale cleanup and all remaining indexed keys are deleted during logout.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo/SecureStore/shared-device logout acceptance remains deferred.
- Next phase: P582. Continue from current main without replaying earlier phases.


## P582 checkpoint
- Successful selected return submission now refreshes the order list and reopens the same order detail to show new request history and updated returnable quantities. In-progress cancellation navigation remains intact.
- GAP-211 remains PARTIAL. Contract authored but not executed; Expo/API/device acceptance remains deferred.
- Next phase: P583. Continue from current main without replaying earlier phases.


## P583 checkpoint
- Customer Mobile now distinguishes a successful empty return/cancellation history from an API failure. Failed authenticated/guest reads show an unavailable/retry state instead of a false empty result.
- GAP-211 remains PARTIAL. Contract authored but not executed; Expo/API/device acceptance remains deferred.
- Next phase: P584. Continue from current main without replaying earlier phases.


## P584 checkpoint
- Customer return history API and mobile view now include provider refund reference, confirmation timestamp and tenant-correlated refund event timeline, alongside amount/method/status.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/API/provider/Expo/device acceptance remains deferred.
- Next phase: P585. Continue from current main without replaying earlier phases.


## P585 checkpoint
- Added finance/MFA-gated remediation for exchange settlement exceptions: reconcile customer-due provider payment links and dispatch/reconcile customer-refund outcomes. Store Admin displays eligible actions and confirms before a possible new refund dispatch.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/build/finance/Razorpay sandbox/browser acceptance remains deferred.
- Next phase: P586. Continue from current main without replaying earlier phases.


## P586 checkpoint
- Exchange refund reconciliation now checks exact settlement amount, provider refund reference, confirmed timestamp, immutable confirmation event and original payment identity. Store Admin exposes refund evidence and attempt/error diagnostics. Diagnostic is read-only; finance remediation remains separately MFA-gated.
- GAP-211 remains PARTIAL. Contract authored but not executed; PostgreSQL/RLS/build/finance/Razorpay/browser acceptance remains deferred.
- Next phase: P587. Continue from current main without replaying earlier phases.


## P587 checkpoint
- Added customer-due exchange payment evidence checks for exact amount/currency, provider reference, payment-link identity, payload hash and immutable payment-confirmed event. Store Admin shows the provider evidence fields and issues.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS/query plan, build, finance and Razorpay sandbox acceptance remain deferred.
- Next phase: P588. Continue from current main without replaying earlier phases.


## P588 checkpoint
- Added serialized provider payment-reference consumption and one-confirmed-attempt-per-settlement guard; DB partial unique indexes enforce both invariants. Migration preflights historical duplicates and fails safely for manual review.
- GAP-211 remains PARTIAL. Contract authored, not executed; migration, PostgreSQL concurrency, API/build/browser and Razorpay sandbox acceptance remain deferred.
- Next phase: P589. Continue from current main without replaying earlier phases.


## P589 checkpoint
- Added stale/expired exchange payment attempt diagnostics: requesting/unknown older than 15 minutes and ready links past expiry are flagged; Store Admin displays latest attempt state, expiry and error. No automatic reissue occurs.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/query plan, API/build/browser and Razorpay sandbox acceptance remain deferred.
- Next phase: P590. Continue from current main without replaying earlier phases.


## P590 checkpoint
- Added diagnostics for historical duplicate confirmed provider payment references and multiple confirmed payment attempts within a settlement. Store Admin displays counts; no data is changed automatically.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/query plan, finance, build/browser and Razorpay acceptance remain deferred.
- Next phase: P597. Continue from current main without replaying earlier phases.


## P591 checkpoint
- Added tenant-scoped provider refund reference uniqueness using advisory-lock serialization and a partial unique index. Migration preflights historical duplicate references without rewriting them.
- GAP-211 remains PARTIAL. Contract authored, not executed; migration/rollback, PostgreSQL concurrency, finance and Razorpay sandbox acceptance remain deferred.
- Next phase: P598. Continue from current main without replaying earlier phases.


## P592 checkpoint
- Strengthened exchange refund evidence integrity: confirmed refunds must match settlement amount/currency and a matching immutable confirmation event's provider reference and payload hash, with original payment correlation retained.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, finance, build/browser and Razorpay sandbox acceptance remain deferred.
- Next phase: P593. Continue from current main without replaying earlier phases.


## P593 checkpoint
- Added stale exchange refund attempt diagnostics for pending-dispatch/submitted/outcome-unknown records older than 15 minutes, with last update and confirmation timestamps surfaced in Store Admin. No automatic redispatch.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/query plan, build/browser, finance and Razorpay sandbox acceptance remain deferred.
- Next phase: P594. Continue from current main without replaying earlier phases.


## P594 checkpoint
- Added tenant-scoped expiring dispatch leases to exchange refund execution, with owner-token release in finally; background worker skips active leases. This prevents concurrent worker/API dispatch attempts for the same settlement while the lease is active.
- GAP-211 remains PARTIAL. Contract authored, not executed; migration/RLS, multi-worker concurrency, API/build/browser and Razorpay sandbox acceptance remain deferred.
- Next phase: P595. Continue from current main without replaying earlier phases.


## P595 checkpoint
- Added durable exchange refund retry schedule, capped exponential backoff, a ten-attempt ceiling that moves work to manual review, worker due-time filtering and Store Admin retry timestamps.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL migration/RLS, worker concurrency, build/browser, finance and Razorpay acceptance remain deferred.
- Next phase: P596. Continue from current main without replaying earlier phases.


## P596 checkpoint
- Added finance/MFA-gated manual-review reopen for exchange refunds, immutable review evidence with prior dispatch count, and reset to outcome_unknown to force provider reconciliation before any new dispatch. Added missing finance wrappers and fixed malformed dispatch-attempt SQL quoting.
- GAP-211 remains PARTIAL. Contract authored, not executed; migration/RLS, TypeScript/build, browser, finance and Razorpay sandbox acceptance remain deferred.
- Next phase: P597. Continue from current main without replaying earlier phases.


## P597 checkpoint
- Added read-only exchange refund review audit visibility: review count, latest actor/time/note and prior dispatch attempts are returned by finance reconciliation and shown in Store Admin.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS/query plan, build/browser, finance and provider acceptance remain deferred.
- Next phase: P598. Continue from current main without replaying earlier phases.


## P598 checkpoint
- Added tenant-scoped expiring reconciliation leases to refund-dispute evidence provider lookups. A row-locked claim prevents concurrent operator/worker lookups for the same submission; lease ownership is required for reconciliation outcome updates.
- Leases are released after successful reconciliation and provider lookup failure, and expire after two minutes if a process exits unexpectedly. The stale queue excludes active leases.
- GAP-102 remains PARTIAL. Contract authored, not executed; migration/RLS, multi-worker concurrency, provider sandbox, API/build/browser acceptance remain deferred.
- Next phase: P601. Continue from current main without replaying earlier phases.


## P599 checkpoint
- Added bounded latest-ten immutable exchange refund review event history to finance reconciliation and Store Admin, with action, reviewer, timestamp, note and prior dispatch attempts.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS/query-plan, TypeScript/build and browser acceptance remain deferred.
- Next phase: P600. Continue from current main without replaying earlier phases.


## P600 checkpoint
- Authenticated and guest exchange settlement status now returns provider payment/refund references, confirmation timestamps, refund dispatch diagnostics and immutable event timelines; Customer Mobile renders them.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS/API/Expo/device and Razorpay sandbox acceptance remain deferred.
- Next phase: P601. Continue from current main without replaying earlier phases.




## P601 checkpoint
- Replaced direct exchange-refund manual-review reopening with an immutable maker-checker request/decision lifecycle. Requesters cannot approve their own requests; independent finance review requires recent MFA.
- Approval revalidates that refund and settlement remain in manual_review and that dispatch-attempt count is unchanged before returning the refund to outcome_unknown for provider reconciliation. Store Admin lists pending requests and provides approve/reject actions.
- GAP-211 remains PARTIAL. Contract authored, not executed; migration/RLS, API/build/browser, finance and Razorpay sandbox acceptance remain deferred.
- Next phase: P602. Continue from current main without replaying earlier phases.


## P602 checkpoint
- Added a bounded latest-ten maker-checker history API for exchange refund reopen requests. Store Admin now displays requester, request note, prior dispatch attempts, decision, reviewer, decision time and reviewer note, including rejected and still-pending requests.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS/query plan, TypeScript/build, browser, finance and Razorpay sandbox acceptance remain deferred.
- Next phase: P603. Continue from current main without replaying earlier phases.


## P603 checkpoint
- Completed the shared authenticated/guest exchange settlement-status projection for Customer Mobile evidence: payment/refund provider references, confirmation timestamps, refund dispatch diagnostics and immutable payment/refund event timelines.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, API/build, Expo/device and Razorpay sandbox acceptance remain deferred.
- Next phase: P604. Continue from current main without replaying earlier phases.


## P604 checkpoint
- Provider dispute webhook synchronization now records out-of-order snapshots as immutable provider events without changing current dispute status, evidence deadline or latest-provider-event timestamp. Stale snapshots do not enqueue chargeback journals, customer notifications, marketplace dispute synchronization or seller-transfer recovery.
- GAP-139 remains PARTIAL. Contract authored, not executed; provider event ordering, PostgreSQL concurrency, webhook integration, build and Razorpay/provider acceptance remain deferred.
- Next phase: P605. Continue from current main without replaying earlier phases.


## P605 checkpoint
- Bounded authenticated/guest exchange payment/refund event timelines to the latest 20 entries, retaining total counts and showing customers when the displayed timeline is truncated.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, API/build, Expo/device and Razorpay sandbox acceptance remain deferred.
- Next phase: P606. Continue from current main without replaying earlier phases.


## P606 checkpoint
- Aged ambiguous refund-dispute evidence submissions without a provider submission reference now remain visible in the tenant reconciliation queue as manual-reference-review items. Batch reconciliation skips them rather than issuing a futile provider lookup and reports their count separately.
- GAP-102 remains PARTIAL. Contract authored, not executed; provider support/reference remediation, PostgreSQL/RLS, multi-worker, provider sandbox, build and browser acceptance remain deferred.
- Next phase: P607. Continue from current main without replaying earlier phases.


## P607 checkpoint
- Added a maker-checker workflow to recover missing provider evidence submission references. Operators submit the provider submission ID with HTTPS support/dashboard evidence; a different reviewer with recent MFA approves or rejects. Approval revalidates the source submission and lease state, attaches the reference, and leaves the record outcome_unknown for provider status lookup. It does not claim provider acceptance.
- GAP-102 remains PARTIAL. Contract authored, not executed; migration/RLS, API/build/browser, multi-worker and provider sandbox acceptance remain deferred.
- Next phase: P608. Continue from current main without replaying earlier phases.


## P608 checkpoint
- Chargeback ledger posting outbox now uses durable processing claims and two-minute worker leases. Due-time and lease expiry are rechecked under row lock; expired claims can be recovered after worker crashes. Success clears the lease; failures clear the lease and preserve capped backoff/dead-letter policy.
- GAP-139 remains PARTIAL. Contract authored, not executed; migration/RLS, concurrent workers, finance, build and provider acceptance remain deferred.
- Next phase: P609. Continue from current main without replaying earlier phases.


## P609 checkpoint
- Chargeback outbox dependency-blocked terminal postings now release their worker lease and defer for 30 seconds without consuming a posting attempt. The retry budget remains reserved for actual journal-posting failures or abandoned worker claims.
- GAP-139 remains PARTIAL. Contract authored, not executed; PostgreSQL, concurrent worker, finance and provider acceptance remain deferred.
- Next phase: P610. Continue from current main without replaying earlier phases.


## P610 checkpoint
- Extended the chargeback posting integrity audit to correlate terminal outbox entries with reserve postings, detect missing/unposted reserves, amount/currency drift and contradictory won/lost terminal outcomes.
- Audit remains read-only. GAP-139 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, finance, API/UI, build and provider acceptance remain deferred.
- Next phase: P611. Continue from current main without replaying earlier phases.


## P611 checkpoint
- Extended the chargeback finance integrity audit to start from provider dispute records, finding missing or unposted expected terminal journals and terminal financial outcomes inconsistent with provider dispute status.
- Findings are exposed through the existing tenant-scoped finance integrity endpoint. Audit remains read-only. GAP-139 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, finance, API/UI, build and provider acceptance remain deferred.
- Next phase: P612. Continue from current main without replaying earlier phases.


## P612 checkpoint
- Superadmin chargeback integrity findings now display dispute IDs when no outbox ID exists, label identifier types and use stable keys. P611 contract escaping corrected and route/UI integration assertions added.
- GAP-139 remains PARTIAL. Contract authored, not executed; browser, TypeScript/build, API, PostgreSQL/RLS and finance acceptance remain deferred.
- Next phase: P613. Continue from current main without replaying earlier phases.


## P613 checkpoint
- Added a dedicated active-tenant commerce chargeback posting worker with bounded polling/batch settings, one-shot mode, graceful shutdown, per-tenant error isolation, package commands and runbook. It delegates to the existing lease-fenced posting service; provider webhooks remain authoritative for dispute outcomes.
- GAP-139 remains PARTIAL. Contract authored, not executed; worker runtime, PostgreSQL/RLS, multi-worker, finance and provider acceptance remain deferred.
- Next phase: P614. Continue from current main without replaying earlier phases.


## P614 checkpoint
- Added durable lease-token fencing to commerce order-dispute evidence provider reconciliation, shared by manual and scheduled operations. Persisted reconcile attempts/timestamps/errors and capped backoff; automatic polling stops after ten attempts while manual review remains available.
- GAP-139 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, multi-worker, provider sandbox, API/build/browser and finance acceptance remain deferred.
- Next phase: P615. Continue from current main without replaying earlier phases.


## P615 checkpoint
- Manual retry of dead-lettered commerce chargeback postings now requires a finance reason and records an immutable tenant-scoped retry event atomically with requeue. Superadmin queue displays retry count and latest review evidence.
- GAP-139 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, finance, provider sandbox, API/build/browser and runtime acceptance remain deferred.
- Next phase: P616. Continue from current main without replaying earlier phases.


## P616 checkpoint
- Added scheduled provider polling for active commerce order disputes through existing provider-read governance and canonical `syncCommerceOrderDisputeWebhook`. Tenant-scoped claims use `FOR UPDATE SKIP LOCKED` and expiring lease tokens; retries use capped backoff.
- Added migration/rollback, worker command, runbook and source contract. Migration must be applied before enabling the worker. Provider sandbox, PostgreSQL/RLS, concurrency, TypeScript/build and browser validation remain owner-deferred.
- Latest completed phase: P616. Next phase: P617. Section F remains in progress; no global gap status/count changed.


## P617 checkpoint
- Store dispute list/detail APIs and Superadmin dispute review now expose last/next provider poll, retry count, current lease expiry and last polling error. This is operational visibility only; it does not trigger or bypass provider polling.
- Added focused source contract. Local TypeScript/build, API/browser and migration-backed runtime acceptance remain owner-deferred. Latest phase P617; next P618.


## P618 checkpoint
- Hardened P616 polling configuration to require HTTPS consistently with the provider-operation audit boundary. Corrected Superadmin polling diagnostic fallback expressions to match the panel's one-argument formatter.
- Strengthened the source-level guard in the P616 contract. No GAP status changes. Latest phase P618; next P619. Validation remains owner-deferred.


## P619 checkpoint
- Corrected the polling claim CTE to apply the bounded LIMIT before PostgreSQL's row-lock clause, and replaced interval string casts with numeric interval arithmetic for lease/backoff timestamps. Strengthened the P616 worker source contract.
- Latest phase P619; next P620. No GAP status changes. Database and worker execution remain owner-deferred.


## P620 checkpoint
- Provider polling now rejects optional provider-returned dispute/payment identity, amount or currency fields when they contradict the stored commerce dispute before applying the status snapshot. Fields remain optional for adapters that return status-only snapshots; canonical stored payment identity is still passed to the synchronizer.
- Latest phase P620; next P621. No GAP status changes; provider contract compatibility and sandbox acceptance remain owner-deferred.


## P621 checkpoint
- Provider poller now enforces a 64 KiB response limit while streaming the response body, including when Content-Length is absent or inaccurate, preventing unbounded response buffering.
- Latest phase P621; next P622. No GAP status changes. Provider integration and runtime validation remain owner-deferred.


## P622 checkpoint
- Added bounded ±20% jitter to exponential provider poll retry delays, retaining the six-hour ceiling and minimum poll interval to reduce synchronized retry bursts across disputes and tenants.
- Latest phase P622; next P623. No GAP status changes; worker/runtime validation remains owner-deferred.


## P623 checkpoint
- Tightened provider adapter configuration parsing: reject blank or CR/LF-bearing API tokens and URLs containing embedded credentials, query strings or fragments; retain HTTPS-only transport.
- Latest phase P623; next P624. No GAP status changes; provider config/runtime acceptance remains owner-deferred.


## P624 checkpoint
- Provider adapter map keys are now validated against the same lowercase provider-code grammar enforced by the provider-operation governance layer, so invalid codes fail at startup rather than entering repeated poll failures.
- Latest phase P624; next P625. No GAP status changes; provider configuration validation remains owner-deferred.


## P625 checkpoint
- Provider snapshot event timestamps are now rejected when more than five minutes in the future, preventing skewed/faulty provider clocks from advancing the dispute event watermark and making legitimate later events appear stale.
- Latest phase P625; next P626. No GAP status changes; provider clock-skew behavior and runtime validation remain owner-deferred.


## P626 checkpoint
- Reconciled adapter validation in the actual worker source with the P623/P624 source-contract intent: provider codes must match the governance grammar, API tokens must be nonblank and CR/LF-free, and base URLs must be HTTPS without embedded credentials, query strings or fragments. The contract now asserts these exact guards.
- Latest phase P626; next P627. No GAP status changes. Provider deployment/runtime acceptance remains owner-deferred.


## P627 checkpoint
- Provider event identifiers are now required to be nonblank and no longer than the database's 180-character column limit before the worker attempts canonical event insertion. This converts malformed provider payloads into bounded retry diagnostics rather than repeatable database constraint failures.
- Latest phase P627; next P628. No GAP status changes; provider contract acceptance remains owner-deferred.


## P643 checkpoint
- Added a focused regression contract for the P642 correction: it asserts the worker source uses real CR/LF character classes, a digit-aware 18-digit minor-unit amount pattern, and explicit timezone-offset patterns for both event and evidence timestamps.
- Contract authored, not executed. TypeScript/build, PostgreSQL/RLS, provider sandbox and worker runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P643. Next phase: P644.

## P644 checkpoint
- Tightened optional provider currency validation: the supplied currency must itself be exactly three uppercase ASCII letters before it is compared with the persisted dispute currency. Lowercase or mixed-case provider values now fail closed instead of being silently normalized into an accepted value.
- Added a focused source contract for canonical uppercase format and retained case-normalized comparison against the stored currency.
- Contract authored, not executed. Provider adapter compatibility, test/build, PostgreSQL/RLS and runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P644. Next phase: P645.


## P645 checkpoint
- Provider event identifiers now reject all ASCII C0, DEL and C1 control characters, not only CR/LF, while retaining nonblank, trimmed and 180-character persistence constraints.
- Updated the P643 regression contract and added a focused control-character source contract. Contracts authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P645. Next phase: P646.

## P646 checkpoint
- Provider minor-unit amounts supplied as JSON numbers must now be JavaScript safe integers before decimal-string format and persisted-amount identity checks. This prevents already-rounded unsafe numeric values from being treated as trustworthy provider amounts.
- Added a focused source contract. Contract authored, not executed; provider adapter compatibility, local tests/build, PostgreSQL/RLS and runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P646. Next phase: P647.


## P647 checkpoint
- The provider snapshot reader now cancels response bodies immediately when Content-Length is malformed/negative or declares a payload above the 64 KiB limit.
- Added a focused source contract. Contract authored, not executed; provider runtime and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P647. Next phase: P648.

## P648 checkpoint
- Non-successful provider HTTP responses now have their response bodies cancelled before the bounded HTTP error is raised, avoiding unnecessary response-stream retention.
- Added a focused source contract. Contract authored, not executed; provider/runtime acceptance remains owner-deferred. No GAP status promotion.
- Latest completed phase: P648. Next phase: P649.

## P649 checkpoint
- Provider responses with unsupported media types now have their bodies cancelled before the content-type validation error is raised.
- Added a focused source contract. Contract authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P649. Next phase: P650.

## P650 checkpoint
- The bounded provider response reader now releases its stream lock in a finally block, including read failures and oversized streamed bodies.
- Added a focused source contract. Contract authored, not executed; local runtime/build and provider acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P650. Next phase: P651.


## P651 checkpoint
- Added a consolidated transport-boundary regression contract covering HTTPS-only adapter URLs, redirect rejection, bearer authentication, provider operation correlation and bounded request timeout.
- Contract authored, not executed. Provider sandbox, worker runtime and local test/build acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P651. Next phase: P652.

## P652 checkpoint
- Added a consolidated provider snapshot integrity contract covering dispute/payment identity, amount/currency comparison, supported status allowlist and event timestamp future-skew protection before canonical synchronization.
- Contract authored, not executed. Provider compatibility, PostgreSQL/RLS, worker runtime and local test/build acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P652. Next phase: P653.


## P653 checkpoint
- Centralized provider response-body cancellation in a best-effort helper. Cancellation failures no longer replace the primary content-length, size or media-type validation error.
- Added a focused source contract. Contract authored, not executed; local runtime/provider acceptance remains owner-deferred. No GAP status promotion.
- Latest completed phase: P653. Next phase: P654.

## P654 checkpoint
- The bounded response reader now attempts to cancel the stream after read failures and oversized-body errors, then always releases the reader lock.
- Added a focused source contract. Contract authored, not executed; runtime and local test/build acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P654. Next phase: P655.

## P655 checkpoint
- Content-Length now must use decimal digit syntax and parse as a safe integer before size comparisons. Whitespace, signs and exponent notation are rejected at the provider boundary.
- Added a focused source contract. Contract authored, not executed; provider compatibility and local runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P655. Next phase: P656.


## P656 checkpoint
- Replaced permissive timezone-suffix/date parsing checks with a strict RFC3339-shaped provider timestamp validator for occurredAt and evidenceDueAt. Calendar/time components and explicit offsets are checked before Date.parse; event future-skew remains enforced.
- Added a focused source contract. Contract authored, not executed; provider compatibility and local test/build/runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P656. Next phase: P657.

## P657 checkpoint
- Corrected calendar validation to use Gregorian leap-year rules directly and reject year zero, avoiding Date.UTC's special coercion of years 0–99.
- Added a focused source contract. Contract authored, not executed; timestamp provider compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P657. Next phase: P658.

## P658 checkpoint
- Provider event identifiers now reject Unicode line separator U+2028 and paragraph separator U+2029 in addition to C0, DEL and C1 controls, preventing multiline log/diagnostic ambiguity.
- Added a focused source contract. Contract authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P658. Next phase: P659.

## P659 checkpoint
- Provider dispute endpoint construction now resolves the dispute path relative to the configured adapter base URL, preserving provider API path prefixes such as /v1 instead of resetting to the host root.
- Added a focused source contract. Contract authored, not executed; adapter URL compatibility and provider sandbox acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P659. Next phase: P660.

## P660 checkpoint
- Extracted provider dispute endpoint construction into a single helper that consistently preserves the configured base path and URL-encodes the dispute identifier.
- Added a focused source contract. Contract authored, not executed; provider sandbox and local test/build/runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P660. Next phase: P661.


## P661 checkpoint
- Provider dispute event payload hashes now use an explicit canonical projection of consumed snapshot fields, normalizing amount/currency representation and omitting unconsumed provider extension fields. Equivalent snapshots no longer hash differently solely because of JSON property order or irrelevant extensions.
- Added a focused source contract. Contract authored, not executed; provider event compatibility and local runtime acceptance remain owner-deferred. No GAP status promotion.
- Latest completed phase: P661. Next phase: P662.

## P662 checkpoint
- Malformed provider JSON now produces the stable diagnostic provider_snapshot_json_invalid rather than exposing parser-specific messages in retry/log output.
- Added a focused source contract. Contract authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P662. Next phase: P663.

## P663 checkpoint
- Added a field-coverage contract for canonical event hashing, asserting that every consumed provider snapshot field participates in the stable hash projection.
- Contract authored, not executed. No GAP status promotion; local validation remains owner-deferred.
- Latest completed phase: P663. Next phase: P664.

## P664 checkpoint
- Added a regression contract ensuring unconsumed provider extension fields cannot enter the canonical event hash projection and cause false idempotency conflicts.
- Contract authored, not executed. No GAP status promotion; local validation remains owner-deferred.
- Latest completed phase: P664. Next phase: P665.

## P665 checkpoint
- Added a regression contract ensuring malformed provider JSON is reported through the stable bounded diagnostic rather than raw parser text.
- Contract authored, not executed. No GAP status promotion; local validation remains owner-deferred.
- Latest completed phase: P665. Next phase: P666.


## P666 checkpoint
- Canonical provider event hashes now fall back to the persisted dispute/payment identity, amount and currency when optional provider snapshot identity fields are omitted. Equivalent status snapshots no longer conflict solely because an adapter omits optional fields already known locally.
- Source contract authored, not executed; provider event compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P666. Next phase: P667.

## P667 checkpoint
- Optional provider amountMinor and currencyCode values must now be JSON scalar types: amount is a string or safe integer number, currency is a string. Arrays/objects that stringify into apparently valid values are rejected.
- Currency validation remains canonical uppercase three-letter format; amount remains non-negative, bounded to 18 digits and matched to the stored amount.
- Source contract authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status promotion.
- Latest completed phase: P667. Next phase: P668.

## P668 checkpoint
- Updated the provider Snapshot TypeScript contract to represent the validated JSON amountMinor string-or-number input while retaining runtime safety checks.
- Source contract authored, not executed; local typecheck/build remains owner-deferred. No GAP status promotion.
- Latest completed phase: P668. Next phase: P669.

## P669 checkpoint
- Added a focused regression contract for canonical uppercase currency typing and exact stored-currency identity comparison.
- Contract authored, not executed; local validation remains owner-deferred. No GAP status promotion.
- Latest completed phase: P669. Next phase: P670.

## P670 checkpoint
- Added a focused regression contract for safe numeric minor-unit values, bounded decimal string syntax and exact stored-amount identity matching.
- Contract authored, not executed; local validation remains owner-deferred. No GAP status promotion.
- Latest completed phase: P670. Next phase: P671.


## P671 checkpoint
- Hardened strict provider timestamp validation for the repository's strict indexed-access TypeScript configuration by explicitly handling optional regex capture/index and month-day lookup values.
- Added a focused source contract. Contract authored, not executed; typecheck/build remains owner-deferred.
- Latest completed phase: P671. Next phase: P672.

## P672 checkpoint
- Added the aggregate `test:commerce-dispute-poll-contracts` package command to execute the focused provider polling contracts from P643 through P671 in one invocation.
- Added a package-script source contract. Authored, not executed; local test execution remains owner-deferred.
- Latest completed phase: P672. Next phase: P673.

## P673 checkpoint
- Added a regression contract verifying that the aggregate command includes every phase-specific provider polling contract from P643 through P671.
- Contract authored, not executed. No GAP status promotion.
- Latest completed phase: P673. Next phase: P674.

## P674 checkpoint
- Added an operations runbook covering provider adapter secrets/configuration, bounded worker settings, one-shot execution, lease/retry behavior, recovery boundaries and owner-deferred acceptance.
- Runbook uses placeholders only and does not contain provider credentials.
- Latest completed phase: P674. Next phase: P675.

## P675 checkpoint
- Reconciled the repository README with the current Section F checkpoint and linked the aggregate contract command and provider polling runbook.
- Latest completed phase: P675. Next phase: P676.

## P700 checkpoint — 2026-12-05
- Latest completed product phase: P700. Next phase: P701.
- Added a tenant-scoped, bounded stale-dispatch recovery worker. Abandoned commerce dispute evidence rows transition from dispatching to unknown/manual review with append-only provider-unknown events. Database-time stale detection, SKIP LOCKED concurrency, tenant-level failure isolation, partial index and rollback are included.
- Automatic resend is intentionally disabled: the adapter contract does not declare provider idempotency or lookup-by-idempotency-key, and the original request body is not immutably snapshotted. Do not replay until these prerequisites are implemented and verified.
- Added package commands, source contract and operator runbook. Contract authored, not executed; PostgreSQL/RLS/concurrency/build/Superadmin/provider acceptance remains owner-deferred.
- Section F remains incomplete; no GAP classifications promoted.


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


## P731 checkpoint
- Durable PostgreSQL worker checkpoint replaces the process-only tenant cursor. Successful tenant completion persists advancement; full-pass reset persists NULL and increments completed_cycles. Initial/reset paging uses a nullable UUID predicate.
- P731 migration and rollback committed. Its startup restore invocation was subsequently corrected and regression-covered in P732.
- No GAP status promotion. Next phase: P733.

## P732 checkpoint
- Added an expiring database lease with unique process ownership, renewal at poll and batch boundaries, and lease-owner fencing on checkpoint writes. Expired leases permit crash recovery by a replacement worker.
- Corrected and tested durable cursor restoration before the first tenant query. Migration/rollback and source contract committed; tests and database/runtime acceptance remain owner-deferred.
- No GAP status promotion. Next phase: P733.

## P733 checkpoint
- Graceful shutdown and one-shot completion release the checkpoint lease only for the current instance owner; abrupt termination remains recoverable through lease expiry. Heartbeat reports configured lease duration.
- Source contract authored, not executed. Shutdown/runtime, DB, concurrency, build and production acceptance remain owner-deferred. No GAP status promotion.
- Next phase: P734.

## P734 checkpoint
- Lease contention now emits a structured idle heartbeat and skips tenant enumeration. Loss of ownership mid-poll stops further batches; checkpoint writes remain owner-fenced.
- Source contract authored, not executed. Multi-instance DB race/failover and runtime telemetry acceptance remain owner-deferred. No GAP status promotion.
- Next phase: P735.

## P735 checkpoint
- Heartbeat exposes checkpoint cursor presence and completed full-cycle count, restored from the durable database row without publishing tenant IDs.
- Source contract authored, not executed. Monitoring ingestion, runtime and build acceptance remain owner-deferred. No GAP status promotion.
- Next phase: P736.

## P736 checkpoint
- Added monotonic lease-generation fencing. Ownership changes increment the generation; checkpoint writes require the current owner and generation. Heartbeat exposes the generation.
- Migration/rollback and source contract committed; DB concurrency, migration and runtime acceptance remain owner-deferred. No GAP status promotion.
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


## Section F — P751 delivered scope
- Added a permission-protected, bounded incident history API correlated by worker, failure scope and stable failure code.
- Extended Superadmin incident workspace with per-incident poll/severity/occurrence/diagnostic timeline retrieval.
- Added backend source-contract coverage and package command. Contract authored, not executed. API/database/browser validation remains owner-deferred.
- Latest completed phase: P751. Next phase: P752.


## Section F — P752 delivered scope
- Added incident assignment metadata and an assignee/status index with database consistency constraints.
- Added MFA- and permission-protected assignment endpoint. It validates an active platform user, limits assignment to open/acknowledged incidents, captures a reason and emits an audit event. Superadmin UI exposes assignment and current assignee.
- Added migration with rollback instructions and package test command. Test file, migration execution, identity-schema compatibility, API runtime, audit and browser validation remain owner-deferred.
- Latest completed phase: P752. Next phase: P753.


## Section F — P753 delivered scope
- Added severity-based recovery incident SLA deadlines: critical 15 minutes, warning 60 minutes and informational 24 hours. A database trigger initializes deadlines, recalculates them when severity changes, and records breach timestamps on subsequent row updates after expiry.
- Exposed SLA state/deadline and assignment fields in the Superadmin incident API. Completed the P752 UI assignment action and current-assignee visibility.
- Added SLA columns, backfill, trigger and active-incident index with rollback instructions. SLA policy values are initial defaults requiring business approval/configuration; a scheduled breach sweep, notifications and runtime acceptance remain open.
- Latest completed phase: P753. Next phase: P754.


## Section F — P754 delivered scope
- Added an idempotent SLA breach sweep to the existing dispute-evidence recovery poll. It marks active open/acknowledged incidents whose deadline has passed, only once, and records the number newly breached in the poll heartbeat.
- Sweep failures are logged separately and do not abort tenant recovery processing. Added a focused source-contract test and package command; authored but not executed.
- Scheduled cadence still follows the existing recovery worker poll interval. Alert delivery/escalation policy, production runtime and PostgreSQL verification remain owner-deferred.
- Latest completed phase: P754. Next phase: P755.


## Section F — P755 delivered scope
- Added a durable notification outbox for breached recovery incidents, with idempotency by incident/event, recipient scope, severity, structured payload, retry/delivery states and a ready-queue index.
- The recovery poll now enqueues one SLA-breach notification per incident and reports newly queued count. Enqueue failures are isolated and logged.
- Added migration with rollback instructions and a source-contract test/package command. Test authored, not executed. Actual email/in-app delivery worker, recipient preferences, escalation routing, retention and runtime acceptance remain open.
- Latest completed phase: P755. Next phase: P756.


## Section F — P756 delivered scope
- Added versioned recovery playbooks keyed to the four stable worker failure codes: missing checkpoint, fenced checkpoint update failure, lease acquisition failure and lease loss.
- Each playbook includes diagnosis, safe operator steps, escalation condition and owning platform role. Added a permission-protected incident-specific read endpoint and Superadmin playbook panel.
- Added idempotent seed migration with rollback instructions. Playbook safety review, migration execution, route/UI runtime and browser acceptance remain owner-deferred.
- Latest completed phase: P756. Next phase: P757.


## Section F — P757 delivered scope
- Added a durable recovery verification ledger with pass/fail outcome, evidence reference, notes, verifier and timestamp.
- Added MFA- and permission-protected verification for resolved incidents. Failed verification reopens the incident; passed verification preserves resolved state. Every verification is audited. Superadmin exposes the verification action for resolved incidents.
- Added migration and rollback instructions. Verification evidence policy, database/runtime, audit and browser acceptance remain owner-deferred.
- Latest completed phase: P757. Next phase: P758.


## Section F — P758 delivered scope
- Added a permission-protected recovery analytics endpoint with configurable 7–90 day window, aggregate lifecycle/SLA/action-required counts, severity breakdown, daily incident trend and top failure-code breakdown.
- Added an on-demand 30-day analytics view to the Superadmin incident workspace with summary metrics, severity table and top failure codes.
- Query/runtime, date-boundary, performance/index and browser acceptance remain owner-deferred. No functional gap count promoted.
- Latest completed phase: P758. Next phase: P759.


## Section F — P759 delivered scope
- Extended Superadmin incident search with assignee and overdue-only filters. API validates assignee UUIDs and applies filters server-side while retaining existing status, severity and action-required filters.
- Superadmin workspace now supports operator workload review and direct overdue incident triage without downloading the full incident list.
- Source-level change only; API build, query/index performance, role access and browser acceptance remain owner-deferred.
- Latest completed phase: P759. Next phase: P760.


## Section F — P760 delivered scope
- Added append-only platform access audit for recovery incident list, analytics, history and playbook reads. Each record captures the authenticated platform actor, action, bounded query metadata/result count and timestamp.
- Added actor/action indexes and revoked public mutation privileges. This provides traceability for platform-wide recovery operations without exposing tenant-level data to tenant users.
- Migration and rollback instructions added. Audit retention, actor identity schema alignment, RLS/privilege review, API runtime and security acceptance remain owner-deferred.
- Latest completed phase: P760. Next phase: P761.


## Section F — P761 delivered scope
- Added permission-protected, bounded recovery access-audit history with actor/action filters, a 1–365 day window and deterministic pagination. Reads are themselves audited.
- Added a chronological index and focused source-contract coverage. Contract authored, not executed; migration, runtime, permission and browser acceptance remain owner-deferred. No functional GAP status promotion.
- Latest completed phase: P761. Next phase: P762.


## Section F — P762 delivered scope
- Superadmin Recovery Incidents now provides an on-demand access-audit history view backed by the P761 permission-protected API, showing timestamp, actor, action and metadata.
- Added UI source-contract coverage. Contract authored, not executed; browser, responsive and integrated API acceptance remain owner-deferred. No functional GAP status promotion.
- Latest completed phase: P762. Next phase: P763.


## Section F — P763 delivered scope
- Recovery audit UI now supports actor/action filtering, total count and incremental 100-row paging against the bounded P761 endpoint.
- Added UI source-contract coverage, authored but not executed. Browser, API integration and large-history performance acceptance remain owner-deferred. No functional GAP status promotion.
- Latest completed phase: P763. Next phase: P764.


## Section F — P764 delivered scope
- Fixed recovery audit empty-result behavior so the audit filter/result workspace remains visible after a query returns zero rows, allowing filter correction and repeat search.
- Added UI source-contract coverage, authored but not executed. Browser/API acceptance remains owner-deferred. No functional GAP status promotion.
- Latest completed phase: P764. Next phase: P765.


## Section F — P765 delivered scope
- Added a dedicated rollback migration for the recovery-audit chronology index without dropping the audit table or other indexes. Added a focused migration/rollback source-contract test, authored but not executed.
- Database apply/rollback acceptance remains owner-deferred. No functional GAP status promotion.
- Latest completed phase: P765. Next phase: P766.


## Section F — P766 delivered scope
- Registered package scripts for the recovery access-audit API contract, Superadmin UI contracts and audit-index migration/rollback contract. Scripts are registered but not executed; runtime/dependency/test acceptance remains owner-deferred.
- No functional GAP status promotion. Latest completed phase: P766. Next phase: P767.


## P767 checkpoint — carrier shipment operations
- Latest completed source phase: P767. Store Admin now has a complete operational UI over existing carrier booking/reconciliation/tracking/label APIs, with a new bounded shipment-list endpoint. API/UI contract test registered but not executed.
- No provider certification or external acceptance claimed. GAP-196 and GAP-198 remain PARTIAL for their explicit residuals.
- Next phase: P768. Continue with a complete feature vertical slice, not isolated micro-increments.


## Current continuation checkpoint — P769 in progress
- Latest committed main checkpoint: 70df2016929342f0fef08f6d5638dd70bd03cda0.
- P769 includes native Shiprocket client/auth, adhoc order creation, AWB/pickup/label booking path, provider identifiers and lifecycle persistence, tracking refresh and webhook status normalization, guarded label download, Store Admin serviceability/courier selection, and Superadmin cross-tenant carrier operations visibility.
- Existing customer order detail UI already displays delivery tracking status and delivery event history; carrier webhook updates flow through the existing append-only delivery event service and notification outbox.
- P769 is NOT complete. Outstanding: provider-side reconciliation of ambiguous Shiprocket booking outcomes; confirm real Shiprocket webhook/tracking payloads and status variants in sandbox; test label URL/media handling with actual provider responses; expose operational drill-down/action workflows beyond aggregate Superadmin monitoring; ensure carrier booking paths for exchange replacement fulfillments are integrated or explicitly scoped; verify tenant RLS, migrations, API/mobile builds, browser flows and provider certification.
- Tests are authored and registered but have not been executed in this environment. Build, PostgreSQL/runtime, browser/mobile and Shiprocket sandbox validation remain deferred for local execution.
- Do not promote GAP-196 or GAP-198 to resolved. Section F remains in progress; continue P769 until end-to-end closure before starting a new numbered phase.


## P769 — provider shipment identity reconciliation increment
- Added provider shipment detail lookup and tracking-by-shipment-ID endpoints using Shiprocket's documented shipment and tracking resources. This allows recovery when the provider shipment ID was durably persisted but AWB assignment or the API response was interrupted.
- Reconciliation verifies both Shiprocket shipment ID and provider order ID before updating the local carrier record; mismatched provider records are rejected. Known shipment IDs can be tracked even before an AWB is returned. If the initial order-create call timed out before any provider IDs were received, the system continues to block automatic rebooking and requires manual investigation.


## P769 — tenant-managed Shiprocket credentials (in progress)
- Added a tenant-scoped encrypted provider credential vault using AES-256-GCM with a mandatory 32-byte server master key (DELIVERY_CREDENTIALS_ENCRYPTION_KEY). Credentials and the Shiprocket webhook token are encrypted before persistence; ciphertext, nonce and authentication tag are stored under tenant RLS. Secret values are never returned by the configuration API.
- Added credential audit events, strict save/test/status endpoints protected by delivery.manage and recent-MFA step-up for writes and connection tests, and a Store Admin connection panel. The existing legacy environment credential map remains a migration fallback until each tenant saves its credentials in the vault.
- Shiprocket API authentication and webhook verification now read tenant vault credentials first. The browser only receives configured/last-updated metadata. Password and webhook token inputs are cleared after a successful save.
- Added cryptographic contract tests for round-trip, tamper detection, invalid master key and unsupported ciphertext version. Tests are authored/registered, not executed. Do not deploy until DELIVERY_CREDENTIALS_ENCRYPTION_KEY is provisioned securely and migration is applied.
- Follow-up fix preserves the existing webhook token when the account password is rotated without resubmitting it, and vault decryption failures fail closed. Outstanding: credential deletion/disable and explicit secret rotation workflow; controlled master-key rotation; validate tenant RLS, API build, Store Admin browser flow and Shiprocket sandbox. P769 remains IN PROGRESS; GAP-196/GAP-198 remain PARTIAL.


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


## Current continuation checkpoint — P770 main / P771 in progress
- Latest verified main baseline remains P770 at commit 48dca1b940257a32c34afda17407d1a580421f06.
- P771 work is isolated on branch `p771-delhivery-native-carrier`; incremental working-branch commits are not phase closeout. Final delivery must be a single squash commit on main after implementation and review.
- P771 now includes Delhivery tenant credentials, serviceability, manifestation, tracking, labels, pickup, cancellation, supported NDR actions, scan-push webhook authentication, Store Admin and Superadmin workflows, plus migration/rollback and contract tests.
- Outstanding before P771 closeout: verify full source consistency and typecheck/build, confirm multi-HSN serialization with provider staging, add any remaining contract tests, verify migration/RLS, and complete Delhivery staging acceptance. Local execution and provider certification are not claimed.
- GAP-196 remains PARTIAL until connector scope and acceptance residuals are closed. Continue with end-to-end feature work; do not inflate phase numbers with docs/tests-only changes.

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


## P781 checkpoint
- Delhivery pickup requests are claimed under warehouse advisory lock with shipment row locks and conditional state transition. Unknown provider outcomes are recovered only from waybill tracking evidence; no blind resubmission.
- P781 source contract authored, not executed. Runtime/database/provider acceptance remains owner-deferred.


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

