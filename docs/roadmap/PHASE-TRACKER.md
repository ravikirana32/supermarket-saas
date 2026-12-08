## P774 — Delhivery exchange replacement cancellation and NDR lifecycle
- Implemented exchange-aware cancellation history and safe replay handling for existing Delhivery shipment cancellation operations.
- Completed the Delhivery NDR action and provider-result APIs already referenced by the delivery router: reattempt, edit details, defer delivery, persisted provider action IDs, exact waybill outcome correlation and exchange fulfilment event history. Unknown post-submit outcomes remain manual-review states; no blind retry.
- Store Admin shipment list distinguishes exchange replacement fulfilments. Added focused P774 source-contract coverage and an API package script. Tests are authored, not executed; runtime/build/database/provider/browser/device acceptance remains owner-deferred. No gap status promotion.

## P773 — Delhivery exchange replacement tracking convergence
- Extended the existing Store Admin carrier tracking refresh path to load the exchange replacement fulfilment identity and persist Delhivery scan history directly to the exchange fulfilment event stream. This makes carrier scans visible to the existing replacement-order history consumers instead of sending exchange-only shipments through the delivery-only webhook resolver.
- Scan history writes are tenant/fulfilment/tracking scoped and suppress exact repeated status/note observations. The carrier shipment provider status and tracking code are refreshed while in-flight NDR, pickup and cancellation operation states are protected from stale tracking overwrites.
- Added a focused P773 source-contract suite. Tests are authored but not executed. TypeScript build, API integration, PostgreSQL/RLS, event replay/concurrency and Store Admin/customer mobile browser/device acceptance remain owner-deferred. No GAP status is promoted from source-only evidence.

## Section F — P699 implementation update — 2026-12-05
- Corrected source formatting for P698 provider dispute-identity guards after a repository-content review. No runtime validation claimed.

## Section F — P698 implementation update — 2026-12-05
- Provider submit and status responses now reject a supplied `disputeId` that does not match the requested dispute. Added regression coverage for both paths.

## Section F — P697 implementation update — 2026-12-05
- Shared provider diagnostic sanitization now applies to both outbound submission failures and status-reconciliation failures before database persistence.

## Section F — P696 implementation update — 2026-12-05
- Provider diagnostics redact bearer credentials, token-like assignments, URLs and email addresses before exposure or persistence. Added focused regression coverage.

## Section F — P374 implementation update — 2026-12-03
- Customer mobile order details now display optimized road-route distance/duration, per-store estimated arrival and explicit fallback warnings.
- GAP-185 remains PARTIAL pending live traffic and dynamic rerouting. Local device/build validation remains owner-deferred.

## Section F — P373 implementation update — 2026-12-03
- Added Frankfurter-compatible FX quote retrieval with 48-hour freshness and base/quote/rate validation, HTTPS enforcement, timeout and fail-closed provider errors. Static configured rates remain an explicit provider-off fallback.
- Parent saga context stores an FX quote snapshot; child steps retain local/settlement currencies, rate and source. GAP-184 advances OPEN → PARTIAL.
- Provider sandbox, settlement reconciliation and local runtime validation remain outstanding.

## Section F — P372 implementation update — 2026-12-03
- Corrected invitation creation to load the organization's approval policy before choosing approval-pending versus immediate delivery. Added a focused regression contract.
- GAP-236 remains RESOLVED in source. Local validation remains owner-deferred.

## Section F — P371 implementation update — 2026-12-03
- Added organization-configurable invitation approval, separate tenant-owner approver permission, MFA-protected approve/reject, self-approval prevention and email queueing only after approval. Acceptance rejects unapproved invitations.
- GAP-236 advances OPEN → RESOLVED in source. Local validation remains owner-deferred.

## Section F — P370 implementation update — 2026-12-03
- Added road-aware multi-store pickup sequencing through the configured OSRM-compatible routing table API. The earliest pickup window anchors the route; subsequent stores are ordered by shortest feasible road duration while respecting published time windows.
- Persisted route source, total road distance/duration, per-stop arrival estimates and fallback warning. Missing provider/GPS uses chronological slots without fabricated metrics; infeasible road sequence falls back with an explicit warning.
- GAP-185 remains PARTIAL for live traffic, dynamic rerouting and customer-selected start point. Local validation remains owner-deferred.

## Section F — P369 implementation update — 2026-12-03
- Wired Store Admin pickup-window publishing/list/cancellation and customer mobile multi-store pickup availability, per-store slot selection, plan confirmation, pickup-code/COD display and pre-preparation cancellation. Availability is limited to pickup fulfilment orders.
- GAP-185 remains PARTIAL pending road travel-time optimization and dynamic pickup stop sequencing. Local validation remains owner-deferred.

## Section F — P368 implementation update — 2026-12-03
- Added atomic per-store pickup-window capacity reservation with row locking, partial multi-store compensation and safe customer cancellation that releases slot capacity. Cancelled plans can be replanned with a new idempotency key.
- GAP-185 remains PARTIAL pending customer mobile slot selection and multi-store route-time optimization. Local validation remains owner-deferred.

## Section F — P367 implementation update — 2026-12-03
- Added store-published dated pickup windows with capacity, store-admin list/create/cancel endpoints and a marketplace per-store pickup availability API. Parent pickup-plan creation now requires an active published window.
- GAP-185 remains PARTIAL pending atomic capacity reservation/release, customer mobile slot selection and pickup route optimization. Local validation remains owner-deferred.

## Section F — P366 implementation update — 2026-12-03
- Added tenant-scoped Store Admin pickup queues, ready/collected transitions, HMAC pickup-code verification and COD receipt settlement through the existing idempotent commerce payment flow. Parent pickup run/leg states and append-only events synchronize across tenant and customer scopes. Store Admin UI now exposes the pickup queue.
- GAP-185 remains PARTIAL pending customer mobile pickup UX, pickup slot availability and route optimization. Local validation remains owner-deferred.

## Section F — P365 implementation update — 2026-12-03
- Added customer-scoped multi-store pickup plans with per-child pickup windows, store pickup addresses, HMAC-derived pickup codes, inter-store travel buffers and COD amount capture. Added idempotent create/read endpoints and append-only events.
- GAP-185 advances OPEN → PARTIAL. Store-side hand-off, pickup verification, COD settlement and customer/store UI remain. Local validation remains owner-deferred.

## Section F — P363 implementation update — 2026-12-03
- Added ecommerce restocked-return COGS reversal on confirmed refund, based on original weighted issue cost with landed-cost adjustments, currency conversion and cumulative partial-return allocation. Finance reconciliation can backfill missing return COGS journals; outbox source type is extended.
- GAP-211 remains PARTIAL pending ecommerce exchange replacement/price-difference settlement, disposal-loss accounting and full lifecycle/POD convergence. Local validation remains owner-deferred.

## Section F — P362 implementation update — 2026-12-03
- Corrected trial-balance aggregation to include only posted journal lines within the requested period. Added a read-only, tenant-scoped accounting export audit-history endpoint with SHA-256 and creator metadata.
- GAP-213 remains PARTIAL; Tally/Zoho import certification, GST sales/return, e-invoice/e-way bill and statutory filing remain open. Local acceptance remains owner-deferred.

## Section F — P361 implementation update — 2026-12-03
- Added audited finance export packs for trial balance, posted journals, Tally XML vouchers, normalized Zoho journal CSV, GST purchase, TDS deduction and provider settlement registers. CSV formula injection and XML escaping are handled; exports require finance journal-read permission plus recent MFA and are SHA-256 audited.
- GAP-213 advances OPEN → PARTIAL. E-invoice/e-way bill, GST sales/return files, statutory provider filing and certified Tally/Zoho import acceptance remain. Local validation remains owner-deferred.

## Section F — P360 implementation update — 2026-12-03
- Extended the commerce pending-payment expiry worker to reconcile and cancel direct Razorpay payment links before stock/loyalty release. Captured payments are confirmed, pending links are cancelled/re-read, and ambiguous states are held with retry-after rather than prematurely expiring the order.
- GAP-143 advances OPEN → PARTIAL. Custom payment-adapter status/cancel reconciliation and live provider acceptance remain. Local validation remains owner-deferred.

## Section F — P359 implementation update — 2026-12-03
- Exposed synchronized external carrier status/tracking in the Store Admin delivery queue. Customer mobile marketplace order detail now loads and displays consolidated courier run, shared tracking/ETA and per-store pickup progress; customers can request a route plan when eligible.
- Carrier-delivered remains recipient-proof pending. Local mobile/browser/build/typecheck and integration acceptance remain owner-deferred.

## Section F — P358 implementation update — 2026-12-03
- Added cross-tenant synchronization from signed marketplace carrier events into each child tenant's delivery record using distinct external-carrier status/tracking fields and immutable per-delivery event evidence.
- Sync is idempotent, timestamp-aware and retries child sync on duplicate parent webhook delivery. Internal delivery status and recipient proof/OTP remain authoritative; provider-delivered stays awaiting recipient proof.
- GAP-198 remains PARTIAL for native delivery lifecycle/POD convergence and named carrier/provider acceptance. Local validation remains owner-deferred.

## Section F — P357 implementation update — 2026-12-03
- Added HMAC-SHA256 signed carrier webhook ingestion with raw-body signature verification, timing-safe comparison, configurable field mapping, idempotent event IDs and payload-conflict detection.
- Provider updates advance per-pickup parent-run legs and shared run status. Provider-delivered is held as attention_required pending recipient proof; child tenant delivery records and POD gates are not bypassed.
- GAP-198 remains PARTIAL pending named carrier qualification and child tenant delivery-state convergence. Local validation remains owner-deferred.

## Section F — P356 implementation and ten-phase audit — 2026-12-03
- Added provider lookup reconciliation for ambiguous P355 multi-pickup dispatches. Lookup is HTTPS/same-origin, bounded, identity checked and idempotent; provider-reported delivery completion is held as attention_required pending recipient proof rather than falsely marked delivered.
- P346–P355 audit: ten individual commits. GAP-198 advanced OPEN → PARTIAL; no new GAP is declared RESOLVED. Six test/build/device/browser-only gaps (138, 148, 160, 168, 179, 186) are reclassified DEFERRED for owner-local acceptance.
- Gap counts after reclassification: global 197 total (34 OPEN, 113 PARTIAL, 41 RESOLVED, 9 DEFERRED). Section F gap band 130–217: 88 total (11 OPEN, 64 PARTIAL, 6 RESOLVED, 7 DEFERRED). Functional outstanding in this band: 75.
- Section F is not complete. Continue with carrier webhook/child-state convergence, named carrier adapters, marketplace settlement/chargeback, returns/exchanges, delivery serviceability, finance statutory/reporting, and remaining open platform features. Local acceptance remains owner-deferred.

## Section F — P355 implementation update — 2026-12-03
- Added configurable platform multi-pickup carrier dispatch for P354 parent delivery runs. The adapter sends all store pickup legs and one customer drop-off using a stable run UUID idempotency key.
- Requires explicit provider multi-pickup/idempotency support and HTTPS. Persists provider run/tracking/ETA on valid success; ambiguous outcomes are held as outcome_unknown and deterministic rejections as attention_required.
- GAP-198 remains PARTIAL pending provider reconciliation/webhooks and child delivery-state convergence; GAP-196 remains PARTIAL pending named carrier adapters/rate shopping/provider certification. Local acceptance remains owner-deferred.

## Section F — P354 implementation update — 2026-12-03
- Added customer-owned consolidated parent delivery runs with one pickup leg per child store, pickup address snapshots, destination snapshot and coordinated slot revalidation.
- Road-route preview and ETA are calculated only with complete GPS coordinates and a configured routing provider; otherwise route metrics remain null and the run is explicitly slot-sequence only.
- GAP-198 advances OPEN → PARTIAL. Actual single-courier booking/dispatch and carrier tracking convergence remain. Local validation remains owner-deferred.

## Section F — P353 implementation update — 2026-12-03
- Added a dedicated supplier portal React/Vite workspace with tenant-scoped authentication/MFA, purchase-order accept/reject, and supplier-owned TDS certificate listing/submission.
- Certificate submissions remain pending until finance verification; binary upload/storage and issuer signature verification remain open. Local dependency/build/browser acceptance remains owner-deferred.

## Section F — P352 implementation update — 2026-12-03
- Added supplier-portal TDS certificate list/submission APIs scoped to verified supplier-contact identity, with recent MFA, idempotency, active-rule/validity checks and pending finance verification.
- Supplier portal submission does not activate certificates; independent finance verification remains mandatory. Actual document upload/storage and issuer-side validation remain open. GAP-204 remains PARTIAL.
- Local validation remains owner-deferred.

## Section F — P351 implementation update — 2026-12-03
- Repaired the P349 Accounting workspace JSX insertion boundary and completed the Store Admin lower/nil TDS certificate workbench with pending-record creation and independent MFA verification actions.
- Certificate status is loaded alongside payment approvals and TDS rules. Browser/build/typecheck and role/MFA acceptance remain owner-deferred.

## Section F — P350 implementation update — 2026-12-03
- Added supplier lower/nil TDS certificate records with pending → independently MFA-verified → revoked lifecycle, validity, optional cumulative taxable-base cap, evidence reference and append-only events.
- Rule-backed maker-checker payment approval applies a verified certificate's authorized rate and cap; threshold accumulation is now section-specific and uses recorded taxable base. GAP-204 remains PARTIAL for supplier portal intake, issuer verification, PAN classification and statutory reporting.
- Local validation remains owner-deferred.

## Section F — P349 implementation update — 2026-12-03
- Added Store Admin payment approval queue and TDS rule workbench; reviewers can approve/reject with required notes while server enforces distinct-user recent-MFA checks.
- Payment initiation supports selected TDS rule IDs; server-side calculation and ledger snapshots are used. Fixed exact maker-request replay fingerprinting and zero-taxable threshold handling.
- GAP-204 remains PARTIAL for certificates, PAN classification, supplier portal and statutory reporting. Local validation remains owner-deferred.

## Section F — P348 implementation update — 2026-12-03
- Bound selected effective-dated TDS rules to maker-checker supplier payment requests. The server derives rate, threshold-adjusted base, amount and liability account; approved postings persist the rule reference and calculation snapshot.
- Supplier-row locking serializes annual threshold consumption. Existing manual TDS remains supported; lower/nil certificates and statutory reporting remain. GAP-204 stays PARTIAL.
- Local migration/RLS/concurrency/build/test/browser acceptance remains owner-deferred.

## Section F — P347 implementation update — 2026-12-03
- Added tenant-scoped effective-dated supplier TDS rule catalogue with section, rate, annual threshold and liability account configuration.
- Rule creation requires recent MFA and rejects overlapping enabled periods; append-only creation evidence and tenant RLS are included.
- Added an integer-arithmetic preview that calculates incremental supplier annual threshold consumption across India's April–March financial year.
- Configured rates/thresholds remain finance-admin verified inputs. P347 preview does not yet bind the rule snapshot into payment posting; lower/nil certificate governance and payment enforcement remain.
- GAP-204 remains PARTIAL. Local migration/RLS/concurrency/build/test/browser acceptance remains owner-deferred.

## Section F — P320 implementation update — 2026-12-03
- Added immutable supplier-return receipt header and per-line evidence with supplier reference, received timestamp, accepted/rejected quantities and discrepancy reasons.
- Receipt must cover every dispatched return line exactly once; accepted plus rejected quantity must match dispatched quantity. Partial/rejected receipts retain discrepancy evidence.
- Added idempotent receipt recording, read/write API endpoints, RLS and migration/rollback. Return status advances to received_by_supplier only after full receipt evidence is recorded.
- Supplier credit-note/AP journal application remains outstanding and is explicitly not claimed by P320.

## Section F — P319 implementation update — 2026-12-03
- Delivery assignment, status transitions and cancellation now enqueue idempotent customer updates through the existing notification outbox, respecting order-update preferences and verified contacts/push devices.
- Added tenant-isolated durable 24-hour and 2-hour slot reminder jobs, a bounded scheduler worker and per-delivery/reminder deduplication.
- Existing outbox worker handles provider delivery/retry; provider configuration, scheduler runtime, migrations, RLS/concurrency, builds/tests and push acceptance remain deferred.

## Section F — P318 implementation update — 2026-12-03
- Added optional OSRM-compatible road matrix integration configured by `DELIVERY_ROUTING_PROVIDER_URL`; only validated GPS coordinates are sent.
- Route previews use road duration with distance tie-breaks for stop ordering and report per-leg/total distance and estimated duration.
- Multi-driver dispatch retains workload/schedule balancing and road-orders each driver's proposed route; provider limits, invalid/unreachable matrices and missing configuration are surfaced with explicit straight-line fallback.
- Updated Store Admin preview with routing mode and estimated minutes; documented provider URL configuration in `backend/api/.env.example`.
- Live traffic and dynamic reassignment remain outstanding. Provider/network, builds/tests and browser acceptance are deferred.

## Section F — P317 implementation update — 2026-12-03
- Added Store Admin Leaflet map editor with click-to-add vertices, outer/hole ring closure, undo, clear and multiple polygon areas.
- Saves a single area as Polygon and multiple areas as MultiPolygon; raw GeoJSON remains available for advanced editing.
- Uses a configurable tile URL with OpenStreetMap fallback and attribution. P316 backend topology validation remains authoritative.
- Map provider/network/CSP, browser and build acceptance remain deferred.

## Section F — P316 implementation update — 2026-12-03
- Added Polygon/MultiPolygon GeoJSON geometry validation: coordinate ranges, closed rings, non-zero area, self-intersection, hole containment/overlap and MultiPolygon part overlap.
- Extended checkout point-in-polygon matching to MultiPolygon while preserving hole exclusions.
- Enforced validation for service-zone create/update and expanded API input schema.
- Added geometry unit tests and a source contract probe. Interactive map drawing remains a distinct follow-up; local tests/builds/browser acceptance are deferred.

## Section F — P315 implementation update — 2026-12-03
- Added weekly driver shift templates scoped to onboarded driver/store, including weekday, local times, IANA timezone and effective dates.
- Added overlap validation and Store Admin list/create/pause/resume endpoints.
- Added bounded generation of availability windows using PostgreSQL timezone conversion, overnight shift support, DST round-trip checks, manual-window conflict skipping and idempotent template/date keys.
- Added migration/rollback and source contract probe. DST/database/browser acceptance remains deferred.

## Section F — P314 implementation update — 2026-12-03
- Added hashed, single-use store driver invitations for existing active tenant members, with expiry, pending-invite replacement and revocation.
- Added authenticated invite acceptance with user binding, active tenant/store checks, idempotent store membership activation and driver profile creation.
- Added Store Admin invitation/profile list endpoints, RLS-backed schema, migration/rollback and a contract probe.
- Invitation token is returned once for secure delivery; outbound email/SMS is not claimed. Recurring shift templates remain.

## Section F — P313 implementation update — 2026-12-03
- Added an RLS-protected Superadmin legacy saga review queue for P301 missing-context failures, with recorded child/step counts and previous review disposition.
- Added MFA-protected, idempotent escalation and terminal-failure disposition. Terminal closure requires zero recorded child orders and saga steps plus explicit operator attestation that external reconciliation found no orphan child order.
- Recorded append-only parent-order event evidence. This workflow does not invent checkout context, replay unknown carts, cancel orders or issue refunds.
- GAP-187 remains PARTIAL for runtime/RLS/concurrency and operational acceptance.

## Section F — P312 implementation update — 2026-12-03
- Replaced the one-payment-attempt-per-parent restriction with sequential, idempotent payment attempts and durable attempt numbering.
- Checkout payment endpoint accepts an optional minor-unit amount; omitted amount requests the outstanding balance. Over-balance, invalid and unsafe provider amounts are rejected.
- Each attempt receives deterministic integer-proportional allocations across child stores' remaining balances, with stable remainder distribution and per-store commission calculation.
- Captures are correlated to the exact provider order/attempt, validated against attempt amount/currency and cumulative parent/child caps. Parent stays partially_paid until the total is received; child orders are only confirmed when fully paid.
- Migration backfills cumulative capture totals from existing captured attempts and allocation snapshots before applying constraints. Added rollback and source contract probe.
- Razorpay sandbox/Route transfer settlement, migration/rollback, PostgreSQL/RLS/concurrency, typecheck/build and automated test execution remain deferred.

## Section F — P311 implementation update — 2026-12-03
- Added durable tenant-scoped reconciliation checkpoints for each commerce Razorpay Payment Link session, with bounded retry scheduling and an explicit late-payment observation window.
- Added a governed provider-read worker that re-fetches the Payment Link and, when paid, the linked payment; verifies tenant/payment/order/reference identity, session, amount and currency before reusing the existing idempotent payment-confirmation transaction.
- Late captures after an order has closed continue through the existing late-payment/refund-review path. Expired/not-found/unknown provider state does not infer failure, cancel orders or release stock.
- Added migration/rollback, worker commands and a focused source contract probe. Provider sandbox, migration/rollback, PostgreSQL/RLS/concurrency, builds, test execution and scheduler operations remain owner-deferred.

## Section F — P310 implementation update — 2026-12-03
- Added tenant-isolated return inspection records tied to approved return requests and immutable order-line snapshots, with per-line quantity ceilings and idempotency-key/fingerprint enforcement.
- Store Admin can inspect each return line and choose saleable restock into an active warehouse/location (including batch-tracked inventory) or disposal without increasing saleable stock. Restocking delegates to the inventory receipt service with a stable return-line idempotency key for crash-safe replay.
- Inspection requires recent MFA. Return inspection remains separate from refund dispatch/settlement; GAP-139 stays PARTIAL for provider chargeback automation, finance reconciliation and external acceptance.
- Added migration/rollback and a focused source contract probe. User-run migration/rollback, PostgreSQL/RLS/concurrency, typecheck/build, automated test execution and browser acceptance remain deferred.

## Section F — P309 implementation update — 2026-12-03
- Added per-store weekly slot schedules, booking cutoff and generation horizon to delivery profile configuration.
- Added recurring slot generation using store timezone, holiday/closure dates with RLS-backed CRUD, and Store Admin calendar controls. Manual slot generation and checkout slot listing now respect blackout dates/cutoff.
- GAP-197 advances OPEN → PARTIAL. Automated push/SMS reminders and advanced recurring exceptions remain.
- Migration/rollback, timezone/DST, PostgreSQL, build/test and browser acceptance remain owner-deferred.

## Section F — P308 implementation update — 2026-12-03
- Added customer-visible proof-of-delivery metadata and delivery issue reporting for non-receipt, damage, missing items, wrong recipient, late delivery and other categories.
- Added tenant-scoped forced-RLS delivery dispute persistence with payload-hash idempotency, Store Admin triage/review/resolution APIs and mandatory resolution notes for resolved/rejected cases.
- GAP-195 advances OPEN → PARTIAL. Driver-device and notification acceptance remain deferred.
- Migration/rollback, PostgreSQL RLS, typecheck/build, tests and browser/mobile acceptance remain owner-deferred.

## Section F — P307 implementation update — 2026-12-03
- Added customer order tax detail and print view covering merchandise GST, delivery taxable value, delivery CGST/SGST/IGST/cess, discounts and order total.
- Audited the existing source path: checkout persists delivery tax snapshots; customer order detail returns them; finance journals separate delivery revenue (4010) and output GST liabilities.
- GAP-199 is resolved at source level. Statutory GST/legal certification and local validation remain explicitly deferred.

## Section F — P306 implementation update — 2026-12-03
- Added workload-balanced multi-driver dispatch planning for eligible queued/assigned/failed deliveries, honoring configured availability windows and sequencing each driver's stops with nearest-neighbour great-circle distance.
- Added a preview/confirm Store Admin flow and atomic apply endpoint. Apply revalidates delivery status, active store membership and schedule availability for the complete batch before changing assignments.
- GAP-194 advances OPEN → PARTIAL. Traffic-aware routing/live ETA and continuous dynamic reassignment remain open.
- Typecheck/build, automated tests, PostgreSQL transaction/concurrency and browser acceptance remain owner-deferred.

## Section F — P305 implementation update — 2026-12-03
- Added optional Polygon GeoJSON service-zone persistence, closed-ring/coordinate validation, point-in-polygon checkout matching and exclusion-hole support. Existing city/postal/radius matching remains supported.
- Added a Store Admin polygon GeoJSON editor to service-zone create/edit. Checkout remains authoritative for serviceability.
- GAP-193 advances OPEN → PARTIAL; map drawing and topology/self-intersection validation remain open.
- Migration/rollback, PostgreSQL, tests, build and browser acceptance remain owner-deferred.

## Section F — P304 implementation update — 2026-12-03
- Added tenant/store-scoped driver availability windows, available/unavailable status, active membership validation, 24-hour maximum, overlap prevention and Store Admin schedule management.
- Driver assignment now respects a configured schedule at the delivery slot time (or current time for unslotted deliveries); drivers without schedules retain legacy assignment behavior.
- GAP-192 advances OPEN → PARTIAL. Driver onboarding and recurring shift templates remain open.
- Migration/rollback, PostgreSQL RLS/concurrency, typecheck/build, automated tests and mobile/browser acceptance remain owner-deferred.

## Section F — P303 implementation update — 2026-12-03
- Added Store Admin delivery profile editing, service-zone create/edit/enable/disable, delivery-slot generation, date-range listing and slot closure.
- Integrated the setup workspace with the existing dispatch board and reused the tenant/store-scoped `delivery.manage` APIs. No migration or permission bypass was introduced.
- GAP-191 advances OPEN → PARTIAL; remaining driver onboarding/availability, polygon zones, shift calendars and notification workflows remain.
- Typecheck/build, automated tests and browser validation remain owner-deferred.

## Section F — P302 implementation update — 2026-12-03
- Added a read-only cross-store marketplace operations API with bounded search/pagination, parent/child order references, saga checkpoint state, recent append-only events and aggregate status counts.
- Added SELECT-only platform-permission-gated RLS visibility for parent marketplace records and P301 saga context/checkpoints. Extended the existing Superadmin Marketplace Route workspace with the operational list and detail view.
- GAP-188 is resolved at source level. Local migration/rollback, PostgreSQL RLS, typecheck/build, tests and browser acceptance remain owner-deferred.

## Section F — P301 implementation update — 2026-12-03
- Added persisted parent checkout context and per-child saga checkpoints, including cart identity, tenant/store, fulfilment data, currency/FX snapshot, stable sequence and idempotency identity.
- Child creation now has a lease and retry schedule. The recovery worker replays the same child idempotency key to resolve crashes between child checkout and parent-child linking, then finalizes the parent only when every step is linked.
- Failed parent sagas retry child cancellation; ambiguous child outcomes are retained in manual review rather than silently dropped. Added a bounded worker and MFA-protected Superadmin recovery action.
- GAP-187 advances OPEN → PARTIAL at source level. Legacy preparing parents without a P301 context are flagged for manual attention. Local migrations, builds, tests, RLS/concurrency and runtime acceptance remain deferred.

## Section F — P300 implementation update — 2026-12-03
- Added idempotent commerce chargeback posting outbox and immutable chargeback subledger, including a migration backfill for existing disputes and known won/lost outcomes. Dispute open reserves PSP clearing against chargeback receivable; provider-confirmed wins release the reserve; provider-confirmed losses post chargeback expense. Terminal outcomes are mutually exclusive and pending finance setup remains recoverable.
- Added tenant-configured evidence retention, dispute-level legal holds, append-only lifecycle audit, exact SHA-256/object-key-bound storage deletion contract and MFA-protected operator processing. No retention policy is assumed; physical deletion is only recorded after exact gateway confirmation.
- GAP-139/GAP-140/GAP-147/GAP-153/GAP-177/GAP-211 remain PARTIAL for remaining refund/return, provider, broader accounting and deferred acceptance scope. P300 closes the chargeback ledger/evidence-retention source slice only.
- Typecheck/build, tests, migration/rollback, PostgreSQL/RLS/concurrency, storage integration and browser acceptance remain deferred by user instruction.

## Section F — P299 implementation update — 2026-12-03
- Added direct Razorpay Standard refund dispatch for captured INR payments using stable local refund UUID idempotency, provider payment preflight and tenant/store/refund correlation notes.
- Added signed refund.processed/refund.failed webhook verification with provider refund/payment re-fetch and exact payment/refund identity, amount and currency checks.
- Added reconciliation by provider refund notes for unknown outcomes, same-idempotency retry only after no match, status-preserving webhook/dispatch race handling and provider-reference validation.
- Added Store Admin refund queue, reconcile/retry controls and recent-MFA protection for retry. Existing partial-refund accounting and loyalty/referral reversals are reused.
- Chargeback ledger posting, evidence file retention and marketplace saga crash recovery remain next Section F work. Local provider sandbox, builds, tests, migrations/rollback and browser acceptance remain deferred.

## Section F — P298 implementation update — 2026-12-03
- Added direct Razorpay Standard Payment Links for authenticated and guest single-store checkout. The generic hosted-session adapter remains supported.
- Link creation uses per-session-attempt references and lookup recovery after unknown POST outcomes. Added signed Payment Link browser callback and payment_link.paid webhook; both fetch provider entities and verify captured payment identity, amount, currency and stored provider session before local settlement.
- Added tenant/store-derived return routing, expired-link renewal, provider-reference replay protection and deployment configuration/feature flags. INR and full payment only in this phase.
- GAP-133 resolved at source level; GAP-177 advances to PARTIAL. Provider refunds/chargebacks and scheduled reconciliation are P299 scope.
- Test/live provider sandbox, migration/rollback, typecheck/build, automated tests and browser/mobile acceptance remain deferred by user instruction.

## Section E — P297 implementation update and closeout — 2026-12-03
- Added a customer privacy request workflow: customer exports are expanded and marked completed with a SHA-256 fingerprint and summary; deletion requests are tenant-owner reviewed, hold-aware, auditable and idempotently gated by active orders/refunds.
- Approved deletion pseudonymizes the tenant customer profile, removes saved addresses/preferences/push devices/verified notification contacts and verification challenges, redacts order address snapshots/customer notes and notification destinations, deactivates referral codes and retains statutory order/financial/consent history. The shared global identity account is deliberately retained.
- Added tenant-owner privacy request/hold/retention administration in Store Admin, append-only request events, legal/financial/dispute/operational holds, configurable notification retention and a scheduled retention worker.
- GAP-166 is resolved at source level. GAP-174 is classified DEFERRED for user-run local acceptance. P291–P297 source implementation scope is complete; production certification is not claimed.
- P296 follow-up: marketplace parent refund confirmation now also invokes child-order referral reward clawback.
- Typecheck/build, automated tests, migrations/rollback, PostgreSQL/RLS/concurrency, browser/mobile and legal-policy sign-off remain deferred/external.

## Section E — P296 implementation update — 2026-12-03
- Added per-store referral invitation and reward caps, minimum qualifying spend, self/shared-contact identity checks, immutable referral reward-to-ledger/point-lot provenance, and proportional idempotent clawbacks for confirmed partial/full refunds.
- Both provider-confirmed and manually evidenced ecommerce refund paths invoke referral reward clawback in the same transaction. Unavailable points are recovered from the source lot; already-spent points become loyalty clawback debt.
- Referral campaign aggregates now report pending/rejected/reversed states and issued/reversed points. GAP-238 is closed at source level for the single-level referral workflow.
- P295 follow-up: corrected store-table trigger key resolution and grouped public impression metrics by tenant to avoid cross-tenant attribution errors.
- Device fingerprinting and multi-level referral trees are not claimed. Typecheck/build, tests, migrations/rollback, PostgreSQL/RLS and browser/mobile acceptance remain deferred by user instruction.

## Section E — P295 implementation update — 2026-12-03
- Added a shared denormalized marketplace search projection, generated full-text and filter indexes, source-table synchronization triggers, and replaced sequential tenant-by-tenant listing with one indexed query.
- Added daily impression/click metrics, click-through analytics and click-based ranking, plus a Store Admin analytics endpoint.
- GAP-173 is closed at source level; GAP-174 remains open for deferred migration, PostgreSQL/RLS, query-plan/load and browser/mobile acceptance.
- Local typecheck/build and automated tests are not run per user instruction.

## Section E — P294 implementation update — 2026-12-03
- Added a store-scoped customer retention analytics API for completed, paid ecommerce orders: new/repeat customer counts, repeat rate, cohort revenue, monthly cohort activity and recency/frequency customer segments.
- Added a Store Admin Customer Retention workspace with bounded date range, aggregate cohort activity and customer segment reporting. No customer-identifying fields are exposed.
- P294 completes the source-level retention reporting scope. Local query-plan, TypeScript/build, migration, PostgreSQL/RLS and data-reconciliation validation remain deferred by user instruction.

## Section E — P293 implementation update — 2026-12-03
- Added Superadmin tenant administration: tenant listing with current subscription/plan state, activate/suspend actions, plan catalogue selection, immediate/period-end subscription changes and tenant usage/entitlement inspection.
- Added a platform-permission-protected tenant usage API with bounded reporting window and usage/entitlement data. Existing platform finance, invoices, billing operations and notification/on-call operational panels are retained.
- Tenant status changes continue to use the existing tenant-specific session revocation service. Plan changes continue through existing proration/credit-note/payment confirmation rules.
- Local UI/API builds, database migrations, tests and PostgreSQL/runtime acceptance are deferred by user instruction.

## Section E — P292 implementation update — 2026-12-03
- Added Store Admin discovery profile workspace for marketplace visibility, accepting-orders state, featured placement, category codes, service cities/postal codes, delivery radius and pickup/delivery instructions.
- Uses the existing authenticated tenant/store-scoped discovery API and preserves checkout as the authoritative serviceability decision. GAP-169 admin UI source gap is closed; high-scale cross-tenant search indexing and runtime validation remain separate.

## Section E — P291 implementation update — 2026-12-03
- P291 adds customer push-device lifecycle APIs, Expo push outbox enqueue/delivery, explicit mobile push opt-in/out, and on-device reverse geocoding for saved-address entry. Existing profile, consent, privacy export/deletion request, and verified email/SMS flows are preserved.
- Local builds, tests, migrations/rollback, PostgreSQL/RLS, Expo provider and physical-device acceptance are deferred by user instruction and are not represented as passed.


### P288 payment failure and retry webhook closeout
- Added signed Razorpay payment.failed handling. It resolves the exact parent payment attempt by provider order ID and verifies amount, INR currency and payment ID before recording a payment-level failure event. It does not mark the Razorpay Order-level attempt terminal.
- Exact repeated failure callbacks are idempotent. A failure after capture or conflicting payment identity is recorded for operator attention without downgrading the captured attempt; later payment attempts on the same order remain eligible for capture.
- Customers retry against the same Razorpay Order and local idempotency key. A later payment.captured event for a new payment entity on that order remains eligible to settle the parent and child orders.
- Added payment.failed to the supported webhook envelope, focused policy coverage and the Razorpay setup/acceptance checklist. Tests are authored but not executed; provider sandbox acceptance remains pending.

## Section D P288–P290 consolidated source closeout — 2026-12-03
- Consolidated closeout scope covers P288 marketplace/Razorpay, P289 dispatch and P290 carrier/driver workflows. P289 source capabilities were reviewed; this phase adds no new dispatch feature claim beyond the existing route preview, driver assignment/reassignment and dispatch board implementation.
- P288 hardening: transfer webhooks, capture callbacks and polling now correlate exact transfer ID, source payment, Linked Account, amount, INR currency and parent/child/store/user metadata; cumulative reversal totals are persisted monotonically across all paths. Definitively failed transfers are surfaced separately and do not require seller reversal before a valid customer refund; contradictory or stale terminal events remain blocked for operator review.
- P288 hardening: reversal execution verifies the provider transfer and cumulative reversed balance before creating/replaying a reversal; provider-verified cumulative totals are used as the baseline and confirmed reversals remain idempotent.
- P288 hardening: refund polling now requires exact refund ID/note, payment ID, amount and INR currency before confirming/failing a local refund; mismatches remain operator-attention cases.
- P288 checkout retry: Razorpay payment.failed callbacks are recorded as payment-level events without terminalizing the parent-order attempt. Customers retry against the same provider order and idempotency key; a later capture for that order remains valid, while a failure after capture cannot downgrade it.
- The acceptance matrix now includes transfer identity/state ordering, refund polling identity, same-order payment retry, and the focused transfer policy test.
- Source changes are grouped in one Section D closeout squash commit. Unit tests are authored, not executed; local migrations/rollback, API/mobile builds, PostgreSQL RLS/concurrency, Razorpay Route, SMS/carrier sandboxes, physical Android/iOS and browser/mobile E2E remain unverified.
- Section D source implementation is complete under the user's agreed criteria. Local typecheck/build, tests, migrations, PostgreSQL/RLS, provider sandbox and device validation are deferred and do not block Section E. Production certification remains separate.

## Current Section D acceptance status — 2026-12-03
- **Active scope:** Section E P291–P294 is authorized. P291 and P292 source implementation delivered; Section D local validation remains deferred and is not a blocker for source implementation.
- **P288 source:** Razorpay Route parent-order checkout, seller Linked Account allocation snapshots, commission, signed capture/refund/transfer webhook handling, parent refund-case correlation, seller transfer reversal ledger, reconciliation and customer marketplace discovery/cart/order/cancellation flows are present in source. Seller approval remains mandatory before platform refund execution.
- **P289 source:** operator-controlled dispatch board, workload-aware driver ordering, route preview and manual assignment/reassignment are delivered. Traffic-aware routing and shift-calendar automation are future enhancements, not evidence of provider/device acceptance.
- **P290 source:** recipient OTP/POD, carrier booking/tracking/label adapter, unknown-outcome reconciliation, normalized signed carrier webhooks, background/offline GPS buffering and duplicate-event protection are present in source.
- Earlier interim notes below that describe later-delivered capabilities as still-open source gaps are historical snapshots. Later closeout addenda supersede them. Provider, database, runtime and device acceptance remains NOT VERIFIED.
- Razorpay webhook subscriptions must include `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`, `transfer.processed`, `transfer.failed` and `transfer.reversed`.
- The cumulative transfer-reversal accounting correction and focused regression tests are committed; the tests have not been executed.
- No P288/P289/P290 phase is production-certified. Do not start P291 or Section E until every applicable acceptance gate has evidence.

## P288/P290 remediation update (2026-12-03)
- P290 source: recipient OTP challenge with HMAC digest, five-minute expiry, five-attempt lockout and one-time verification; delivery POD endpoint now requires OTP.
- P290 mobile: Expo background location task, active-delivery scoping, OS background permission and Android foreground-service notification.
- SMS adapter and hash secret require deployment configuration. Local API/mobile builds, DB migration/RLS, SMS sandbox and device acceptance remain deferred.
- P288 now persists a parent refund case and correlates each store cancellation request to its parent child order; store approval/refund confirmation remains authoritative and atomic parent PSP refund is still open. Online checkout still uses separate child payment sessions; aggregated PSP split settlement requires a named PSP integration.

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
| GAP-082 | High | OPEN | Valuation is an estimated latest effective supplier-price proxy; perpetual cost layers, weighted-average/FIFO, landed-cost allocation, currency handling and GL posting remain unimplemented. | P29 |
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
| GAP-133 | Critical | OPEN | Customer checkout, server order creation, idempotency, stock reservation, order lifecycle and payment integration are not implemented. | P21 |
| GAP-134 | High | PARTIAL | Delivery/pickup selection and delivery address snapshots are delivered; serviceability, fee calculation, pickup/delivery slots, capacity and cut-off policies remain. | P21/P28 |
| GAP-135 | Medium | OPEN | Custom domain onboarding, DNS verification, SSL certificate lifecycle and tenant domain routing are not implemented. | P30 |
| GAP-136 | Medium | PARTIAL | SEO title/description metadata exists; SSR/prerendering, canonical URLs, sitemap, robots policy and structured product data remain. | P20/P30 |
| GAP-137 | High | OPEN | Public catalogue price/stock responses need runtime performance, cache invalidation, pagination and concurrent inventory validation. | CI/release gate |
| GAP-138 | High | OPEN | Storefront migration/API/RLS/public cross-tenant isolation and browser responsive tests have not been executed. | CI/release gate |

P20 storefront stock is informational and not reserved. The browser cart is transient and its total is an estimate; the server must recalculate price/tax and reserve stock in P21 before accepting an order.


## P21 — Commerce Engine gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-139 | Critical | PARTIAL | Authenticated and guest OTP checkout create server-priced orders with stock reservation, verified contact and guest order tracking. P261/P264 add hosted payment sessions; P266 adds cancellation/return and full-refund workflows; P267 adds signed chargeback webhook ingestion, dispute evidence references and store/customer case views. Named PSP certification, partial refunds, return restocking, chargeback ledger posting, evidence file retention and full runtime acceptance remain. | P258/P261/P262/P264/P266/P267 |
| GAP-140 | Critical | PARTIAL | Online payment attempt records and signed confirmation/failure callback exist; provider SDK/session/redirect initiation, refund and chargeback integration are not implemented. | P21/P29 |
| GAP-141 | High | PARTIAL | Shared server-side promotion calculation and coupon application are integrated into POS and mobile single-store ecommerce/marketplace checkout APIs; web storefront checkout UI and multi-store parent-order coupon allocation remain | GR-09 / GR-10 |
| GAP-142 | High | OPEN | Delivery serviceability, delivery fee calculation, zones, pickup/delivery slot capacity, cutoff and holiday calendars are not implemented. | P21/P28 |
| GAP-143 | High | OPEN | Reservation expiry worker, payment timeout reconciliation and automatic order cancellation/release are not implemented. | P21 |
| GAP-144 | High | PARTIAL | Checkout selects one fulfilment location able to satisfy all lines; split-location allocation, partial fulfilment and substitutions remain. | P21/P27 |
| GAP-145 | High | OPEN | Commerce orders/payment ledger are separate from POS billing bills and general ledger; unified invoice, tax reporting and accounting postings remain. | P29 |
| GAP-146 | Medium | PARTIAL | Tenant-scoped authenticated customer address CRUD, selection, default management and storefront checkout integration are implemented. P260 adds customer order-update preferences and transactional outbox notifications to verified email/SMS contacts. Address geocoding/verification, push messaging and privacy lifecycle remain. | P259/P260 |
| GAP-147 | High | PARTIAL | Web and Expo customer apps support guest OTP checkout, guest order tracking/cancellation, identity linking and tenant/store-scoped sessions. Authenticated and guest clients can open hosted payment sessions, verify server status and request cancellation/return with a reason. Store review and refund evidence are exposed; named PSP/device certification, partial refunds, return restocking, chargebacks and full runtime acceptance remain. | P258/P261/P262/P263/P264/P266 |
| GAP-148 | High | OPEN | PostgreSQL migration, cart/order ownership, tenant RLS, advisory-lock idempotency, reservation concurrency, payment callback and order transition tests have not been executed. | CI/release gate |

P21 orders reserve inventory at checkout. Stock is issued only when the store marks the order completed; payment success alone does not issue stock. Delivery fees are zero until a trusted fee engine exists. A recorded payment attempt is not a provider checkout session and must not be presented to customers as a completed payment.

## P22 — Customer Mobile App gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-149 | Medium | PARTIAL | Invite-only customer registration and password-reset APIs are available; self-serve public registration is intentionally disabled and email/SMS delivery is not yet operational | P24 |
| GAP-150 | High | PARTIAL | Common Expo customer app source is delivered; dependency install, Expo builds, device validation and end-to-end verification remain | CI / P24 |
| GAP-151 | High | PARTIAL | Public cross-tenant marketplace store search, city/state/postal filters, optional radius sorting, store detail, hours summary and mobile store selection are implemented; geo enrichment, scalable search indexing/caching and full serviceability qualification remain | P25 / P28 |
| GAP-152 | High | PARTIAL | Persistent cart and checkout are integrated in mobile source; runtime concurrency, stock-race and server checkout integration tests remain | P24 |
| GAP-153 | High | PARTIAL | P261 adds provider-neutral signed hosted-checkout sessions and an HTTPS-origin allowlist. P263/P264 add authenticated and guest web/Expo launch and server-status continuity. P265 adds audited session renewal/expiry. P266 adds full-order refund dispatch and signed refund confirmation. P267 adds signed dispute webhook, provider event idempotency, evidence deadline/hash controls and customer/store dispute views. Provider alone sets won/lost; named PSP certification, partial refunds, evidence blob retention, chargeback ledger posting and automated late-capture refund execution remain. | P26/P29/P261/P262/P263/P264/P265/P266/P267 |
| GAP-154 | Medium | PARTIAL | Customer profile and saved-address CRUD APIs/UI exist; web checkout now accepts delivery address and slot. Address verification/geocoding, saved-address selection, authoritative serviceability UX and address validation remain. | P258 |
| GAP-155 | Medium | PARTIAL | P260 exposes customer order-update and promotional email preferences and queues idempotent lifecycle messages to verified active contacts. P262 verifies guest email/SMS before creating a customer contact; alternate-channel transactional fallback requires a separate explicit opt-in. Existing worker/provider configuration remains deployment-dependent; push token registration, Expo push, delivery UX and live provider acceptance remain. | P24/P260/P262 |
| GAP-156 | Medium | PARTIAL | Shared Expo source now supports tenant build profiles, dynamic app IDs, build-time themes and deep-link route handling; production tenant assets, signing and platform qualification remain | P23 / CI |


## P23 — Branded Tenant Mobile gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-157 | High | OPEN | Tenant branding profile is supplied as JSON; superadmin branding editor, asset upload, review/approval and tenant-specific build job management APIs are not implemented | P30 |
| GAP-158 | High | PARTIAL | Dynamic Expo app identifiers and optional app-link declarations are implemented; EAS project ownership, signing credentials, App Store/Play listing, submission and release automation remain | P30 |
| GAP-159 | High | PARTIAL | Custom scheme/HTTPS route parsing and native association templates exist; per-domain assetlinks/AASA hosting, real signing fingerprints and physical-device verified-link qualification remain | P30 / CI |
| GAP-160 | High | OPEN | Android/iOS Expo prebuild, native compilation, EAS build, signing, installation and app-store review have not been executed | CI / release gate |
| GAP-161 | Medium | PARTIAL | Tenant name, colour and tenant slug are build-time configurable; production tenant logo/splash asset library, localization/legal content and accessibility qualification remain | P30 |
| GAP-162 | Medium | OPEN | Automated multi-tenant branded build matrix, app identifier collision checks across all tenants and release artifact inventory are not connected to CI | P30 |


## P24 — Customer Experience gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-163 | High | PARTIAL | Customer invite acceptance, tenant membership, least-privilege customer role and authenticated existing-account linking are implemented; admin invitation UX and invitation delivery remain | P24 / P30 |
| GAP-164 | High | PARTIAL | Password reset token issue/consume and session revocation are implemented; secure notification worker, email/SMS provider, abuse monitoring and recovery verification remain | P24 / P30 |
| GAP-165 | Medium | PARTIAL | Profile and address CRUD APIs/UI are implemented; address geocoding, serviceability validation, multiple address selection at checkout and default-address UX polish remain | P24 / P25 |
| GAP-166 | Medium | PARTIAL | Versioned consent records, preferences, data export and deletion request are implemented; legal policy review, retention schedule, deletion workflow and auditable completion remain | P24 / P30 |
| GAP-167 | Medium | OPEN | Push device-token registration, Expo push provider, delivery worker, retries and order lifecycle notifications are not implemented | P24 / P30 |
| GAP-168 | High | OPEN | PostgreSQL migration apply/rollback, cross-tenant isolation, invitation replay, reset-token expiry/reuse, address ownership and mobile end-to-end tests remain unexecuted | CI / release gate |


## P25 — Store Discovery gaps (added 2026-11-25)
| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-169 | High | PARTIAL | Store discovery API and mobile listing are implemented; admin UI for managing marketplace visibility, categories, service cities/postal codes, radius and featured status is not available | P25 / P30 |
| GAP-170 | High | PARTIAL | Delivery service-area profile and approximate distance/radius hints are implemented; authoritative checkout serviceability enforcement, postal validation and delivery capacity are pending | P25 / P28 |
| GAP-171 | Medium | PARTIAL | Published store operating-hour summaries and current-open calculation are exposed; store-hours CRUD, holiday overrides, special closures and overnight-hour semantics remain incomplete | P25 / P30 |
| GAP-172 | High | OPEN | Store address geocoding, coordinate validation, customer location permission flow and verified distance accuracy have not been implemented or tested | P25 / P28 |
| GAP-173 | Medium | OPEN | Cross-tenant discovery currently scans active tenant storefronts sequentially; shared search index, caching, ranking analytics and large-market scale testing remain | P25 / P30 |
| GAP-174 | High | OPEN | PostgreSQL discovery migration, cross-tenant public listing, tenant RLS, geo-distance, postal/service-area filters and mobile discovery E2E tests remain unexecuted | CI / release gate |


## P26 — Marketplace Ordering gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-175 | High | PARTIAL | Authenticated existing-account invitation linking is implemented with contact match and transactional membership/profile writes; database concurrency, RLS isolation, invitation replay and production identity verification tests remain | P26 / CI |
| GAP-176 | High | PARTIAL | Common customer app now connects marketplace discovery to the existing single-store catalogue/cart/COD checkout/order tracking flow; web storefront checkout continuity and complete cross-client runtime verification remain | P26 |
| GAP-177 | Critical | OPEN | Provider-specific PSP session creation, SDK/redirect/deep-link return, payment polling/reconciliation, refunds and chargebacks are not implemented; signed callback adapter alone is not a checkout session | P26 / P29 |
| GAP-178 | High | OPEN | Authoritative delivery address validation, postal/geofence zones, fees, slots, capacity, cut-off and holiday enforcement remain; P25 discovery hints are informational only | P28 |
| GAP-179 | High | OPEN | PostgreSQL invitation/linking concurrency and RLS, commerce checkout/idempotency/reservation, API integration, Expo build/device journey and end-to-end marketplace tests remain unexecuted | CI / release gate |

P26 does not enable online payment without a real PSP session integration and does not represent discovery service-area hints as guaranteed delivery serviceability.


## P27 — Multi-store Ordering gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-180 | Critical | PARTIAL | Parent/child marketplace order saga and best-effort compensating cancellations are implemented; durable retry, outbox-driven recovery, stuck-preparing detection and operator reconciliation for failed compensation remain | P27 / P28 |
| GAP-181 | High | PARTIAL | Customer app supports saved carts across stores, consolidated COD delivery checkout and parent/child order tracking; native build, accessibility, app-restart and full device E2E verification remain | P27 / CI |
| GAP-182 | Critical | OPEN | Multi-store online payment allocation, one or more PSP sessions, split/partial capture, per-child payment state, refund allocation and chargeback reconciliation are not implemented | P27 / P29 |
| GAP-183 | High | OPEN | Delivery serviceability per store, multi-origin delivery fee aggregation, time-slot coordination, capacity, dispatch and shared tracking remain unavailable; P25 hints are not authoritative | P28 |
| GAP-184 | Medium | OPEN | Parent orders require a single currency; exchange-rate sourcing, multi-currency totals, FX rounding and settlement accounting are not implemented | P27 / P29 |
| GAP-185 | Medium | OPEN | Multi-store pickup orchestration, pickup slot coordination, store hand-off and COD pickup settlement are not supported | P27 / P28 |
| GAP-186 | Critical | OPEN | Parent/child migration apply/rollback, user RLS, cross-tenant membership isolation, concurrent idempotency, stock reservation and compensation failure-injection tests have not been executed | CI / release gate |
| GAP-187 | High | OPEN | Parent-order creation is a multi-tenant saga; process-crash recovery for `preparing` parents, durable orchestration/outbox, automated compensation retries and reconciliation worker remain | P27 / P30 |
| GAP-188 | Medium | OPEN | Store staff see their own child orders in the existing store queue; a parent marketplace order reference, cross-store support view and marketplace operations console are not implemented | P27 / P30 |

P27 explicitly rejects mixed currencies and restricts multi-store checkout to COD delivery. It does not claim atomic distributed transactions: child orders commit in tenant transactions and compensation is best-effort. Any failed compensation is persisted as `compensation_required=true` for follow-up.


## P28 — Delivery Platform gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-189 | Critical | PARTIAL | Delivery schema, serviceability, fee calculation, slot capacity reservation and lifecycle source are implemented; PostgreSQL migration/RLS, checkout transaction, concurrency and failure-injection tests remain unexecuted | CI / release gate |
| GAP-190 | High | PARTIAL | Customer mobile supports optional GPS, slot selection, fee preview and tracking in source; Expo dependency installation, native permissions, device GPS accuracy and checkout E2E remain unverified | P28 / CI |
| GAP-191 | High | OPEN | Store delivery configuration, zones, slots, driver assignment and delivery operations are API-only; admin dashboard/UI and role-aware workflows remain | P28 / P30 |
| GAP-192 | High | OPEN | No dedicated driver mobile app, driver onboarding, availability/shift management, offline driver workflow or background location tracking | P28 / P30 |
| GAP-193 | Medium | OPEN | Service zones support city, postal code and circular radius; arbitrary polygon/geofence editing, boundary validation and map drawing remain | P28 |
| GAP-194 | High | OPEN | Driver dispatch is manual; route optimization, multi-stop sequencing, workload balancing and dynamic reassignment automation remain | P28 / P30 |
| GAP-195 | High | OPEN | Proof of delivery via photo, signature, recipient OTP, timestamped evidence and dispute workflow is not implemented | P28 |
| GAP-196 | High | OPEN | Third-party carrier/last-mile integrations, label generation, carrier webhooks, rate shopping and settlement reconciliation are not implemented | P28 / P30 |
| GAP-197 | Medium | OPEN | Delivery push/SMS notifications, recurring slot calendar, holiday closures, cut-off rules and automated slot generation are not implemented | P28 / P30 |
| GAP-198 | High | OPEN | Multi-store parent orders retain independent store delivery legs; one courier collecting from multiple stores and consolidated route/ETA coordination remain | P28 |

P28 delivery checkout requires an enabled store delivery profile and an active matching service zone. It does not treat P25 discovery hints as authoritative. Slot capacity is reserved transactionally where a slot is selected, and can be made mandatory per store. GPS coordinates are required for radius, maximum-distance and per-kilometre fee policies; city/postal zones can work without GPS.

| GAP-199 | High | OPEN | Delivery-fee tax classification, GST treatment, invoice presentation and accounting allocation are not yet modeled as a dedicated taxable charge component | P29 |


## P29 — Integrated Finance gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-200 | Critical | PARTIAL | Tenant-scoped chart of accounts, fiscal periods, double-entry journals, source posting, GST ledgers, supplier AP, settlement and commission journals are implemented in source; migration/RLS/trigger and live ledger verification remain | CI / release gate |
| GAP-201 | High | OPEN | POS and completed/paid commerce source journals are manually initiated through finance APIs; transactional outbox events and automatic posting/retry/reconciliation are not implemented | P29 / P30 |
| GAP-202 | High | OPEN | Finance is API-only because no admin web application exists; chart editor, journal workbench, supplier invoice/payment, settlement reconciliation and finance dashboard UI remain | P29 / P30 |
| GAP-203 | High | PARTIAL | CGST/SGST/IGST/cess output/input ledgers and basic inward/outward GST summary are implemented; statutory GSTR-1/3B preparation, filing, HSN/SAC summaries, reverse charge and e-invoice/e-waybill remain | P29 / P30 |
| GAP-204 | High | PARTIAL | Supplier invoice posting and partial/full payable settlement are implemented; PO/GRN three-way matching, landed cost allocation, supplier credit/debit notes, TDS and approval workflows remain | P29 |
| GAP-205 | High | PARTIAL | PSP settlement batches validate confirmed payment allocations and reconcile net/fees/tax to bank and PSP clearing; partial settlements, statement ingestion, auto matching, bank feeds, chargebacks and disputes remain | P29 / P30 |
| GAP-206 | Critical | PARTIAL | Warehouse stock-quantity-verified valuation snapshots and GL adjustments are implemented; FIFO cost layers, weighted-average moving cost engine, automatic COGS, landed costs and stock-cost reconciliation remain | P29 |
| GAP-207 | Medium | PARTIAL | Effective-dated marketplace commission policies, per-child-order accrual and payout journals are implemented; platform-side consolidated commission revenue and cross-tenant settlement remain | P29 / P30 |
| GAP-208 | High | OPEN | Tenant functional currency is locked and journals reject mixed currency; FX rates, currency conversion, realized/unrealized gains/losses and multi-currency settlement/consolidation are not implemented | P29 / P30 |
| GAP-209 | High | PARTIAL | Delivery profiles now support service tax codes and destination-state GST snapshots in checkout and finance postings; existing-store configuration, migration/runtime tests, tax code governance and refunds/credit-note adjustment remain | P29 / CI |
| GAP-210 | High | PARTIAL | Fiscal period close now blocks remaining draft journals and closed periods reject posting; bank/PSP/cash reconciliation gates, retained earnings closing journals and reopen approval controls remain | P29 |
| GAP-211 | High | PARTIAL | POS bill sales and confirmed POS refunds have source journals; completed/paid ecommerce orders and confirmed ecommerce refunds now use durable source posting events and automatic journal posting. Chargebacks, supplier credit notes and broader return/exchange reconciliation remain, along with runtime acceptance. | P29 / P30 / P272 |
| GAP-212 | Medium | PARTIAL | Reversal journals link to and reverse posted entries without mutating the original; approval workflow, reason codes, period-aware reversal policy and reversal-of-reversal controls remain | P29 |
| GAP-213 | High | OPEN | Accounting package exports (Tally/Zoho/other), GST return files, e-invoice, e-way bill and statutory filing/provider integrations remain | P29 / P30 |
| GAP-214 | Critical | PARTIAL | Durable tenant-scoped finance posting outbox, idempotent source events, SKIP LOCKED leased worker, append-only attempt history, bounded retries/dead letters, MFA operator requeue and missing-source reconciliation are implemented. PostgreSQL/RLS, multi-worker/restart, production alerting and runtime acceptance remain. | P29 / P30 / P272 |
| GAP-215 | Medium | PARTIAL | Outward POS and ecommerce GST summary now includes HSN/SAC, effective tax component rates, reverse-charge/treatment flags and supplier/place-of-supply states; input tax, statutory GSTR reconciliation and delivery-fee aggregation remain | GR-12 |
| GAP-216 | High | OPEN | Bank statement import, cash drawer/shift to GL reconciliation, automated matching and unreconciled-item ageing are not implemented | P29 / P30 |
| GAP-217 | Critical | PARTIAL | P273 captures GRN PO unit cost into tenant-scoped FIFO layers, consumes non-batch layers for issue/write-off/transfer-out, carries cost across transfers, and posts POS/ecommerce COGS only when issue quantities have complete same-currency cost evidence. Weighted-average roll-up, landed-cost/supplier-invoice variance, opening-stock intake/backfill, return COGS reversal and runtime acceptance remain | P29/P273 |
| GAP-218 | High | OPEN | Backend semantic typecheck, PostgreSQL migration/RLS/trigger tests, journal and source posting concurrency, supplier/settlement/valuation/commission API integration and finance E2E have not been run | CI / release gate |

P29 enforces one tenant functional currency. Stores and source transactions in another currency cannot be posted until FX support is implemented. Non-zero delivery fees now require a service tax code and effective destination-state service GST rate; existing stores must configure this before fee-bearing delivery checkout is used. P29 source posting is explicit/API initiated and does not claim automatic posting or live statutory compliance.


## P30 — SaaS Commercialization gaps (added 2026-11-25)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-219 | High | PARTIAL | Plan catalogue, normalized entitlements and usage-event enforcement are implemented; comprehensive middleware coverage for every feature/API and concurrent quota reservation remain | P30 / release |
| GAP-220 | High | PARTIAL | Subscription invoice and payment-attempt records plus signed callback confirmation are implemented; provider checkout/session creation, retries, refunds and automated reconciliation remain | P30 |
| GAP-221 | High | PARTIAL | P274/P275 add GST-calculated subscription invoices, renewal/dunning automation and credit-note/refund ledger settlement. P276 adds immediate upgrade proration invoices, downgrade credit notes and period-end plan changes. Hosted checkout, refund-provider, runtime and statutory acceptance remain | P30 / P274 / P275 / P276 |
| GAP-222 | High | PARTIAL | P275 adds a scheduled lifecycle worker for renewal invoices, overdue/grace transitions, trial expiry, period-end cancellation, tenant suspension and payment-triggered reactivation; provider/runtime and recovery acceptance remain pending. Tenant suspension/closure revokes only affected tenant-session access through GR-01 | P30 / GR-01 / P275 |
| GAP-223 | Medium | PARTIAL | Tenant domain registration and token verification APIs exist; DNS challenge automation, TLS issuance, routing and custom-domain activation remain | P30 |
| GAP-224 | High | PARTIAL | Initial superadmin overview UI and platform APIs exist; complete tenant/subscription/invoice/usage/health management UI and operational dashboards remain | P30 |
| GAP-225 | Critical | PARTIAL | P274 adds a platform-owned immutable GL, invoice/payment/credit-note/refund settlement journals, effective-dated SAC GST snapshots, place-of-supply CGST/SGST/IGST, GSTR-1 detail exports and an IRP/GSP submission queue with signed-result callbacks. P277 adds signed refund failure callbacks, failure audit and provider event/payload/entity replay protection. Live IRP/GSP/refund-provider connectivity, statutory filing/acceptance, e-invoice cancellation and final tax/legal sign-off remain | P274 / P277 / Finance / compliance |
| GAP-226 | High | OPEN | Subscription lifecycle, webhook, invoice, quota concurrency, PostgreSQL migration and superadmin browser workflows have not been runtime tested | CI / release gate |
| GAP-227 | Medium | PARTIAL | P275 queues idempotent transactional email notices for renewal invoices, due reminders, overdue/grace/suspension, trial expiry and reactivation through the existing notification outbox. Live email-provider delivery, template localization and runtime acceptance remain pending | P275 / notifications |


## Post-P30 runtime hardening findings (RH-01)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-228 | High | OPEN | Workspace declares pnpm but has no committed pnpm lockfile; dependency resolution is not fully reproducible and CI currently must install without frozen lockfile | CI / release gate |

The RH-01 source review corrected the P30 platform plan permission inheritance, repaired the payment-adapter secret example formatting, and aligned CI with pnpm 10 while adding API tests, documentation and static release-preflight steps. Runtime migration/API verification remains blocked until a PostgreSQL/Redis environment and dependencies are available.


## Post-P30 runtime hardening findings (RH-02)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-229 | High | PARTIAL | CI now declares frozen dependency installation and covers API, storefront, superadmin, POS and customer mobile source checks; these jobs cannot execute until GAP-228's committed lockfile is available, and runtime service-backed checks remain outstanding | CI / release gate |

RH-02 deliberately did not fabricate a pnpm lockfile. Corepack could not download pnpm 10.0.0 because registry DNS resolution failed (`EAI_AGAIN`). The dependency preflight now fails with an actionable message before install; after a maintainer commits the generated lockfile, CI must be rerun and failures remediated.


## Post-P30 runtime hardening findings (RH-03)

| ID | Severity | Status | Gap | Target |
|---|---|---|---|---|
| GAP-230 | Critical | PARTIAL | Ordered migration runner, checksum ledger and PostgreSQL/PostGIS + Redis CI service job are implemented; actual CI execution, SQL remediation, tenant RLS/immutability/rollback/concurrency tests and existing-database baseline validation remain unverified | CI / release gate |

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
| GAP-236 | Medium | OPEN | Organization invitation approval policy and approver workflow (optional tenant-configurable approval before invitation delivery); current delivery is direct to authorized organization managers | GR-12 |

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
| GAP-237 | High | PARTIAL | Store-scoped loyalty programmes, customer accounts, immutable ledger, MFA-protected adjustments, ecommerce/POS/mobile accrual and redemption, FIFO point lots, expiry, unpaid-cancellation reversal and cumulative ecommerce/POS partial-refund restoration are implemented. Multi-store wallet consolidation and local runtime/database/cross-channel acceptance remain. | P268/P269/P270/P271 |
| GAP-238 | Medium | PARTIAL | Store-specific referral codes, verified authenticated/guest code application, self-referral and existing-customer guards, and idempotent two-sided reward after the referred customer's first paid completed order are implemented. Device-level abuse scoring, reward reversal on refunds, campaign caps/analytics and multi-level referral controls remain. | P269/P270 |
| GAP-239 | Medium | PARTIAL | Configurable point expiry, FIFO unexpired balance calculation, batch expiry ledger entries, ecommerce/POS redemption restoration, campaign CRUD, five audience segments, award accrual/caps, store-admin campaign UI, aggregate net campaign reporting and proportional campaign-award clawback for confirmed ecommerce/POS refunds are implemented. Outstanding spent-point liability blocks redemption and offsets future earnings; expired points are waived, and already-offset earnings are not clawed back twice. PostgreSQL/RLS, concurrency, provider and cross-channel acceptance remain pending. | P270/P271 |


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


## P282 — Store accounting workspace (source implementation delivered; validation pending)
- Store Admin now exposes chart of accounts, fiscal periods, journals/post/reversal, supplier invoices/AP payments, settlement batches/reconciliation, trial balance, financial statements and GST summary.
- Sensitive posting, reversal, period close, supplier payment and settlement reconciliation routes require recent MFA.
- Reuses existing finance APIs/schema; no migration required. Runtime, MFA, typecheck/build and browser acceptance not run.
- Next: P283 — bank statement import, matching, FX and fiscal close.


## P283 — Bank reconciliation, FX and fiscal close (source implementation delivered; validation pending)
- Adds bank statement import with balance check/idempotency and conservative one-to-one matching to settlement batches/supplier payments; unmatched/ambiguous items stay open for operator review.
- Adds effective-dated FX rates and functional-currency supplier invoice/payment journals with realized FX gain/loss.
- Annual close posts P&L balances to retained earnings before closing; drafts block close.
- Migration/rollback, tenant RLS, permissions, APIs, Store Admin workflows, contract source and runbook added. Runtime, real bank file, accounting, typecheck/build and browser acceptance not run.
- Next: P284 — inventory valuation/costing and landed-cost variance.


## P284 — Inventory costing, landed costs and return COGS (source implementation delivered; validation pending)
- Weighted-average valuation now aggregates batch and non-batch FIFO layers, including remaining cost adjustments and FX conversion.
- Adds opening stock seeding, landed cost allocations, proportional cost-adjustment consumption, supplier invoice/PO variance match and apply, and POS return COGS reversal.
- Adds RLS migration/rollback, finance APIs/permissions, Store Admin workflows, contract source and runbook. PostgreSQL, trigger ordering, RLS, concurrency, typecheck/build and browser acceptance were not run.
- Section B P282–P284 source implementation complete; external/local acceptance remains.


| P285 | POS payment and hardware integrations | Source delivered - runtime/provider pending | Razorpay order adapter, idempotent attempt persistence, signature authorization, attempt history and tenant-RLS hardware profiles |







| P286 | POS advanced workflows and offline operations | Source delivered - runtime pending | Native GST receipt PDF export, component tax breakdown and explicit payment-pending/final invoice labeling; offline reconciliation and exchange/payment recovery foundations retained |
| P287 | Procurement and supplier operations | Source delivered - worker/runtime pending | Three-way PO/GRN/invoice matching, timezone-aware delivery calendars and supplier-portal booking, rebate agreements/accruals, document expiry email reminders and scheduled worker; binary upload provider, settlement journal and external integrations remain open |


## P289 implementation update — Delivery dispatch planning and workload visibility (2026-12-03)
- Added a tenant/store-scoped route-plan preview API for eligible queued/assigned/accepted delivery stops. It validates every requested stop, requires valid GPS coordinates from the persisted address snapshot, and computes a deterministic nearest-neighbour route with great-circle distance and sequence numbers. Preview is non-mutating; it never silently changes driver assignments or delivery states.
- Store driver listing now includes active delivery workload and queued/failed work counts, ordered by current workload to support fair manual dispatch and reassignment decisions.
- Fixed the existing delivery router's missing imports for `listStoreDrivers` and `closeDeliverySlot`, which previously caused route handlers to reference undefined symbols.
- Source contract coverage added for route ordering and empty routes. No schema migration required.
- P289 remains PARTIAL: a full Store Admin dispatch board, background traffic-aware routing, driver shift/availability capacity, and atomic automated multi-driver dispatch still require implementation. P290 GPS/POD/carrier integrations and P291 customer mobile completion remain untouched.
- Local PostgreSQL, API typecheck/build, browser UI and route accuracy acceptance are deferred; no runtime validation is claimed.


## P289 implementation update — Store Admin dispatch board (2026-12-03)
- Added a Delivery dispatch workspace to Store Admin with store-scoped delivery loading, status filtering, queue metrics, active driver workload, manual assignment/reassignment for eligible queued/assigned/failed deliveries, and route-preview visualization.
- Dispatcher supplies the origin coordinate; preview shows straight-line great-circle estimates and does not mutate assignments. Assignment uses the existing permission-protected service.
- P289 source scope is complete for operator-controlled dispatch, workload visibility, route preview and assignment/reassignment. Traffic-aware provider routing and shift-calendar automation are future enhancements; local validation remains deferred.
- P290 is next; P291 remains not started. Local build/typecheck, API integration, PostgreSQL/RLS and browser acceptance are deferred.


## P290 implementation update — Driver app, GPS and proof of delivery (2026-12-03)
- Added tenant-RLS append-only driver GPS events, assigned-driver authorization and coordinate/timestamp validation.
- Added atomic POD capture with recipient acknowledgement, typed signature, optional bounded photo evidence and delivery completion; customers can retrieve proof photos only for their own orders.
- Added printable internal package labels and per-tenant/per-carrier HMAC-signed webhook ingestion with replay/payload conflict checks and guarded delivery status mapping.
- Added a standalone Expo driver app with login/MFA, assigned jobs, status transitions, foreground GPS sharing and POD photo/signature capture.
- Carrier booking/paid label purchasing still needs carrier-specific adapters and credentials. Background GPS and object-store photo scaling remain deployment decisions. Local validation is deferred.


## P288/P290 consolidated implementation update — 2026-12-03
- P288: marketplace checkout now supports online child-order payments and pickup fulfilment; store-wise payment allocations are persisted; parent totals support explicit configured FX conversion with per-child rate/source snapshots; parent payment status is derived from child orders; parent cancellation requests fan out to each store's existing cancellation/refund approval lifecycle; durable saga attempt records and a recovery worker retry incomplete compensation.
- P290: added provider-neutral carrier shipment creation, durable idempotency/outcome state, tracking refresh and carrier-label retrieval with HTTPS/origin/content-type/size guards. Existing signed carrier webhooks remain active.
- Deployment configuration: MARKETPLACE_FX_RATES_JSON and DELIVERY_CARRIER_ADAPTERS_JSON must be configured through the deployment secret manager. See docs/roadmap/SECTION-D-P288-P290.md for adapter contracts.
- P288/P290 source implementation is consolidated in one Git commit. Provider-specific live carrier credentials/sandbox acceptance and external FX feed configuration remain deployment dependencies. Local TypeScript/build, PostgreSQL migration/RLS, payment/refund callback, carrier sandbox and browser/mobile E2E validation were not run. GitHub Actions remain manually disabled.


## P288/P290 Razorpay Route and delivery closeout implementation — 2026-12-03
- P288 source adds a Razorpay Route marketplace parent-payment path: one INR Razorpay Order for the parent checkout with seller Linked Account transfers embedded in the order, platform commission in basis points, persisted allocation snapshots, parent payment attempts, transfer reconciliation and signed webhook idempotency.
- Superadmin can map tenant/store records to pre-onboarded Razorpay Route Linked Account IDs under recent MFA and dedicated platform permissions. Linked Account KYC/onboarding itself remains a Razorpay Dashboard/provider process; this code does not create or certify seller accounts.
- Marketplace child orders are now created without separate child checkout sessions when the parent payment method is online; they are marked online/pending and are marked paid only after the signed parent payment capture webhook.
- Store-approved cancellation/return refund intents are aggregated into one parent Razorpay refund. Linked Account transfers are reversed first, bounded by remaining transferred amount. Parent refund status is confirmed only by signed Razorpay refund webhook; provider ambiguity/failure is retained for operator attention.
- P290 retains recipient OTP-secured POD, background GPS task and carrier adapter/webhook lifecycle. SMS/carrier credentials, Route activation, linked-account onboarding, sandbox testing and real-device validation remain external acceptance gates.
- Required secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, DELIVERY_OTP_HASH_SECRET, DELIVERY_OTP_SMS_ADAPTER_JSON and DELIVERY_CARRIER_ADAPTERS_JSON. Do not expose secrets to clients.
- New APIs and operational prerequisites are documented in docs/runbooks/P288-P290-razorpay-route.md.
- No global gap counts are recalculated and no gap is marked RESOLVED. Local migrations/rollback, PostgreSQL/RLS, typecheck/build, Razorpay Route sandbox, webhook/refund/reversal concurrency, SMS/carrier sandbox, Android/iOS background GPS and browser/mobile E2E remain deferred and must be executed before production certification.


## P288/P290 follow-up recovery controls
- Added a recent-MFA Superadmin Razorpay reconciliation endpoint for ambiguous order creation, missed capture callbacks and provider refund terminal-state recovery. Exact provider matching prevents replacement-order creation.
- Payment reconciliation validates order amount/currency/receipt, discovers a single captured payment, matches seller transfers by exact transfer ID, source payment, Linked Account, amount, INR currency and parent/child/store/user notes, and persists cumulative reversal totals monotonically.
- The customer-facing multi-store marketplace, customer cancellation/refund history and per-store approval/refund status, carrier unknown-create lookup, offline GPS buffering/replay and provider reversal ambiguity recovery were completed in later P288/P290 source updates below and the consolidated closeout addendum above. Local/provider/device validation and external onboarding remain deferred. Section E stays blocked pending acceptance evidence.


## P288 customer multi-store storefront
- Added the `/marketplace` storefront experience: discovery, product browsing, multi-tenant customer carts, multi-store parent checkout, delivery/pickup, COD/online payment selection, Razorpay Checkout launch and marketplace order history.
- Added customer-scoped marketplace cart endpoints. They provision tenant-scoped commerce customers/carts for an authenticated marketplace shopper without requiring a seller tenant staff membership, while retaining store publication/marketplace visibility and cart ownership checks.
- Checkout and payment idempotency keys are retained across browser-session retries. Later P288/P290 updates add carrier unknown-create lookup, GPS offline queue/replay and provider reversal ambiguity recovery. Customer order detail now exposes per-store fulfilment, cancellation/refund case history, store approval status and payment refund status. Local validation and provider/device certification remain deferred.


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


## P288 parent transfer-reversal recovery
- Added durable reversal ledger rows per refund case and seller transfer, with stable idempotency keys, provider reversal IDs, status and response evidence.
- Superadmin payment reconciliation recovers provider reversal outcomes by exact parent refund and transfer identifiers, validates amount, and updates aggregate reversed amounts only once after confirmation. Capture callbacks, transfer webhooks and polling also persist the provider cumulative reversal total monotonically. Existing refund execution resumes the same ledger rows and provider idempotency keys.
- Migration: `202612030007-marketplace-transfer-reversal-ledger.sql`. Remaining work is local/provider/device acceptance; Section E remains blocked.


## P288 reversal ledger safety and concurrency
- Each reversal row stores `transfer_reversed_before_minor`, the provider-verified transfer balance before that reversal was requested. A reversal is not marked confirmed until the provider reversal is terminal and `GET /v1/transfers/:id` reports cumulative `amount_reversed` at least equal to the stored baseline plus this reversal amount.
- Transfer aggregate reversal totals are set from the provider's cumulative amount, not incremented from a webhook and then incremented a second time by reconciliation. This avoids double-counting when the signed transfer webhook arrives before the reconciliation call.
- Parent refund amount reservation is serialized with a parent-order advisory lock and rechecked inside the reservation transaction. Concurrent partial refunds cannot independently pass against the same remaining parent balance.


## P288 reversal ledger hardening (2026-12-03)
- Added a pre-reversal provider balance snapshot and require the provider's cumulative transfer `amount_reversed` to reach the expected baseline + reversal amount before marking a reversal confirmed.
- Transfer aggregates now reconcile from the provider cumulative amount, avoiding double increments when webhook and polling recovery race.
- Parent refund reservation now serializes by parent order and rechecks the total under lock, preventing concurrent partial refunds from exceeding the parent payment balance.


## P288 customer order and seller-transfer guard
- Added parent order details with seller child orders, delivery/tracking status, recent events and idempotent all-store cancellation/refund requests. Seller cancellation/refund approval and Superadmin parent refund execution remain mandatory.
- Webhook and operator reconciliation now require exact seller linked-account + amount + currency matching. Failed/unknown/mismatched transfers create unresolved attention events; parent refunds remain blocked until reconciliation resolves the event and all expected transfers are settled.


## P288 scheduled reconciliation worker
- Added a bounded polling worker for ambiguous parent-order creation, missed capture callbacks, transfer settlement/mismatch, reversal ledger and refund recovery. It uses `reconciliation_checked_at` checkpoints to avoid hot loops and persisted provider idempotency keys to prevent duplicate operations.
- Start with `pnpm --dir backend/api run marketplace:razorpay-reconciliation-worker`; `--once` is available for a single batch. A process supervisor must keep it running in production.
- Added migration `202612030008-marketplace-reconciliation-checkpoint.sql` and rollback.


## P290 carrier webhook normalization
- Added tenant/carrier-specific dotted webhook field mapping and provider status normalization through `DELIVERY_CARRIER_ADAPTERS_JSON`. HMAC validation still precedes normalization; canonical delivery transition and event idempotency rules remain enforced.
- Remaining work is populating/validating each carrier's official field map, status map, lookup and idempotency capabilities in the provider sandbox.


## Superadmin Route operations UI
- Added the Superadmin `marketplace-route` tab for loading and editing tenant/store Razorpay Linked Account mappings and commission basis points.
- The panel exposes the recent-MFA parent-order reconciliation endpoint and approved parent refund execution endpoint. It requires platform marketplace route read/manage permissions.
- Razorpay seller account onboarding/KYC remains an external Dashboard process; the UI only maps the provider-issued Linked Account ID and does not simulate onboarding.


## Carrier ambiguous-create safety note
- Any timeout, network exception, malformed success response or ambiguous provider response after the carrier create request starts is persisted as `outcome_unknown`, not `failed`. The next attempt must perform provider reference lookup or use the same provider-confirmed idempotency key. It must not issue a new uncorrelated shipment booking.


## P288/P290 follow-up source audit — Razorpay reversal webhook monotonicity (2026-12-03)
- Corrected the signed transfer webhook path to validate cumulative `amount_reversed` against the original transfer amount and previously accepted aggregate.
- Missing or invalid reversal totals are flagged for operator attention without changing the aggregate; out-of-order lower totals are ignored; accepted totals update monotonically.
- Added focused source regression tests. No tests/build/database/provider acceptance is claimed; Section D remains active and P291/Section E remain blocked.


## P288 follow-up source audit — Razorpay webhook envelope (2026-12-03)
- Added pre-persistence validation for the Razorpay event ID and supported event discriminator; entity selection now follows the event family and malformed JSON is handled as a client error.
- Regression tests authored but not executed. Section D acceptance remains active; P291/Section E remain blocked.


## P290 follow-up source audit — OTP/POD completion authority (2026-12-03)
- Prevented generic operator/driver transitions from setting delivery status to delivered without OTP-verified POD.
- Carrier delivered webhooks are retained in the carrier event ledger as awaiting_recipient_proof and no longer complete delivery directly.
- Regression tests authored but not executed. P288–P290 acceptance remains active.


## P290 follow-up source audit — carrier webhook envelope (2026-12-03)
- Validate carrier event IDs and normalized tracking/status fields before deduplication ledger writes.
- Signature verification must remain over the exact raw request body before payload normalization. Tests authored but not executed.


## P290 follow-up source audit — exact raw carrier HMAC input (2026-12-03)
- Carrier webhook ingestion now requires the original Express-captured request bytes and fails closed when `rawBody` is absent; reconstructed `JSON.stringify(req.body)` is no longer accepted as a signature input.
- HMAC verification remains timing-safe and precedes carrier payload normalization. Carrier codes are bounded/prototype-name guarded and webhook secrets must be non-empty strings.
- Focused route/runtime verification is not executed. Section D acceptance remains active; P291/Section E remain blocked.


## P288 follow-up source audit — refund webhook identity and terminal-state integrity (2026-12-03)
- Razorpay refund callbacks now validate provider payment ID, exact minor-unit amount and INR currency against the persisted marketplace refund before any parent/child refund state is changed.
- Repeated matching terminal events are idempotent. Conflicting processed/failed terminal callbacks do not overwrite the refund terminal state or refunded aggregate; the case is marked attention_required. Invalid identity/amount/currency is also held for operator review.
- Added pure policy regression tests. Tests/build/database/provider sandbox acceptance were not run; Section D remains active and P291/Section E remain blocked.


## P288 follow-up source audit — payment capture attempt correlation (2026-12-03)
- Razorpay `payment.captured` callbacks now lock the parent order and select the payment attempt by the exact provider order ID instead of taking the first attempt for the parent. Refund/transfer events no longer depend on an arbitrary payment-attempt row.
- A duplicate capture for the same payment is idempotent. Captures after a failed attempt, conflicting payment IDs or a second captured attempt are recorded as operator-attention events and do not confirm child orders.
- Added pure policy regression tests. Execution, TypeScript build, database concurrency and Razorpay sandbox acceptance were not run; Section D remains active and P291/Section E remain blocked.


## P290 follow-up source audit — OTP challenge supersession race (2026-12-03)
- New OTP issuance now expires previous `sent`, `sending` and `locked` challenges. SMS completion can activate only a challenge that remains in `sending`; a late provider response cannot reactivate an expired/superseded OTP.
- SMS failure updates are conditional on the challenge still being in `sending`, preserving the superseded/expired state. Added focused challenge-state policy coverage.
- Tests/build, SMS provider delayed-response simulation and database concurrency acceptance were not run. Section D remains active; P291/Section E remain blocked.


## P290 follow-up source audit — concurrent carrier webhook deduplication (2026-12-03)
- Carrier webhook processing now acquires a transaction-scoped advisory lock keyed by tenant, carrier and event ID before checking the deduplication ledger. Concurrent deliveries of the same event are serialized so the second request sees and returns the first persisted outcome rather than racing into a unique-key insert failure.
- Conflicting payload reuse remains rejected by the existing payload hash check. Database concurrency/provider retry acceptance was not run; Section D remains active and P291/Section E remain blocked.


## P321 — Exact supplier invoice / PO / GRN matching (2026-12-03)
- Hardened supplier invoice line matching with integer-only decimal arithmetic for PO unit-price conversion, invoice extended value and signed price variance; removed floating-point Number conversions from quantity aggregation and PO price conversion.
- Prevents rematching an already-linked invoice line to a different PO line; exact same request is replay-safe. Match updates are conditional and report a conflict if a concurrent writer wins.
- Retains supplier/currency/status checks, cumulative invoice match quantity cap against received PO quantity, and exact invoice taxable-line value verification.
- Added arithmetic contract tests for half-up conversion, positive/negative variance and invalid input. Tests and database concurrency remain user-deferred; GAP-204 remains PARTIAL pending full GRN-level allocation and credit-note workflows.


## P322 — Supplier invoice GRN-level allocation (2026-12-03)
- Added MFA-protected posted invoice-line to completed PO goods-receipt line allocation using existing immutable `procurement.supplier_invoice_receipt_matches` evidence table; posted invoice ledger lines remain immutable.
- Validates tenant, supplier, currency, PO linkage, receipt completion and accepted quantity for quality-controlled GRNs (received quantity otherwise). Cumulative allocations cannot exceed accepted GRN quantity or declared invoice quantity.
- Adds idempotency fingerprint, exact P321 integer price-variance calculation, and receipt-allocation read API. Local migration/runtime/build/test and PostgreSQL/RLS/concurrency execution remain deferred.


## P323 — Supplier credit notes and AP reconciliation (2026-12-03)
- Added MFA-protected supplier credit note issue/read APIs tied to P322 accepted-GRN match evidence. Credit quantity and taxable value are derived from matched quantity and invoice unit price; credit caps prevent exceeding matched receipt or original invoice-line value.
- Posted balanced journals reverse the original expense/asset and input GST, debit trade payables, and classify excess credit on already-paid invoices as supplier advances. Original invoice FX snapshot is used.
- Added idempotency, immutable tenant-RLS credit note headers/lines and updated supplier payment balance calculations to deduct posted credits from invoice-currency and functional-currency outstanding balances.
- Migration/rollback and source implementation delivered; local PostgreSQL/RLS/concurrency/build/test acceptance remains user-deferred.


## P324 — Supplier credit note acceptance evidence (2026-12-03)
- Tightened P323 credit-note issuance: each credit allocation now requires P320 supplier-return receipt evidence showing supplier acceptance of the returned quantity; the accepted return item must match the original GRN match variant and supplier identity.
- Cumulative credit quantities are capped against both the matched GRN quantity and supplier-accepted return quantity. Immutable credit-note lines retain the supplier-return receipt-line evidence under a tenant-composite FK.
- API request schema, migration/rollback and tracker/gap documentation updated. Local PostgreSQL/RLS/build/test acceptance remains deferred.


## P325 — Supplier payment TDS withholding (2026-12-03)
- Added optional TDS withholding on supplier payments with section, base amount, basis-point rate, liability account and certificate reference. Withholding amount is calculated server-side using integer arithmetic.
- Supplier payment journal now credits net bank settlement and TDS liability separately while settling gross AP and preserving gross-basis realized FX calculation.
- Persisted TDS evidence and added request-fingerprint idempotency conflict protection. Local migration/build/test/PostgreSQL and statutory tax configuration/sign-off remain deferred.


## P326 — Supplier payment TDS contract correction (2026-12-03)
- Corrected P325 payment service input typing, supplier credit-note outstanding aggregation, legacy idempotency replay compatibility, zero-rounded withholding rejection, taxable-base database constraint and route digit validation.
- Added a corrective migration/rollback pair and documented the correction. Runtime migration/build/test acceptance remains deferred.


## P327 — Correct TDS migration and request validation (2026-12-03)
- Corrected the P326 migration/rollback to modify only the existing TDS consistency constraint; it no longer re-adds P325 columns or indexes.
- Corrected the TDS base amount route regex to match the existing finance minor-unit validators.
- This is a migration-chain corrective phase. Runtime migration/build/test execution remains deferred.


## P328 — Supplier finance operations UI (2026-12-03)
- Extended the existing Store Admin Accounting workspace with supplier invoice-to-GRN allocation, supplier credit note create/read workflows, and optional TDS capture during supplier payment.
- Added UI guidance for supplier-accepted return evidence and the existing MFA/permission-gated API contracts. UI runtime/browser acceptance remains user-deferred.


## P329 — Partial PSP settlement allocations (2026-12-03)
- Added optional per-source settlement allocation amounts; absent amounts consume the remaining unsettled balance. Allocations are capped against confirmed source amounts and all prior batches.
- Changed settlement source uniqueness from global-per-source to per-batch/source so partial settlements can span provider payouts. Replay checks include exact allocation amounts.
- Added migration/rollback and arithmetic contract tests. Provider statement ingestion, database concurrency and full runtime settlement acceptance remain deferred.


## P330 — Partial settlement replay correction (2026-12-03)
- Exact settlement replays now exclude the same settlement batch's existing allocations from the cumulative unsettled-source calculation; all other batches remain included.
- Existing batch identity and exact per-source amount comparison remains the replay conflict guard. Local database concurrency and provider acceptance remain deferred.


## P331 — Finance route and admin idempotency hardening (2026-12-03)
- Corrected the supplier payment TDS taxable-base validator to match standard numeric minor-unit input syntax.
- Store Admin rotates credit-note and GRN-match idempotency keys after successful submissions so subsequent operator actions do not collide with earlier payload fingerprints.
- Browser/build validation remains deferred.


## P332 — Section F cumulative source audit (2026-12-03)
- Audited Section F finance, commerce and delivery gap rows against delivered P189/P214/P273/P283/P298–P331 source changes.
- Corrected eleven gap descriptions/statuses to PARTIAL where source implementations now exist, without marking any gap RESOLVED or recalculating global counts.
- Updated Section F kickoff with P303–P331 scope and an explicit prioritized residual list. Section F remains in progress.


## P333 — Carrier adapter response and outcome hardening (2026-12-03)
- Added streamed bounded JSON response parsing (64 KiB), strict object-body validation and bounded carrier label streaming (5 MiB).
- Classified deterministic 4xx shipment-creation rejection separately from ambiguous 408/409/425/429/5xx outcomes, preserving reconciliation for ambiguous provider outcomes.
- Added carrier response/outcome contract coverage. Named carrier connectors, rate shopping, carrier settlement and runtime provider acceptance remain outstanding.


## P334 — Carrier empty error-response compatibility (2026-12-03)
- Allows empty non-2xx carrier responses to be classified by HTTP status (including 404 lookup misses and deterministic 4xx rejections); successful responses still require a bounded JSON object.
- Preserves rejection of malformed/oversized non-empty bodies and ambiguous outcome reconciliation. Runtime carrier contract acceptance remains deferred.


## P335 — Supplier debit-note claim lifecycle (2026-12-03)
- Added supplier debit-note claims against posted invoices, P322 GRN matches and P320 supplier-accepted return receipt lines. Claim values derive from invoice price/tax and accepted quantities are reserved across active claims.
- Added supplier acknowledgement/rejection, partial/full settlement by linking incoming posted supplier credit notes, append-only claim events, tenant RLS, idempotency and MFA-gated actions. Credit-note journal remains the sole AP/GST posting source to avoid duplicate accounting.
- Added migration/rollback and Store Admin-compatible APIs. Local migration/RLS/concurrency/build/test and supplier operational acceptance remain deferred.


## P336 — Supplier debit-note claim allocation correction (2026-12-03)
- Debit-note claim value caps now aggregate across all GRN matches for the same original invoice line, preventing split-receipt overclaim.
- Input-tax amount uses cumulative proportional rounding deltas across active claims, preventing repeated small claims from exceeding original invoice-line GST.
- Runtime database/build/test acceptance remains deferred.


## P337 — Supplier debit claim tax mutability correction (2026-12-03)
- Corrected the cumulative supplier debit claim tax accumulator to be mutable while computing the invoice-line cumulative rounding delta.
- Added a focused arithmetic contract for split claims summing to the original input tax. Execution remains user-deferred.


## P338 — Supplier debit-note claim database invariants (2026-12-03)
- Added database constraints for claim status/settled amount consistency, immutable claim identity and allowed state transitions.
- Added row-locking settlement overrun guard and append-only supplier credit-note settlement evidence. Migration/rollback delivered; PostgreSQL concurrency execution remains user-deferred.


## P339 — Supplier debit claim full-settlement transition (2026-12-03)
- Corrected the P338 state-transition guard to allow acknowledged→settled when one incoming supplier credit note fully settles the claim; partial settlement transitions remain unchanged.
- Migration source updated; runtime database acceptance remains deferred.


## P340 — Master gap register column correction (2026-12-03)
- Corrected the Section F gap register priority/status column placement for GAP-082, 142, 145, 178, 196, 201, 202, 204, 205, 208, 211 and 216.
- Restored High priority and set the actual status column to PARTIAL where source delivery is partial. No gap is marked RESOLVED and global totals are not recalculated.


## P341 — Marketplace parent-order delivery visibility rollup (2026-12-03)
- Added a normalized parent-level delivery summary derived from the existing independently authorized child-store delivery details.
- Exposes store-leg counts, statuses, tracking codes and delivery timestamps without claiming a shared courier, route or ETA.
- No cross-tenant delivery mutation or store ownership change is introduced. GAP-183/GAP-198 remain PARTIAL pending actual courier consolidation and serviceability orchestration.
- Validation execution remains owner-deferred.


## P342 — Marketplace multi-store delivery serviceability preflight (2026-12-03)
- Added per-child-store delivery quote preflight before parent saga creation, using marketplace pricing channel and the exact requested delivery slot.
- Validates service profile, address/zone/distance, COD, slot and delivery-tax prerequisites for every participating store. The existing checkout quote remains authoritative and performs the slot reservation.
- GAP-183/GAP-198 remain PARTIAL; shared courier, route/ETA and consolidated fee orchestration are not delivered.
- Validation execution remains owner-deferred.


## P343 — Supplier invoice maker-checker approval (2026-12-03)
- Newly created supplier invoices enter pending approval. A different user must approve/reject with a mandatory note and recent MFA; the creator cannot approve their own invoice.
- Supplier invoice payment is blocked until approval. Historical invoices are backfilled approved to avoid retroactively blocking existing payment workflows.
- Added tenant-scoped append-only approval evidence and rollback migration. Supplier payment approvals, statutory TDS controls and supplier portal workflow remain outstanding.
- GAP-204 remains PARTIAL; validation execution remains owner-deferred.


## P344 — Section F delivery gap status reconciliation (2026-12-03)
- Promoted GAP-183 from OPEN to PARTIAL based on P342 per-store delivery serviceability/quote preflight. Remaining shared fees, capacity/slot coordination and dispatch remain open.
- Kept GAP-198 OPEN because P341 adds customer visibility only; courier collection across stores and shared route/ETA orchestration are not implemented.
- Corrected P341/P342 descriptions to avoid overstating multi-store courier completion. No global totals recalculated.


## P345 — Marketplace delivery slot-window coordination (2026-12-03)
- Delivery quote now exposes the selected slot start/end timestamps. Multi-store marketplace preflight rejects partially selected slot sets and non-overlapping delivery windows before creating the parent-order saga.
- Each child checkout still owns and reserves its own slot capacity transactionally. Shared capacity pools, courier dispatch, route and ETA remain open.
- GAP-183 remains PARTIAL; GAP-198 remains OPEN. Validation execution remains owner-deferred.


## P346 — Supplier payment maker-checker approval (2026-12-03)
- Supplier payments require distinct-user MFA review before the existing payment posting service executes.
- Added idempotent requests, tenant-isolated queue, append-only review events and migration/rollback.
- GAP-204 remains PARTIAL pending statutory TDS governance, supplier portal workflow and local acceptance.


## P347–P362 cumulative continuation (source history reconciliation)
- P347–P351: effective-dated supplier TDS rules, rule-backed payment withholding, Store Admin approval/rule workbench and lower/nil certificate governance.
- P352–P353: supplier-portal TDS certificate intake and dedicated supplier portal workspace; independent finance verification remains required.
- P354–P359: consolidated multi-store delivery runs, multi-pickup carrier dispatch/reconciliation, signed carrier webhooks, child-tenant carrier-state sync and customer/store tracking.
- P360–P362: Razorpay payment-link reconciliation before reservation release; audited accounting export packs; export audit-history listing and posted-only trial-balance correction.

## P363 — GST outward sales register
- Added a tenant-scoped, date-bounded CSV export of POS and ecommerce outward sales at line level, including merchandise GST components and separately itemized delivery-service GST snapshots.
- Reuses existing MFA-protected accounting-export route, 50,000-row bound, CSV formula-injection protection, SHA-256 content digest and immutable export audit history.
- GAP-213 remains PARTIAL for GST return/credit-note adjustments, HSN/SAC statutory classification, e-invoice/e-way bill, filing-provider submission and certified import acceptance. Local validation remains owner-deferred.


## Phase numbering reconciliation — P363/P364
- The main branch already contained P363 (GST outward sales register) before the ecommerce return COGS follow-up was committed. The follow-up commit was accidentally labeled P363 as well; this roadmap normalizes the return COGS work item to P364 and subsequent work continues at P365. No source changes were discarded.


## P375 — Customer-origin-aware marketplace pickup routing
- Added an optional range-validated customer starting coordinate to parent pickup consolidation.
- Road matrix includes origin-to-first-pickup travel; first-stop ETA/distance and route totals include that leg. The earliest published pickup window remains the first stop.
- Idempotency fingerprint binds the origin. Infeasible first-stop arrival falls back to chronological slots with an explicit warning.
- Device GPS acquisition, live traffic and post-dispatch dynamic rerouting remain future capabilities. Local validation is owner-deferred.


## P376 — Store-confirmed native lifecycle for multi-pickup carrier deliveries
- Added an MFA-protected store action to apply external carrier picked_up/in_transit observations to the native tenant delivery state machine.
- Requires order out_for_delivery and sequential native transitions. Carrier delivered is retained as proof-pending and cannot mark native delivery delivered.
- Added tenant-RLS, append-only, unique transition evidence plus customer delivery event/notification.
- GAP-198 is reduced but remains PARTIAL for named carrier qualification and automated recipient-proof lifecycle convergence. Local validation remains owner-deferred.


## P377 — Supplier TDS certificate payment snapshot correction
- Fixed a source defect where verified certificate metadata was overwritten by the base rule snapshot before payment request persistence. The missing certificate ID caused cumulative certificate-cap usage to be undercounted.
- The final immutable snapshot now retains rule and certificate identity, certificate cap usage, configured rule rate, effective certificate rate and recalculated TDS amount.
- Nil-rate certificates now produce zero TDS and do not pass a liability account into the posting service; lower-rate certificates use their authorized effective rate.
- GAP-204 remains PARTIAL for supplier document upload/issuer verification, taxpayer/PAN classification and statutory catalogue/reporting. Local validation remains owner-deferred.


## P378 — Supplier TDS threshold and nil-certificate preview consistency
- Preview now uses same-supplier, same-section taxable-base accumulation within the India financial year, matching payment execution.
- Preview applies the effective-dated verified lower/nil certificate and cumulative certificate base cap; reports the effective rate, certificate evidence and computed withholding.
- Nil-rate certificate payments retain section, zero rate, taxable base, rule ID and certificate snapshot so future thresholds and certificate caps count them. Updated consistency constraint and lookup index with rollback.
- GAP-204 remains PARTIAL for document upload/issuer verification, PAN/taxpayer classification, statutory catalogue/reporting and three-way exception resolution. Local validation remains owner-deferred.


## P379 — Multi-store delivery fee and GST aggregation
- Marketplace delivery preflight snapshots each origin store's delivery fee, taxable base, GST components, distance, service zone and slot.
- Converts each store's fee and tax components to parent settlement currency using the immutable FX quote snapshot and persists a parent-level aggregate plus per-store detail in saga context.
- Parent order list/detail responses expose the summary; customer mobile order details show the combined charge and per-store fee/GST breakdown. Existing child orders remain the source of final charged totals; this is the preflight quote snapshot.
- GAP-183 remains PARTIAL for cross-store shared capacity/slot reservation, consolidated courier dispatch and route orchestration. Local validation remains owner-deferred.


## P380 — Time-window-aware consolidated multi-store delivery routing
- Replaced fixed store order with an OSRM-compatible duration/distance matrix across store pickups and customer destination.
- Earliest published pickup window anchors first stop; shortest feasible next stop respects every store's window and a 10-minute hand-off dwell. Final pickup-to-customer leg contributes to route total and delivery ETA.
- Persists route plan, fallback warning, stop sequence, per-leg travel metrics and estimated pickup arrival; carrier dispatch receives the same plan and customer UI displays per-stop estimates.
- GAP-183 remains PARTIAL for shared slot-capacity reservation and single-courier lifecycle; GAP-198 remains PARTIAL for live provider certification/POD. Local validation remains owner-deferred.


## P381 — Migration rollback directory safety correction
- Moved all 18 rollback SQL scripts previously located in the forward migration root, including P376/P378/P379/P380, under database/migrations/rollback/. The forward migration runners scan root-level .sql files, so this prevents operator-only rollback SQL from being executed as bootstrap migrations.
- Added a source contract to guard the root/rollback directory boundary. No forward migration checksum or schema change was made.


## P382 — Encrypted supplier PAN and taxpayer classification
- Added a tenant-scoped supplier tax profile with AES-256-GCM PAN encryption, keyed HMAC duplicate detection, masked-only reads and PAN-holder/legal-entity consistency validation.
- Submission and independent finance review require recent MFA; immutable audit events capture evidence reference and review decision. The result is explicitly manual finance review, not government issuer verification.
- GAP-204 remains PARTIAL for issuer verification, document storage, broader residency/PAN cases, statutory TDS reporting and three-way exception closure. Local key provisioning and runtime validation remain owner-deferred.


## P383 — Supplier TDS withholding register export
- Added a finance-MFA-protected CSV register with bounded 366-day date range, optional supplier/section filters and 50,000-row limit.
- Export includes masked PAN, taxpayer class, taxable base, rate, TDS amount, certificate reference and posted journal ID; nil-rate certificate taxable bases are included.
- Added formula-injection protection, SHA-256 digest and append-only tenant audit. This is an accountant register, not an official eTDS/FVU filing file.
- GAP-204 remains PARTIAL for issuer verification, secure document storage, official statutory filing and three-way exception resolution. Local validation remains owner-deferred.


## P384 — Native recipient proof convergence for marketplace delivery runs
- Signed carrier webhook synchronization now persists parent user/leg mapping on each child delivery; migration backfills existing linked deliveries.
- Successful native OTP/signature/photo proof updates child delivery and parent leg in the same PostgreSQL transaction under tenant and parent-user RLS contexts.
- Parent run is marked delivered only when all store legs have native recipient proof. Carrier-reported delivered remains proof-pending. Customer tracking displays per-store proof confirmation time.
- GAP-198 remains PARTIAL for named carrier qualification, automated exception recovery and provider acceptance. Local validation remains owner-deferred.


## P385 — Owner-deferred release-gate classification
- Reclassified GAP-218 finance runtime/integration acceptance and GAP-226 subscription runtime/browser acceptance to DEFERRED because their remaining work is local validation, not missing source functionality.
- Reclassified GAP-228 lockfile generation/provenance to DEFERRED pending owner-approved dependency resolution, pinned registry and frozen-install receipts. No lockfile is fabricated and no approval is presumed.
- Section F register now reports 0 OPEN, 44 PARTIAL, 11 RESOLVED and 4 DEFERRED (59 total). Deferred items are not counted as completed or production-certified.


## P386 — Cross-store delivery capacity and carrier dispatch coordination
- Parent run creation validates that every selected store delivery still owns a positive reserved slot count within capacity and persists slot/reservation state per leg.
- Before dispatch, a single transaction locks every child delivery and slot across tenant contexts, verifies all remain queued/unassigned and atomically claims all for the same carrier run.
- Store driver assignment and cancellation are blocked while a carrier claim is active. Deterministic provider rejection releases claims; ambiguous outcomes retain them to prevent duplicate dispatch. Native recipient proof marks the slot reservation consumed.
- GAP-183 is RESOLVED at source level. Global provider fleet quotas and automated carrier cancellation remain future enhancements, not blockers to the original multi-store coordination gap. Local validation remains owner-deferred.


## P387 — Idempotent consolidated carrier cancellation and recovery
- Added authenticated parent-run cancellation through an explicitly configured same-origin HTTPS provider cancel path and stable run UUID idempotency key.
- Blocks cancellation after any pickup/in-transit/recipient-proof stage. Confirmed cancellation resets parent legs to queued and atomically releases child carrier ownership so Store Admin can resume local fulfilment.
- Network/ambiguous HTTP outcomes remain outcome_unknown and use provider lookup reconciliation; deterministic rejection retains claims.
- Provider lookup cancelled/canceled/voided states use the same finalizer. Named carrier sandbox acceptance and manual exception release remain owner-deferred.
- GAP-198 remains PARTIAL for named carrier qualification and external provider acceptance.


## P388 — Consolidated multi-store customer loyalty wallet
- Added a tenant-scoped customer wallet read model across active store loyalty programmes, returning per-store available/expiring points, redemption policy, lifetime totals, clawback debt and a recent consolidated ledger.
- Added a signed-in customer API endpoint and a customer-mobile wallet view accessible from the cart.
- Points remain isolated to their issuing store; this is consolidated visibility, not cross-store transfer or fungible redemption. Local API/database/mobile acceptance remains owner-deferred.


## P388 — PAN-aware supplier TDS rule selection
- Supplier TDS rules now expose optional (backward-compatible), require-finance-accepted-PAN, or apply-configured-no-PAN-rate policies.
- TDS preview and payment approval use the same tenant-scoped PAN profile status; pending/rejected/missing PAN profiles either use the configured no-PAN rate or fail when policy requires acceptance.
- Lower/nil-rate certificate application requires a finance-accepted PAN profile. Payment approval snapshots policy, masked PAN, status, legal entity and effective rate.
- GAP-204 remains PARTIAL for government issuer verification, document storage, foreign supplier tax identity, official eTDS/FVU filing and three-way exception resolution. Local validation remains owner-deferred.


## P389 — Store Admin supplier TDS policy and register workspace
- Updated the Store Admin supplier TDS rule workbench defaults/help to expose the backward-compatible PAN policy and optional no-PAN basis-point rate.
- Added date-bounded TDS withholding CSV download from the audited finance endpoint, with SHA-256 digest feedback and finance MFA inherited from the authenticated session.
- GAP-204 remains PARTIAL for government issuer verification, secure evidence storage, foreign supplier tax identity and official eTDS/FVU filing. Local browser/build acceptance remains owner-deferred.


## P390 — Supplier TDS PAN-policy regression hardening
- Corrected P388 PAN-profile SQL template delimiters in the finance governance and payment approval services.
- Payment approval now resets client-supplied TDS amount/rate/account/certificate/snapshot fields before server-side rule evaluation; the selected tenant rule and finance-reviewed PAN profile determine withholding.
- No rule means zero TDS; a selected rule uses P388's PAN policy and certificate gates. Added focused source regression contracts.
- GAP-204 remains PARTIAL for issuer verification, document storage, foreign supplier tax identity, official eTDS/FVU filing and three-way exception resolution. Local validation remains owner-deferred.


## P391 — Maker-checker journal reversal governance
- Replaced direct journal reversal posting with an idempotent request/approval workflow. Requests require a controlled reason code, explanation, reversal date and stable idempotency key.
- A different MFA-verified finance user must approve or reject. Approval creates the linked reversal journal in the same transaction as request approval; `createJournalInTransaction` enforces an open fiscal period.
- Added append-only request events, tenant RLS, DB-enforced request identity immutability/valid transitions, unique active request protection and rollback migration.
- Reversal-of-reversal is rejected, only one active/approved reversal can exist for an original entry, and the original posted journal is never mutated. GAP-212 is RESOLVED at source level; runtime/accounting acceptance remains owner-deferred.


## P392 — Marketplace parent-order dispute correlation
- Child-tenant provider dispute webhook processing now correlates the dispute to its marketplace parent/child order using the customer-owned mapping.
- Persists immutable provider-event history and a parent dispute allocation with original amount/currency, the child's checkout FX snapshot, settlement-currency impact, store identity and evidence deadline.
- Added a customer-authenticated parent-order disputes endpoint and customer-mobile cross-store dispute visibility. Replayed provider events remain idempotent.
- GAP-182 remains PARTIAL: seller transfer reversal/recovery, platform reserve/chargeback settlement convergence and provider sandbox acceptance remain. Local migration/RLS/API/mobile validation is owner-deferred.


## P393 — Live-traffic marketplace delivery rerouting
- Signed carrier webhooks can provide bounded, fresh driver coordinates. Only newer locations are accepted; stale and duplicate positions are ignored.
- Added server-side Google Routes DRIVE/TRAFFIC_AWARE route refresh, throttled to one refresh per run every three minutes. The remaining store-stop sequence is preserved while traffic-aware path/duration and per-store/final ETAs are recalculated.
- Traffic and static durations plus immutable per-run route revisions are persisted. Customer mobile displays traffic-aware vs typical duration.
- GAP-185 is RESOLVED at source level. Google API key enablement and runtime acceptance remain owner-deferred. Current Section F status: 0 OPEN, 41 PARTIAL, 14 RESOLVED, 4 DEFERRED (59 total).


## P394 — Lost-dispute seller transfer recovery
- When a child PSP dispute transitions to `lost`, the parent dispute correlation triggers seller transfer recovery across matching marketplace child transfer rows.
- Recovery verifies the Razorpay transfer's source payment, seller account, amount, currency and parent/child metadata before issuing an idempotent transfer reversal. Provider reversal history and cumulative `amount_reversed` are checked before marking recovery confirmed.
- Pending and ambiguous outcomes are persisted with the same stable idempotency key; failed/unavailable recovery is recorded as a seller-receivable shortfall instead of silently dropping the loss.
- Added tenant/customer-scoped recovery rows, append-only recovery events, RLS and rollback migration. GAP-182 remains PARTIAL for platform reserve/future-payout netting, monitoring UI and provider sandbox acceptance.


## P395 — Seller-receivable future-payout netting
- Marketplace split-payout preparation now reserves eligible seller-receivable shortfalls, oldest first, against the same store's future INR seller net proceeds after commission. The Razorpay split amount is reduced by the reserved offset and the allocation snapshot carries the recovery rows.
- Reservations remain outstanding until the parent payment capture and transfer reconciliation succeed. Successful capture atomically reduces both the receivable and reservation; retries cannot reserve the same amount twice. Failed/ambiguous payment attempts retain reservations for reconciliation rather than prematurely clearing debt.
- `parent_payment_transfers.recovery_offset_minor` records the deduction for completed transfers; immutable recovery events record reservation and application. GAP-182 remains PARTIAL for platform-wide reserve controls and finance monitoring UI; provider sandbox/runtime acceptance remains owner-deferred.


## P396 — Superadmin marketplace dispute recovery monitor
- Added a platform-authorized cross-tenant queue for marketplace dispute recoveries with parent order, tenant/store, provider dispute, dispute/reversal/shortfall/reserved amounts and status filters/search.
- Added detail history and MFA-protected actions to retry seller transfer recovery or reconcile the associated payment/payout attempt.
- Added a reservation ledger linking each future-payout recovery allocation to its marketplace payment attempt. Reservation records are created with the payment attempt, marked applied only after successful capture/transfer reconciliation, and backfilled from P395 allocation snapshots.
- Added platform-read RLS policies for recovery, event, reservation, dispute and payment-attempt data while retaining customer ownership policies for normal access. GAP-182 remains PARTIAL for expiry-driven reservation release, platform-wide reserve policy, provider sandbox and local acceptance.


## P397 — Marketplace recovery reservation expiry and safe release
- Extended the existing Razorpay reconciliation worker to record provider order lookup misses for ambiguous order-creation attempts with no persisted provider order ID.
- A release requires two exact-note provider searches with no match, an attempt age of at least 24 hours, and lookups separated by at least 24 hours. Known provider orders and attempts with a payment ID remain reserved.
- Atomically marks the attempt failed, releases only still-reserved recovery allocations, decrements seller receivable reservations and writes append-only recovery/parent-order evidence.
- The Superadmin queue can inspect released reservation state and immutable event metadata. GAP-182 remains PARTIAL for platform-wide reserve policy and provider/runtime acceptance.


## P398 — Platform seller payout reserve policy and ledger
- Added an MFA-protected platform-wide INR seller reserve policy with a bounded basis-point rate, hold period and monotonically increasing policy version. Policy changes are append-only audited and affect new payout attempts only.
- Marketplace split-payout calculation applies commission first, then outstanding seller-receivable offsets, then the platform reserve. The reduced seller transfer and reserve policy snapshot are persisted with the payment attempt; reserve amounts are recorded in a dedicated ledger and immutable event history. Entries remain reserved while provider payment is pending, become held with their hold clock only after provider capture and seller-transfer reconciliation match, and are released on P397's verified provider-order absence path.
- Added Superadmin policy controls and reserved/held/released reserve ledger visibility with gross, commission, recovery offset, reserve and seller payout amounts.
- GAP-182 remains PARTIAL pending matured reserve release/approval workflow, provider sandbox, finance sign-off and owner-deferred runtime acceptance.


## P399 — Matured seller reserve release and maker-checker settlement
- Added platform MFA-protected reserve release requests with a mandatory reason and distinct-user approval. Requests are blocked until hold maturity, confirmed source payment capture and no outstanding seller-dispute receivable for the store.
- Approved requests dispatch an idempotent Razorpay Route transfer from the original captured payment to the seller Linked Account captured in the immutable payout allocation snapshot.
- Provider source payment, recipient account, amount, currency and reserve/request notes are validated. The reserve ledger changes from held to released only when Razorpay reports the transfer as processed; pending, ambiguous, failed and mismatched outcomes remain visible and do not release the reserve.
- Added append-only release request/approval/transfer events and Superadmin request, approve and reconcile actions. GAP-182 remains PARTIAL for partial release/netting, provider sandbox, finance sign-off and owner-deferred runtime acceptance.


## P400 — Automated seller reserve release reconciliation
- Extended the existing marketplace Razorpay reconciliation worker to process approved, dispatching, outcome-unknown and pending seller reserve release requests.
- The worker reuses the stable provider idempotency key, first searches the original payment's transfer list when the provider outcome is unknown, and confirms a release only after exact transfer identity validation and provider status processed.
- Added an optional dedicated platform service user configuration. It must hold the platform marketplace route read/manage permissions; the worker does not approve release requests and cannot bypass the distinct-user maker-checker gate.
- Worker output now reports release requests examined, processed, pending and failed. GAP-182 remains PARTIAL for partial release/netting, provider sandbox, finance sign-off and local runtime acceptance.


## P401 — Validation-only gap ownership reconciliation
- Reclassified GAP-181, GAP-189, GAP-190, GAP-193, GAP-200, GAP-229 and GAP-230 as DEFERRED because their remaining work is native-device, map-provider setup, dependency provenance or local PostgreSQL/RLS/CI/finance acceptance—not missing source functionality.
- This follows the owner decision that local build, dependency installation, PostgreSQL/runtime, browser/mobile and production certification work is to be performed locally later. No tests or acceptance were claimed.
- Section F register now contains 0 OPEN, 34 PARTIAL, 14 RESOLVED and 11 DEFERRED gaps (59 total). Functional implementation work remains 34 OPEN/PARTIAL.


## P402 — Matured reserve recovery netting
- Matured reserve release approval now allocates the reserve against outstanding seller-dispute receivables for the same store, oldest first, using only the shortfall not already reserved by future-payout recovery.
- The receivable allocation is temporarily reserved during provider transfer processing. On a processed transfer, the debt and reservation are reduced and the remaining reserve is released. If the reserve fully covers the receivable, maker-checker approval completes a net-only release without a provider transfer.
- Deterministic transfer failure releases temporary receivable reservations without reducing the debt; pending/ambiguous provider outcomes retain the allocation until reconciled.
- Superadmin shows reserve total, netted amount and residual cash transfer. GAP-182 remains PARTIAL for partial reserve release, finance journal mapping, provider sandbox, finance sign-off and owner-deferred runtime acceptance.


## P403 — Consolidated platform marketplace commission ledger
- Added an idempotent platform-side commission subledger entry for each child-store allocation after captured payment and seller-transfer reconciliation match. Entries preserve provider payment, parent/child/store/tenant, gross, commission, recovery offset, reserve and seller transfer amounts.
- Commission is recorded in both settlement and local currencies using the immutable child FX rate/source snapshot and integer minor-unit half-up conversion. Capture webhook and reconciliation paths share the same fingerprint-checked posting function.
- Added append-only accrual events and Superadmin cross-tenant commission reporting with settlement/local currency summaries and per-store detail. GAP-207 moved PARTIAL → RESOLVED in source; GL posting, statutory finance close and local acceptance remain separate finance/validation work.


## P404 — Moving-average valuation refresh on cost-layer changes
- Added a serialized position recomputation for weighted-average inventory value and coverage. Stock/batch cost-layer inserts, updates and deletes now refresh the read model, as do landed-cost and supplier-invoice variance adjustment mutations.
- The refresh includes remaining adjustment value, keeps currencies separate, and preserves complete/partial/overallocated/mixed-currency/unavailable coverage states. It does not rewrite FIFO consumption or historical COGS.
- GAP-217 remains PARTIAL for historical uncosted movement remediation and legacy opening-stock backfill that require governed source-cost evidence; local PostgreSQL/RLS/concurrency and finance acceptance remain owner-deferred.


## P405 — Guided tenant finance control tower
- Added a tenant-scoped overview API for the selected report window, aggregating supplier invoice exposure/overdue items, payment approvals, settlements, draft journals, unmatched bank lines, posting outbox pending/dead letters, inventory valuation coverage, trial balance and GST/financial summaries.
- Store Admin Accounting workspace now presents a Finance Control Tower with prioritized next actions above the detailed workbenches. No automated posting or statutory filing is implied.
- GAP-202 moved PARTIAL → RESOLVED in source; local API/build/RLS/accessibility/browser acceptance remains owner-deferred.


## P406 — Seller receivable resolution after reserve netting
- Fixed the P402 netting finalization so a recovery row moves to resolved only when the confirmed reserve offset reduces its remaining shortfall to zero.
- Partial offsets preserve seller_receivable status and the residual amount. Deterministic provider rejection releases temporary reserved capacity without reducing the underlying debt.
- Recovery event evidence now includes the remaining shortfall and resulting state. GAP-182 remains PARTIAL for partial reserve release, accounting journal mapping, provider sandbox and finance acceptance.


## P407 — Marketplace multi-currency FX settlement reconciliation
- Added a per-child FX settlement reconciliation record after parent payment capture, marketplace reconciliation and seller-transfer status webhooks.
- Recomputes settlement gross from local gross and the immutable FX quote, compares child settlement totals with the parent PSP payment, verifies commission/recovery/reserve/transfer arithmetic, and compares expected versus actual seller transfer amounts and status.
- Added balanced/pending/failed/reversed/variance/missing-FX states, fingerprinted updates, append-only events and a cross-tenant Superadmin exception report.
- GAP-184 remains PARTIAL for PSP bank-settlement batch matching, provider operational monitoring and finance sign-off; local provider/database/build/browser acceptance remains owner-deferred.


## P408 — Partial opening-stock cost coverage backfill
- Opening stock cost seeding now supports partially costed stock and batch positions by calculating on-hand minus remaining cost-layer quantity under row lock.
- Only the exact uncosted remainder can be seeded. Existing same-currency layers are preserved; mixed-currency, overallocated, currency-mismatched and fully costed positions are rejected for review.
- Existing opening-cost document/journal evidence and P404 moving-average refresh triggers apply. GAP-206/GAP-217 remain PARTIAL for historical uncosted movement reconstruction and source-cost evidence.


## P409 — Bulk delivery holiday and closure import
- Added a store-scoped bulk holiday import endpoint accepting up to 500 full-day closure dates, with strict ISO-date validation, duplicate rejection, tenant/store isolation and idempotent upsert semantics.
- Added a Store Admin JSON import workbench with created/updated counts. Existing recurring slot generation automatically excludes imported blackout dates.
- GAP-197 remains PARTIAL for partial-day closures, special-hours overrides, recurring exception templates and external holiday-provider feeds. Local timezone/DST, API/database, build and browser acceptance remain owner-deferred.


## P410 — Bank reconciliation ageing work queue
- Added a tenant-scoped bank reconciliation ageing endpoint for unmatched statement lines.
- Returns 0–2, 3–7, 8–30 and over-30-day buckets, total/debit/credit exposure, statement and bank-account references, and oldest-first review items with bounded limit and bucket filters.
- GAP-216 remains PARTIAL for cash drawer-to-GL matching and automated bank feeds. Runtime reconciliation acceptance remains owner-deferred.


## P411 — Tenant custom-domain DNS TXT verification
- Tenant domain registration now returns a DNS TXT record name (`_supermarket-verify.<domain>`) and exact challenge value.
- Verification resolves TXT records for the registered domain and only advances pending to verified when an exact token is published. Missing DNS evidence remains pending; repeated verification is idempotent.
- GAP-223 remains PARTIAL for automated TLS issuance, edge routing and final custom-domain activation. DNS resolver/network and browser acceptance remain owner-deferred.


## P412 — Cross-store loyalty point transfers
- Added an authenticated customer transfer API between active store loyalty programmes in the same tenant.
- Transfers require matching store currency and redemption value, clear campaign clawback debt, sufficient unexpired source points and an idempotency key.
- Consumes source point lots FIFO by expiry, preserves each lot's expiry at the destination, writes immutable transfer-out/transfer-in ledger entries and updates both wallet balances in one tenant transaction.
- GAP-237 remains PARTIAL for direct fungible cross-store redemption without an explicit transfer. Runtime/RLS/concurrency and mobile/browser acceptance remain owner-deferred.


## P413 — Cash movement-to-GL reconciliation
- Added an MFA-protected cash movement match operation that requires a posted journal with exactly one cash-on-hand (1000) line, exact amount/direction, matching currency and a journal date within the shift window.
- A journal and movement can each be matched only once. Evidence is append-only and tenant RLS protected.
- Added per-shift reconciliation view with movement-level journal references and matched/unmatched signed totals.
- GAP-216 remains PARTIAL for automated bank feeds and direct POS tender/refund-to-GL matching. Local migration/RLS, concurrency, API/build and browser acceptance remain owner-deferred.


## P414 — Cash GL matching query hardening
- Split posted journal header locking from cash-on-hand line aggregation in P413 matching, avoiding a PostgreSQL `FOR SHARE` clause on a grouped aggregate query.
- Preserved exact line count, amount, direction, currency and date checks. Added a focused regression contract; not executed.
- Runtime PostgreSQL, concurrency and API validation remain owner-deferred.


## P415 — Driver invitation email delivery
- Driver invitation creation now queues an idempotent email notification to the invitee's active tenant-member email in the same transaction as the invitation record.
- Payload includes store/invitee identity, single-use invitation token, expiry and authenticated acceptance endpoint instructions. No email is queued when the member has no email address.
- GAP-192 remains PARTIAL for SMS delivery, DST/device acceptance and operational mobile validation. Email provider delivery and runtime acceptance remain owner-deferred.


## P416 — Fiscal period reconciliation close gates
- Fiscal period close now checks for unmatched bank statement lines, unreconciled PSP settlement batches, open cash shifts, cash movements without a GL match, pending safe-custody drops and unmatched cash deposits in the period.
- Returns structured blocker codes and counts with HTTP 409 instead of closing over unresolved cash/settlement work. Existing annual retained-earnings closing journal behavior is preserved.
- GAP-210 remains PARTIAL for controlled fiscal-period reopen workflow and runtime finance acceptance. PostgreSQL/RLS, close-race, migration/build and API acceptance remain owner-deferred.


## P417 — Fiscal period maker-checker reopening
- Added tenant-scoped reopen requests with idempotency, MFA-protected request/review endpoints, distinct-user approval, mandatory review reason and append-only events.
- Approved requests reopen only ordinary closed periods. A posted fiscal-year closing journal must be reversed first; the service fails closed with `FISCAL_YEAR_CLOSE_JOURNAL_REVERSAL_REQUIRED` rather than reopening an inconsistent annual ledger.
- GAP-210 remains PARTIAL for automated closing-journal reversal orchestration and local runtime acceptance. Migration/RLS, concurrency, build and browser acceptance remain owner-deferred.


## P418 — Fiscal reopen request query alignment
- Removed a stale `decision` column reference from the P417 review query; the request's persisted `status` is the decision source.
- Added a focused schema-alignment regression contract. PostgreSQL/API execution remains owner-deferred.


## P419 — POS cash tender and refund GL reconciliation
- Extended the per-shift cash GL reconciliation view to compare each confirmed cash POS bill tender with its posted `pos_bill` journal's cash-on-hand debit and each confirmed cash refund with its `pos_refund` journal's cash-on-hand credit.
- Reports source totals, posted journal counts, exact matched counts, missing journals, amount/line mismatches and GL debit/credit totals.
- GAP-216 remains PARTIAL for automated bank feeds. Local PostgreSQL/RLS, query plans, API/build and browser acceptance remain owner-deferred.


## P420 — Fiscal close POS cash source-to-GL gate
- Extended fiscal period close blockers to include confirmed POS cash bills without a posted `pos_bill` journal whose account-1000 debit exactly matches cash tenders, and confirmed cash refunds without a posted `pos_refund` journal whose account-1000 credit exactly matches the refund.
- The gate reports separate unmatched sale and refund counts and preserves the existing reconciliation blockers.
- GAP-210 remains PARTIAL for operational bank-feed automation and local finance acceptance. PostgreSQL/query-plan, RLS, build and API validation remain owner-deferred.


## P421 — POS refund fiscal-close query correction
- Corrected the P420 cash refund mismatch query to use row-level `WHERE` predicates rather than `HAVING` on a non-grouped query.
- Added a focused regression contract. PostgreSQL execution and fiscal-close API acceptance remain owner-deferred.


## P422 — Partial-day delivery blackout windows
- Extended store blackout dates with optional local start/end times while preserving full-day holiday records and imports.
- Prevents overlapping partial windows and full-day/partial conflicts under a store-row lock.
- Manual and recurring slot generation, available-slot listing and checkout quote validation now exclude slots overlapping a blackout window using the store timezone.
- GAP-197 remains PARTIAL for special-hours overrides, recurring exception templates and external holiday-provider feeds. Local migration/RLS, DST/timezone, concurrency, API/build and browser acceptance remain owner-deferred.


## P423 — Partial-day blackout timezone/import hardening
- Bound recurring slot blackout calculations to the timezone carried by each generated weekly window.
- Bulk full-day holiday imports now reject dates that contain partial-day windows, preserving full-day/partial mutual exclusion.
- Added source regression contracts. DST/PostgreSQL, migration/RLS, concurrency and API validation remain owner-deferred.


## P424 — Date-specific delivery special-hours overrides
- Added tenant/store-scoped special-hours dates that replace the weekly schedule for a specific date: a closed day or a custom open/close window with optional capacity override.
- Recurring generation uses the special window instead of the weekly template; a closed override suppresses all recurring slots for that date.
- Manual slot generation, availability listing and checkout quote validation enforce special-hour boundaries in the store timezone.
- GAP-197 remains PARTIAL for recurring exception templates and external holiday-provider feeds. Local migration/RLS, DST, concurrency, API/build and browser acceptance remain owner-deferred.


## P425 — Recurring delivery holiday templates
- Added Store Admin recurring holiday templates for annual fixed dates and nth weekdays (including last weekday of a month).
- Recurring rules suppress weekly and special-hours slot generation on matching local dates; manual slot creation, availability listing and checkout reject slots on matching dates.
- GAP-197 remains PARTIAL for external holiday-provider feeds. Migration/RLS, leap-year, timezone/DST, concurrency, API/build and browser acceptance remain owner-deferred.


## P426 — Recurring holiday timezone alias hardening
- Added an explicit store row to manual slot creation and recurring holiday matching.
- Available-slot and checkout queries now join the store row and use the outer timezone alias for recurring holiday rules, avoiding a sibling-subquery alias reference.
- Added a focused regression contract; PostgreSQL/DST, build and browser acceptance remain owner-deferred.


## P427 — External ICS holiday-provider feed import
- Added a configured-provider ICS import API for store blackout dates. Providers are selected by code from `DELIVERY_HOLIDAY_FEEDS_JSON`; callers cannot submit arbitrary URLs.
- Fetch requires HTTPS, rejects IP literals/local hosts/credentials/nonstandard ports and redirects, applies a 10-second timeout and a 1 MiB response cap.
- Parses unfolded all-day VEVENT entries, supports multi-day exclusive DTEND semantics, filters a maximum two-year date range, deduplicates dates and reuses the existing idempotent full-day import path.
- GAP-197 now has source coverage for external feed imports; provider configuration/operations and local network, DST, migration/RLS, API/build and browser acceptance remain owner-deferred.


## P428 — Holiday feed parser and provider hardening
- Required a VCALENDAR envelope and capped unfolded ICS input at 50,000 lines.
- Added actual ISO date validation and strict two-year feed range bounds, prototype-key rejection and normalized hostname/IP/local-network checks.
- Sanitized imported event summary control characters and added parser regression contracts. Provider DNS/network and runtime acceptance remain owner-deferred.


## P429 — Section F GAP-197 functional closeout
- Updated GAP-197 from PARTIAL to RESOLVED after P422 partial-day blackout windows, P424 special-hours overrides, P425 annual recurring holiday templates and P427 configured HTTPS ICS holiday-feed import completed the remaining functional scheduling scope.
- Provider configuration and all local runtime/DST/PostgreSQL/browser acceptance remain owner-deferred; RESOLVED denotes source functionality, not runtime certification.


## P430 — Driver shift exception and leave calendar
- Added Store Admin create/list/cancel APIs for driver shift exceptions with reason, idempotency, overlap protection and append-only events.
- Recurring shift availability generation skips overlapping exception windows; driver assignment checks active exceptions even when manual availability windows exist.
- Creating an exception is blocked when an active assigned delivery overlaps the exception window.
- GAP-191 remains PARTIAL for automated driver shift reminders and broader operational acceptance. Migration/RLS, concurrency, API/build and mobile/browser acceptance remain owner-deferred.


## P431 — Automated driver shift reminders
- Added durable 24-hour and 2-hour reminder jobs for active driver availability windows and a worker command that processes tenant queues with `SKIP LOCKED`.
- Queues idempotent `DELIVERY_DRIVER_SHIFT_REMINDER` emails with driver/store identity and shift start/end; windows without email addresses are marked skipped.
- Added worker package script and RLS-protected reminder-job table. GAP-191 remains PARTIAL only for broader operational acceptance; migration/RLS, worker scheduling/provider delivery, API/build and mobile acceptance remain owner-deferred.


## P432 — Driver shift reminder tenant FK correction
- Added the composite `(id, tenant_id)` unique key to availability windows before the P431 reminder-job foreign key is created.
- Updated rollback to drop the reminder table first and then remove the additional unique constraint. Added a migration-order contract; PostgreSQL execution remains owner-deferred.


## P433 — Section F GAP-191 functional closeout
- Updated GAP-191 from PARTIAL to RESOLVED after P430 shift exceptions and P431 automated shift reminders completed the remaining source-level driver scheduling and notification capabilities.
- Runtime/provider/mobile operational acceptance remains owner-deferred; RESOLVED denotes source functionality, not production certification.


## P434 — FX-aware PSP settlement reconciliation
- Extended provider settlement reconciliation to accept foreign-currency PSP statements against a tenant functional-currency ledger using the latest effective-dated tenant FX rate.
- Preserves original provider statement currency and source allocations; records immutable FX rate identity/source and functional-currency converted totals on the provider batch.
- Posts the finance journal in functional currency and balances independent minor-unit rounding through explicit realized FX gain/loss lines.
- Missing FX rates fail closed. Provider operational monitoring and finance sign-off remain GAP-184 partial scope; local database/build/concurrency/accounting acceptance remains owner-deferred.


## P435 — Marketplace FX provider operational monitoring
- Marketplace order FX quote requests now persist best-effort success/failure observations with currency pair, latency, quote timestamp and bounded failure code. Telemetry persistence failures never block checkout.
- Added append-only user-scoped observation storage with platform read policy and a bounded Superadmin health endpoint showing success rate, failures, latency and recent quote outcomes.
- GAP-184 remains PARTIAL for finance sign-off and production operational acceptance. Local migration/RLS, typecheck/build and browser/API checks remain owner-deferred.


## P436 — Foreign supplier tax identity and review lifecycle
- Added a separate non-India foreign TIN profile with country-bound AES-GCM encryption, keyed HMAC uniqueness, masked reads, residency/tax form/treaty evidence metadata and validity dates.
- Supplier portal can submit and list foreign tax profiles; procurement users can inspect profiles and perform MFA maker-checker review. Resubmission resets approval and appends immutable event evidence.
- Treaty relief is recorded as a claim only; withholding remains on domestic rules until separate treaty-specific rule governance is approved. GAP-204 remains PARTIAL for secure document storage, government issuer verification, official filing and three-way exception resolution.
- Local migration/RLS, encryption-key, TypeScript/build and browser/API acceptance remain owner-deferred.


## P437 — P436 foreign tax service export correction
- Corrected the P436 service module so its exported ForeignTaxInput contract and foreign TIN create/list/review service implementations are present for the procurement and supplier-portal imports.
- Reconciled GAP-204 wording to distinguish P436-delivered foreign identity capture from remaining secure document storage, government verification, official filing and three-way exception handling.
- P436 source contract tests remain authored but unexecuted; local TypeScript/build/API/database acceptance remains owner-deferred.


## P438 — Secure supplier TDS certificate document storage
- Added raw-binary supplier portal upload for PDF, PNG and JPEG with a 2 MiB cap, MIME/signature validation, SHA-256 deduplication and AES-256-GCM encryption at rest using a dedicated deployment key.
- Added tenant-RLS document metadata, immutable encrypted bytes, append-only upload/review events, finance MFA maker-checker document acceptance and MFA-protected content download.
- Portal-submitted certificates are document-required; finance verification now fails until at least one linked document has been accepted.
- GAP-204 remains PARTIAL for government issuer verification, official eTDS/FVU filing and full three-way exception resolution. Malware scanning is not included; local key/migration/build/API/browser acceptance remains owner-deferred.


## P439 — Supplier TDS evidence upload client hardening
- Corrected supplier-portal binary upload API base URL normalization so a trailing slash is removed without matching a literal backslash.
- Strengthened the P438 source contract to guard the upload URL construction.
- Local supplier-portal build and binary upload acceptance remain owner-deferred.


## P440 — Supplier invoice three-way match exception resolution
- Added exception records for PO and GRN price variances, backfilled existing discrepancies and recorded immutable finance review events.
- Finance can accept, reject, require a supplier credit note or dispute a discrepancy using MFA maker-checker review; match creators cannot approve their own exceptions.
- Complete GRN match quantities/variance synchronize to invoice lines only after all linked exceptions are accepted. Supplier invoice payment is blocked for unresolved exceptions, incomplete started matches or unapplied non-zero cost variance.
- GAP-204 remains PARTIAL for government issuer verification, official eTDS/FVU filing and remaining statutory workflows. Local migration/backfill, concurrency, build and browser acceptance remain owner-deferred.


## P441 — Supplier invoice exception re-review lifecycle
- Non-accepted supplier invoice match exceptions can return through a subsequent independent finance review after rejection, dispute or a credit-note-required decision; the original opener and previous reviewer cannot perform the next review.
- Accepted remains terminal. Each decision remains in the append-only exception event history, and Store Admin actions remain available until acceptance.
- Corrected GAP-204 wording to accurately distinguish delivered supplier tax and three-way match functionality from government issuer verification and official eTDS/FVU filing still outstanding.
- Local TypeScript/build, PostgreSQL/RLS and browser acceptance remain owner-deferred.
\n\n## P442 — Supplier invoice exception audit history visibility\n- Extended the tenant-scoped supplier invoice exception queue to include the latest 100 immutable review/opening events per exception, with actor identity, event type, metadata and timestamp.\n- Store Admin now exposes the returned history inline so finance users can inspect prior decisions and notes before subsequent independent review.\n- No GAP-204 status promotion: government issuer verification and official eTDS/FVU filing remain incomplete. Local API/database/RLS, TypeScript/build and browser acceptance remain owner-deferred.\n
## P443 — Supplier PAN holder classification in TDS reporting
- TDS withholding preview and audited CSV register now expose PAN holder classification alongside existing masked PAN and legal-entity type; plaintext/encrypted PAN material remains excluded.
- Added a focused source contract. GAP-204 remains PARTIAL; government issuer verification and official eTDS/FVU filing remain outstanding. Build, database/RLS and browser acceptance remain owner-deferred.

## P444 — Supplier TDS filing data-readiness preflight
- Added a tenant-scoped, bounded, finance-permission and recent-MFA protected preflight for missing TDS section, PAN profile/classification and TDS journal evidence. Store Admin exposes summary and bounded exception details without PAN disclosure.
- The preflight is explicitly internal completeness diagnostics, not statutory validation or filing. GAP-204 remains PARTIAL; government issuer verification and official eTDS/FVU filing remain outstanding. Runtime/build/database/browser acceptance remains owner-deferred.

## P445 — Outward GST rate-wise management summary
- Added tenant-scoped outward POS/ecommerce GST grouping by CGST/SGST/IGST/cess basis-point rates, with line counts, taxable base and component totals; Store Admin can load the report by date range.
- This is a management preparation summary, not complete GSTR-1/3B preparation or filing. GAP-203 remains PARTIAL for HSN/SAC classification, statutory adjustments/reconciliation and official filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P446 — Supplier input GST component exception review
- Added a tenant-scoped date-bounded review of posted supplier invoice lines whose input tax total differs from CGST/SGST/IGST/cess components; exposed supplier/invoice context and exception amounts in Store Admin.
- The report does not determine ITC eligibility or statutory return treatment. GAP-203 remains PARTIAL for HSN/SAC classification, complete statutory adjustments/reconciliation, reverse charge and official filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P447 — Product HSN/SAC classification and sales snapshots
- Added optional validated HSN/SAC code to catalogue create/list/CSV and JSON bulk import/export plus an MFA/audited update endpoint. Pricing snapshots the classification onto POS and ecommerce lines; GST sales export and rate-wise summary include the snapshot.
- Historical rows remain unclassified until governed backfill. GAP-203 remains PARTIAL for verified classification coverage, statutory HSN summary rules, return adjustments, reverse charge and filing. Migration/build/POS/ecommerce/PostgreSQL/RLS/browser acceptance remains owner-deferred.

## P448 — HSN/SAC transaction classification coverage
- Added tenant/date/store-scoped coverage reporting for POS and paid/refunded ecommerce lines, including classified/unclassified counts, coverage basis points and unclassified taxable value; Store Admin exposes the report.
- Coverage does not validate HSN/SAC code correctness or statutory summary eligibility. GAP-203 remains PARTIAL for historical classification/backfill, statutory rules, return adjustments, reverse charge and filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P449 — Governed historical HSN/SAC backfill
- Added source provenance on POS/ecommerce HSN/SAC snapshots and a bounded historical candidate preview. Added recent-MFA finance maker-checker requests; approval revalidates source line and unchanged catalogue code before applying, with forced tenant RLS and append-only evidence.
- Requester cannot approve own request; current catalogue code is not assumed historically correct and must be explicitly confirmed by finance. GAP-203 remains PARTIAL. Migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## P450 — HSN/SAC quantity and unit-wise outward GST summary
- Extended the outward POS/ecommerce HSN/SAC and rate-component summary with line quantities and catalogue unit codes; grouping keeps HSN/SAC, unit and tax-rate dimensions separate. Store Admin describes the report as management preparation only.
- GAP-203 remains PARTIAL for certified UQC/HSN statutory format, code verification, return adjustments, reverse charge and filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P451 — Supplier invoice HSN/SAC classification and purchase summary
- Added optional validated HSN/SAC on supplier invoice lines, Store Admin entry, GST purchase register export and a tenant/date-scoped input purchase HSN summary with tax components/unclassified differences.
- GAP-203 remains PARTIAL for verified code coverage, historical supplier invoice classification, ITC eligibility, statutory adjustments/reverse charge and official filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P452 — Supplier invoice reverse-charge classification
- Added per-line reverse-charge classification to supplier invoice creation and Store Admin, GST purchase export and supplier input HSN summary grouping. Existing invoice lines default false; values reflect supplier-document entry only.
- GAP-203 remains PARTIAL: statutory RCM liability/journals, ITC eligibility, return preparation and official filing are not implemented by this marker. Runtime/build/database/browser acceptance remains owner-deferred.

## P453 — Supplier invoice reverse-charge review lifecycle
- Added a tenant-scoped queue and independent finance review for supplier invoice lines flagged reverse charge, with required note, recent MFA, invoice-creator separation, duplicate prevention, RLS and append-only review evidence. Store Admin exposes the workflow.
- Review records applicability only; it does not calculate/post RCM tax or ITC. GAP-203 remains PARTIAL for statutory RCM calculation/accounting, payment, return disclosure and official filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P454 — Supplier invoice RCM tax assessment evidence
- Added per-line RCM tax assessment after independent applicability review, requiring exact invoice taxable-base match and tax components summing to total. Records ITC treatment, calculation reference and note with maker separation, forced RLS and immutable evidence; Store Admin exposes assessment capture.
- No journal or return is posted. GAP-203 remains PARTIAL for verified statutory rates, RCM liability/ITC journals, payment/settlement, return disclosure and filing. Runtime/build/database/browser acceptance remains owner-deferred.

## P455 — Supplier invoice RCM journal posting
- Added idempotent RCM accrual journal posting after independent applicability review and immutable assessment. Posting actor differs from invoice creator, reviewer and assessor; finance supplies component liability/offset accounts, account types are validated, invoice FX snapshot is applied, and balanced journal plus append-only posting evidence is committed transactionally.
- GAP-203 remains PARTIAL: no GSTN remittance/filing or legal ITC/rate verification is claimed. Migration/build/PostgreSQL/RLS/concurrency/FX/accounting/API/browser acceptance remains owner-deferred.

## P456 — RCM government payment settlement tracking
- Added challan/payment-referenced RCM payment requests with liability allocations, bank asset account validation, outstanding balance checks and independent recent-MFA approval. Approval rechecks balances and posts a balanced liability-clearing/bank-credit journal transactionally; allocations/events are immutable and tenant-isolated. Store Admin exposes workflow.
- Records already-completed external payment only; no bank transfer or GSTN challan verification. GAP-203 remains PARTIAL for provider verification, statutory return disclosure/filing and tax-owner acceptance. Runtime/build/database/concurrency/browser acceptance remains owner-deferred.

## P457 — RCM payment bank reconciliation
- Extended bank statement auto/manual matching to approved supplier RCM payment requests, with exact tenant bank account/amount and bounded date correlation, challan external-reference matching and approval/journal revalidation.
- GAP-203 remains PARTIAL; bank statement match is not government challan/CIN verification, payment initiation or statutory filing. Migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## P458 — Audited GST return preparation pack
- Added a bounded JSON preparation pack combining outward/inward HSN/SAC and tax summaries, input tax exceptions, HSN coverage and RCM review/assessment/journal evidence. SHA-256 and export metadata are recorded in immutable tenant audit; finance-read/recent-MFA download is exposed in Store Admin.
- Pack is tax-advisor preparation only, not statutory GSTR-1/3B or GSTN validation/submission. GAP-203 remains PARTIAL for statutory formats/adjustments/reconciliation/provider acceptance. Runtime/build/database/browser download acceptance remains owner-deferred.

## P459 — GST component reconciliation
- Added a date-bounded component reconciliation combining outward and supplier input tax, input tax exceptions, HSN/SAC coverage, RCM assessment components and approved payment evidence; Store Admin exposes preliminary output-vs-input differences and controls.
- Explicitly not final tax payable or statutory filing. GAP-203 remains PARTIAL for legal ITC/set-off, return adjustments, full RCM treatment, GSTN validation/submission and tax-owner acceptance. Runtime/build/database/browser acceptance remains owner-deferred.

## P460 — Supplier TDS challan payment settlement
- Added outstanding TDS liability balances and challan-referenced payment requests with liability allocations, bank asset validation, independent recent-MFA approval, outstanding-balance revalidation and balanced liability-clearing/bank-credit journal posting. Tenant RLS, immutable allocations and append-only events included; Store Admin exposes workflow.
- Records external payment only; does not initiate bank transfer, verify Income Tax Department challan/CIN or file Form 26Q/24Q. GAP-204 remains PARTIAL. Runtime/build/database/concurrency/browser acceptance remains owner-deferred.

## P461 — Supplier TDS bank reconciliation
- Extended automatic/manual bank statement matching to approved supplier TDS challan payment requests, validating tenant bank account, exact amount, date, challan reference, approved status and posted journal.
- GAP-204 remains PARTIAL; bank statement reconciliation is not Income Tax Department challan/CIN verification or eTDS/FVU filing. Migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance remains owner-deferred.

## P462 — Supplier TDS compliance preparation pack
- Added a date-bounded audited JSON pack combining withholding register, masked domestic PAN/foreign TIN profiles, TDS rules, lower/nil certificates, certificate document review status and challan payment requests. Includes embedded register digest, pack SHA-256 and immutable tenant export audit; Store Admin download requires recent MFA.
- Pack is not Form 24Q/26Q or official eTDS/FVU; government issuer/challan verification and filing remain outstanding. GAP-204 remains PARTIAL. Migration/build/PostgreSQL/RLS/API/browser acceptance remains owner-deferred.

## P463 — Supplier TDS filing-readiness controls
- Strengthened TDS readiness with liability-account validation, effective-dated rule/section checks, certificate status/validity checks at payment date, current outstanding TDS liability and approved-but-unmatched challan counts; Store Admin surfaces remittance readiness.
- Internal controls only, not government issuer/challan verification or Form 24Q/26Q/eTDS/FVU filing. GAP-204 remains PARTIAL. Runtime/build/PostgreSQL/RLS/API/browser acceptance remains owner-deferred.

## P464 — Supplier invoice ITC eligibility review
- Added evidence-backed, maker-separated ITC review for supplier invoice lines, with eligible/ineligible/blocked decisions, recent MFA, forced RLS and append-only events. Reverse-charge ITC eligibility requires applicable RCM review and eligible RCM assessment. GST purchase HSN summaries and return-preparation pack now include ITC treatment.
- GAP-203 remains PARTIAL; internal decision is not legal ITC certification or GSTN filing. Statutory blocked-credit rules, reversals/adjustments and external acceptance remain. Runtime/build/database/concurrency/API/browser acceptance remains owner-deferred.

## P465 — Supplier invoice ITC reversal workflow
- Added component-level ITC reversal requests with reason/evidence/note, per-component caps, pending/approved balance reservation and independent maker-checker approval. GST purchase summary reports approved/pending reversal and net eligible ITC; GST preparation pack includes reversal evidence.
- Approval records the reversal only; accounting journal and statutory return adjustment remain P466/future. GAP-203 remains PARTIAL. Runtime/build/database/concurrency/API/browser acceptance remains owner-deferred.

## P466 — Supplier invoice ITC reversal journal posting
- Added atomic, idempotent journal posting for approved ITC reversal requests. Posting requires an approved invoice and a user distinct from the reversal requester/reviewer, invoice creator and original ITC/RCM reviewers.
- Reversal amounts are converted using the invoice's stored FX snapshot. Non-RCM reversals credit the original input GST component or generic input GST account; RCM reversals recover the original offset-account mapping from the RCM journal evidence. Finance selects an active offset account; the balanced journal and immutable posting evidence are committed together.
- Fixed P465 amount validation escaping so digit-only component amounts are accepted by both service and API validation. GAP-203 remains PARTIAL for statutory blocked-credit rules, GSTN return adjustment/filing and external validation. Contract authored, not executed; local migration/build/PostgreSQL/RLS/concurrency/FX/API/browser acceptance owner-deferred.

## P467 — GST reconciliation of posted ITC reversal journals
- Extended the supplier ITC reversal request list with invoice date and linked posting journal metadata. GST component reconciliation now separates posted reversal journals, approved-but-unposted requests, pending requests and rejected requests; posted journal amounts are reported in tenant functional currency and grouped by offset account.
- GST preparation pack includes posted journal references and posted/unposted/pending counts. Period assignment uses posting date for posted reversals and invoice date for unposted requests. Store Admin explains that internal journal posting is not statutory ITC set-off or final tax payable.
- GAP-203 remains PARTIAL for statutory ITC set-off order, legal eligibility, complete GST adjustments/amendments, GSTN validation and filing. Contract authored, not executed; build/API/PostgreSQL/RLS/FX/browser acceptance owner-deferred.

## P468 — GST return adjustment register
- Added functional-currency GST return adjustments for customer/supplier credit notes, debit notes, prior-period corrections, advances and other finance-reviewed changes. Entries include direction, return period, original period, taxable base, CGST/SGST/IGST/cess, HSN/SAC, source/evidence references and idempotency fingerprint.
- Added independent MFA review, tenant RLS, immutable adjustment scope, guarded status transitions and append-only events. Approved/pending/rejected records feed GST component reconciliation and the GST preparation pack.
- GST summary explicitly labels output-minus-input as a preliminary difference before statutory set-off/return adjustments; the legacy netTaxPayable field remains compatibility-only and is not final tax payable. GAP-203 remains PARTIAL for statutory rules, automated set-off, GSTN validation and filing. Contract authored, not executed; migration/build/PostgreSQL/RLS/concurrency/API/browser acceptance owner-deferred.

## P469 — GSTR-3B ITC utilization preview
- Added a preliminary ITC set-off preview using evidence-referenced opening electronic credit ledger balances and approved supplier ITC eligible lines converted by invoice FX snapshot. Approved ITC reversals reduce available credit.
- Added explicit input/output tax side to return adjustments. The preview applies IGST-first utilization, separately configurable order for IGST credit to CGST/SGST liabilities and CGST/SGST credits to IGST liability; each credit head first offsets its own liability and CGST/SGST never offset each other, and cess against cess only. RCM liabilities are cash-only; RCM ITC remains separately reported and excluded pending verified payment evidence.
- Reports remaining liability, cash requirement before cash ledger balance, unused credit and set-off allocations. GAP-203 remains PARTIAL for complete statutory return adjustments, RCM ITC/payment verification, GSTN validation/authentication/filing. Contract authored, not executed; local migration/build/PostgreSQL/RLS/FX/API/browser acceptance owner-deferred.

## P470 — RCM payment allocation to invoice assessment and bank evidence
- RCM payment allocations now optionally link to a tenant-owned RCM assessment and the component liability account captured by the original RCM journal. Linked allocations are FX-converted and capped cumulatively against the assessed component; multiple assessments may share a liability account while aggregate request totals remain outstanding-liability capped.
- Existing aggregate account allocations remain compatible but do not qualify as invoice-specific RCM ITC evidence. Payment request listing exposes linked assessment IDs and bank statement match status; Store Admin prompts for the evidence link.
- Corrected double-escaped digit-only amount validation in the RCM payment service and route. GAP-203 remains PARTIAL; government challan/GSTN verification, full statutory return coverage and filing remain outstanding. Contract authored, not executed; local validation owner-deferred.

## P471 — RCM ITC eligibility from bank-matched assessment payments
- GSTR-3B ITC preview now includes RCM ITC only where the assessment is applicable/eligible, the payment request is approved and journal-posted, the allocation is linked to the exact assessment/component liability account, and the payment request is bank-statement matched. Partial payments contribute only the paid amount per component; aggregate unlinked payments do not qualify.
- Current-period RCM cash liability is reduced by bank-matched payments; unpaid eligible components remain excluded from ITC. RCM payment evidence counts and linked/unlinked bank-match readiness are exposed in GST component reconciliation and the preparation pack.
- GAP-203 remains PARTIAL for government challan/GSTN verification, statutory return validation and filing. Contract authored, not executed; build/PostgreSQL/RLS/concurrency/FX/bank/API/browser acceptance owner-deferred.

## P472 — GSTR-1/GSTR-3B source readiness matrix
- Fixed the missing RCM payment service import in the GST preparation pack and bounded RCM payment records to the requested return period.
- Added separate GSTR-1/GSTR-3B source-readiness matrices with blocker codes and warnings for outward HSN/SAC gaps, pending return adjustments, ITC review/reversal issues, input tax component exceptions and incomplete RCM review/assessment/journal evidence. Bank-match and aggregate-only RCM payment warnings are included.
- Electronic submission is explicitly NOT CONFIGURED. The matrix is a source-evidence checklist only, not statutory validation or GSTN filing. GAP-203 remains PARTIAL. Contract authored, not executed; local validation owner-deferred.

## P473 — Governed GST GSP connector and return submission lifecycle
- Added tenant-isolated GSP connector configuration with encrypted credentials, recent-MFA independent approval/rejection, single-approved-connector guard and disable lifecycle.
- Added source-readiness-gated GSTR-1/GSTR-3B submission snapshots with immutable payload digest, idempotency and independent review. Approval remains waiting for transport; outbound GSTN/GSP calls are disabled.
- Added Store Admin workbench and source contract. GAP-203 remains PARTIAL for actual provider protocol, GSTN validation/acknowledgement and statutory filing. Migration/build/API/PostgreSQL/RLS/browser/GSP sandbox acceptance remains owner-deferred.

## P474 — GST provider response receipt evidence lifecycle
- Added tenant-scoped, idempotent capture of provider response references, acknowledgement metadata, provider-reported status, response SHA-256 and evidence reference for approved-waiting-transport submissions.
- Added independent MFA review/rejection, immutable evidence, forced RLS and append-only events. Reviewed receipts remain explicitly `recorded_unverified`; no provider/GSTN verification or filing is claimed.
- Contract authored, not executed. Migration/build/PostgreSQL/RLS/API/browser/provider acceptance remains owner-deferred. GAP-203 remains PARTIAL.

## P475 — Governed HSN/SAC and UQC reference catalogue
- Added tenant-maintained effective-dated HSN/SAC/UQC catalogue with source provenance, independent MFA approval, overlap prevention, forced RLS and append-only audit.
- Added date-bounded POS/ecommerce snapshot match report for missing/unmapped codes and UQC mapping/mismatch. This is not official CBIC/GSTN certification. GAP-203 remains PARTIAL; contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser acceptance owner-deferred.

## P476 — GST return readiness integration for HSN/SAC and UQC catalogue
- GST preparation pack now includes P475 catalogue validation; GSTR-1 readiness blocks outward code mappings missing an approved effective-dated tenant reference, missing UQC mapping and UQC mismatch.
- Pack digest covers the validation evidence and warns that tenant catalogue matches are not official CBIC/GSTN certification. GAP-203 remains PARTIAL; contract authored, not executed; build/database/API/browser/tax acceptance owner-deferred.

## P477 — Supplier invoice UQC capture and purchase catalogue reconciliation
- Added optional UQC capture to supplier invoice lines and purchase summary grouping. Added date-bounded supplier invoice HSN/SAC/UQC match report against the approved tenant catalogue and included it in the audited GST preparation pack as a review warning.
- GAP-203 remains PARTIAL; supplier-entered values are not official code validation or ITC eligibility. Contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser acceptance owner-deferred.

## P478 — Governed GST ITC utilization preview records
- Added immutable, tenant-scoped GSTR-3B ITC utilization preview snapshots with SHA-256, idempotency and independent recent-MFA review. Approved snapshots are included in the audited GST preparation pack; absence is a readiness warning.
- Internal preliminary calculation only; no statutory set-off/GSTN filing claim. GAP-203 remains PARTIAL; contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser/tax acceptance owner-deferred.

## P479 — GSTR-3B opening ledger and liability evidence
- Added idempotent tenant-scoped electronic cash ledger/opening tax liability evidence by return period, independent MFA review, single-approved record guard, forced RLS and append-only audit.
- Approved evidence is included in the GST preparation pack; missing cash/liability opening evidence is a warning. Portal values remain manually transcribed and unverified. GAP-203 remains PARTIAL; contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser acceptance owner-deferred.

## P480 — GSTR-3B source-to-return evidence reconciliation
- GST preparation pack now reconciles approved ITC preview and approved opening cash ledger by tax component, reports preliminary cash due/available/shortfall and includes opening tax-liability evidence references.
- Shortfall/missing evidence warnings are included in the pack digest. This is internal preliminary reconciliation only; portal balances and statutory liability remain unverified. GAP-203 remains PARTIAL; contract authored, not executed; build/database/API/browser/tax acceptance owner-deferred.

## P481 — GST return adjustment direction and period integrity
- Enforced correct customer/supplier credit/debit tax-side direction and required strictly earlier original periods for prior-period corrections at service and database layers.
- Audited GST pack now summarizes output/input adjustment counts and amounts and blocks invalid prior-period correction references by return type. GAP-203 remains PARTIAL; contract authored, not executed; migration/build/PostgreSQL/RLS/API/browser/tax acceptance owner-deferred.

## P482 — GST return period readiness sign-off
- Added exact-period GSTR-1/GSTR-3B readiness sign-off with blocker gating, exact warning acknowledgements, normalized source-pack digest, idempotency and independent MFA review.
- Reviewer revalidates source digest before approval. GST submission preparation now requires and persists the exact approved period-review reference. Transport remains disabled; GAP-203 remains PARTIAL. Contract authored, not executed; runtime/build/database/API/browser/tax acceptance owner-deferred.

## P483 — Partial marketplace seller reserve releases
- Added cumulative reserve released/pending balances, idempotent partial release requests, sequential unresolved-request guard, portion-based transfer/netting finalization, rejection and definitive-failure rollback.
- Superadmin now supports partial/full amount requests and shows released/pending/available balances. GAP-182 remains PARTIAL for accounting journal mapping, provider sandbox, finance sign-off and runtime acceptance. Contract authored, not executed.

## P485 — Marketplace seller reserve journal visibility and tenant correlation
- Bound hold/release journal references and accounting-exception queries to the reserve tenant; exposed a bounded latest-100 exception detail list to authorized platform readers.
- Preserved P484's dedicated marketplace seller cash-clearing account. Added source contracts. GAP-182 remains PARTIAL for finance sign-off, provider sandbox and runtime accounting acceptance; contract authored, not executed.

## P486 — Historical marketplace seller reserve cash-clearing reconciliation
- Added additive tenant-correlated balanced reclassification journals for exact confirmed historical reserve-release credits from 1010 to dedicated 1020 marketplace seller cash clearing.
- Original journals remain unchanged; duplicate reclassification is prevented; ambiguous/mismatched cases are retained as explicit finance exceptions. Guarded rollback refuses to remove posted accounting evidence.
- Contract authored but not executed. Migration/rollback, PostgreSQL/RLS, concurrency, build, provider sandbox and finance sign-off remain owner-deferred. GAP-182 remains PARTIAL.

## P487 — Seller reserve journal integrity monitoring
- Added bounded read-only platform diagnostics for missing/unbalanced reserve hold, confirmed release and required historical 1010-to-1020 reclassification journals. All reserve/release/journal joins are tenant-correlated and access requires marketplace route-read permission.
- Added a Superadmin read-only integrity panel and focused source contract. Contract authored but not executed; API/PostgreSQL/RLS/query-performance/build/browser and finance acceptance remain owner-deferred. GAP-182 remains PARTIAL.


## P488 — Seller reserve exception disposition
- Source delivered: append-only proposal/decision tables, RLS policies, immutable triggers, idempotent proposal API, independent MFA-protected review API and read queue.
- Corrected decisions require a balanced journal tied to the same tenant and release. GAP-182 remains PARTIAL pending finance sign-off, provider sandbox and runtime accounting acceptance.


## P489 — Seller reserve exception lifecycle hardening
- Added row-locked exception proposal sequencing, pending/approved disposition gate, rejected-request resubmission and payload-bound idempotency replay conflict handling.
- GAP-182 remains PARTIAL; source contract extended but not executed.


## P490 — Seller reserve exception disposition monitoring
- Added tenant-filterable status aggregation and Superadmin queue summary across unreviewed, pending, rejected, escalated, accepted-with-rationale and corrected exception dispositions.
- GAP-182 remains PARTIAL; no global count or status promotion is claimed.


## P491 — Seller reserve account-level journal integrity
- Added exact account/amount validation for reserve hold, confirmed release and historical cash-clearing reclassification journals, with a Superadmin diagnostics view.
- GAP-182 remains PARTIAL; finance sign-off and runtime/provider acceptance remain outstanding.


## P492 — Seller reserve provider transfer evidence integrity
- Added persisted provider transfer snapshot verification for confirmed reserve releases and Superadmin diagnostics. This is not a live provider verification or sandbox acceptance. GAP-182 remains PARTIAL.


## P493 — Decision-time correction journal revalidation
- Added request-row locking and approval-time revalidation of corrected reserve journal evidence against the same tenant/release and balanced P486 reclassification journal.
- GAP-182 remains PARTIAL; contract extended but not executed.


## P494 — Exact correction journal account validation
- Corrected disposition approval now checks the confirmed source release and exact 1010-to-1020 reclassification amounts/accounts, including zero unexpected account balances.
- GAP-182 remains PARTIAL; source contract extended, not executed.


## P495 — Commerce chargeback posting retry governance
- Added bounded exponential retry/backoff, dead-letter state after ten failures, governed manual retry and Superadmin posting queue controls for commerce chargeback ledger postings.
- GAP-139 remains PARTIAL; provider chargeback automation and runtime acceptance remain open.


## P496 — Aged provider evidence submission reconciliation queue
- Added bounded aged-submission discovery and MFA/permission-gated batch reconciliation (maximum 25) for provider-ambiguous evidence submissions. Existing provider lookup, identity validation and append-only audit events are reused.
- GAP-102 remains PARTIAL; provider-specific certification and runtime acceptance remain outstanding.


## P497 — Superadmin chargeback posting execution control
- Added an operator control to run the existing bounded, MFA-protected chargeback posting reconciliation endpoint from Superadmin and display the per-run outcome totals.
- GAP-139 remains PARTIAL; this is internal ledger posting, not external provider chargeback automation.


## P498 — Tenant-wide aged evidence reconciliation
- Added tenant-wide stale evidence submission queue and controlled batch reconciliation across disputes, with dispute/provider identity, per-item outcome and 25-record cap.
- GAP-102 remains PARTIAL; provider-specific certification and runtime acceptance remain outstanding.


## P499 — Provider evidence submission retry governance
- Added durable retry scheduling, capped exponential backoff, ten-attempt dead-lettering for definitive provider rejections and safe immediate retry for pre-dispatch failures. Ambiguous outcomes remain reconciliation-only.
- GAP-102 remains PARTIAL; provider certification/runtime acceptance remain outstanding.


## P500 — P499 source artifact restoration
- Restored the full P499 evidence retry migration/rollback, service implementation, UI and contract source payloads where literal blob identifiers had been committed instead of source text. No functional scope promotion; GAP-102 remains PARTIAL.


## P501 — P499/P500 source payload integrity correction
- Corrected the Git tree entries for P499 retry migration/rollback, evidence submission service, RefundDisputes UI and contract to use verified original source blobs. This supersedes P500's inaccurate statement that the source bodies had been restored.
- GAP-102 remains PARTIAL; no runtime acceptance claimed.


## P502 — Commerce chargeback ledger posting integrity
- Added bounded tenant-scoped audit of chargeback outbox-to-ledger-to-journal integrity and Superadmin diagnostics for missing, mismatched or unbalanced postings.
- GAP-139 remains PARTIAL; external provider automation and runtime/finance acceptance remain outstanding.


## P503 — Superadmin chargeback integrity diagnostics surface
- Added the missing Superadmin control and flagged-record summary for P502's chargeback ledger integrity endpoint. GAP-139 remains PARTIAL.


## P504 — P503 Superadmin source payload correction
- Restored the verified full Superadmin chargeback integrity panel and UI contract source blobs; P503's first commit had written blob identifiers as file contents. P502 backend diagnostics remain present.


## P505 — Evidence submission identity-bound manual retry
- Added per-submission manual retry with exact evidence fingerprint/record identity guard and UI backoff/attempt-limit gating. Existing MFA and submit permission apply. GAP-102 remains PARTIAL.


## P506 — Exchange settlement status convergence
- Corrected derived exchange settlement states to require posted replacement bill and actual tender/refund completion; confirmed refunds against unposted replacement bills now require reconciliation. GAP-211 remains PARTIAL.


## P507 — Ecommerce disposed-return loss accounting
- Added confirmed-refund accounting for disposed ecommerce return lines, reclassifying original COGS to inventory shrinkage 5400 rather than inventory asset 1200. GAP-211 remains PARTIAL.


## P508 — P507 source payload correction
- Restored verified full P507 finance service and regression contract source blobs; supersedes the initial P507 tree entries that contained literal blob IDs.


## P509 — Return COGS chronology and cumulative allocation safety
- Added chronology guard for earlier unconfirmed return refunds and cumulative quantity allocation that includes earlier confirmed return lines even when a rounded journal delta was zero. Prior cost includes restock and disposal journals.
- GAP-211 remains PARTIAL.


## P510 — Exchange settlement amount reconciliation
- Added exact amount-based settlement derivation and receipt progress totals/variances for customer-due and customer-refund exchanges. GAP-211 remains PARTIAL.


## P511 — Exchange receipt journal integrity evidence
- Added receipt-level journal balance and expected-source completeness diagnostics for exchange return, posted replacement bill and confirmed refund journals. GAP-211 remains PARTIAL.


## P512 — Inspection-gated ecommerce return refunds
- Deferred paid return refund creation until store inspection completion. Added immutable inspection-completion evidence, line-state gate, refund creation after completion, tenant-scoped RLS and MFA-protected store endpoint/Superadmin control.
- GAP-211 remains PARTIAL for return valuation, exchange price-difference accounting and end-to-end POD convergence.


## P513 — Exact per-line ecommerce return scope
- Added immutable tenant-scoped requested return line quantities, exact inspection quantity enforcement and completion checks requiring every requested line to be fully inspected. Store review UI displays the approved scope.
- GAP-211 remains PARTIAL; refund amount valuation and end-to-end POD convergence remain open.


## P514 — Customer partial-return selector and legacy scope backfill
- Added customer partial-return selector and remaining-quantity API, retained full-order guest default, and backfilled legacy P512 requests into immutable return scope.
- GAP-211 remains PARTIAL; refund amount valuation, guest partial selection and POD convergence remain open.


## P515 — Value-based partial return refund calculation
- Added exact BigInt cumulative line-value allocation for partial return refunds, blocked overlapping open requests on the same line, capped overrides at calculated value and exposed expected value to store reviewers.
- GAP-211 remains PARTIAL; POD and full lifecycle integration remain open.


## P516 — Delivery POD linkage for ecommerce returns
- Added exact delivery-proof linkage to return requests, recent proof verification at inspection completion, legacy backfill and Superadmin POD status. GAP-211 remains PARTIAL.


## P517 — Return POD order and identity integrity
- Added composite database correlation constraints and completion-time checks for exact return request/order/delivery/proof/driver/timestamp linkage. Store Admin shows linked POD provenance. GAP-211 remains PARTIAL.


## P518 — Guest partial-return selection
- Added guest returnable-line lookup, guest partial-return request schema and storefront selector using guest session token. GAP-211 remains PARTIAL.


## P519 — Commerce chargeback evidence readiness gate
- Added complete evidence requirements and deadline-aware transition gate for commerce chargebacks; Superadmin shows readiness and missing categories. GAP-139 remains PARTIAL.


## P520 — Commerce chargeback provider evidence submission
- Added configured provider evidence adapter dispatch, durable submission history and unknown-outcome preservation. GAP-139 remains PARTIAL.


## P521 — Commerce chargeback provider evidence reconciliation
- Added exact-identity provider status reconciliation for pending/unknown evidence submissions, with MFA-protected controls and append-only outcome history. GAP-139 remains PARTIAL.


## P522 — Ecommerce exchange quote and price-difference model
- Added ecommerce exchange quote API, price/tax snapshots, signed settlement difference, idempotency/expiry and shared return-line reservations. GAP-211 remains PARTIAL; collection/refund and replacement fulfilment remain open.


## P523 — Ecommerce exchange quote acceptance and customer journey
- Added authenticated/guest exchange quote acceptance and cancellation plus storefront quote and price-difference review. GAP-211 remains PARTIAL.


## P524 — Ecommerce exchange inspection gate
- Added MFA-protected store exchange inspection, exact per-line quantity completion and immutable attestation. GAP-211 remains PARTIAL.


## P525 — Ecommerce exchange quote acceptance and settlement intents
- Added quote acceptance, stale-quote expiry, durable idempotent even/customer-due/customer-refund settlement intents and append-only events. Legacy accepted quotes are backfilled; cancellation is blocked after settlement begins. GAP-211 remains PARTIAL.


## P526 — Ecommerce exchange replacement stock reservation
- Added MFA-protected store reservation API, exact replacement-line scope checks, inventory reservation integration and partial-failure compensation tracking. Requires completed inspection and settled exchange difference.
- GAP-211 remains PARTIAL; settlement collection/refund and replacement fulfilment remain open.


## P527 — Interrupted exchange reservation batch recovery
- Added MFA-protected stale-batch recovery for exchange replacement inventory reservations, including identity-based stock reservation discovery and compensation handling.
- GAP-211 remains PARTIAL; local interruption/concurrency acceptance remains outstanding.


## P528 — Exchange replacement reservation compensation recovery
- Added explicit compensation retry for exchange replacement inventory batches with unresolved partial stock holds. The action is store-scoped, MFA-protected and retains exception state until all active reservations are released.
- GAP-211 remains PARTIAL.


## P529 — Exchange return inspection location evidence
- Added tenant-correlated warehouse/location/batch provenance to exchange inspection, with required destinations for new restock entries and destination-free disposal records. Legacy rows remain compatible.
- GAP-211 remains PARTIAL; stock movement and disposal accounting are not yet delivered.


## P530 — Exchange inspection source syntax correction
- Fixed two literal escaped newline sequences in P529 inspection service source; restock/disposal location guards now occupy valid TypeScript lines. Build/tests remain unexecuted.


## P531 — Exchange return restock inventory effects
- Added durable inspection inventory effects and a bounded MFA-protected processor for restock receipts. Inventory movement identity is retained; failed effects are retryable and disposal remains a separate finance effect.
- GAP-211 remains PARTIAL; disposal COGS, customer settlement and replacement fulfilment remain open.


## P532 — Ecommerce exchange return COGS and disposal accounting
- Added finance journal posting for exchange restock/disposal effects with original-cost cumulative allocation, 1200/5400 debit classification, 5000 COGS credit, settlement gate and chronology guard.
- GAP-211 remains PARTIAL; provider payment/refund and replacement fulfilment remain open.


## P533 — Razorpay collection for exchange customer-due settlements
- Added Razorpay payment-link collection for authenticated customer-due exchanges, durable attempts, signed callback/webhook confirmation and provider event collision protection. Ambiguous attempts are held for reconciliation.
- GAP-211 remains PARTIAL; guest collection, refunds and replacement fulfilment remain open.


## P534 — Exchange Razorpay payment-link reconciliation
- Added exact-reference, P212-governed reconciliation for unknown/requesting exchange payment links, including captured-payment confirmation and expired-link recovery to payment_due.
- GAP-211 remains PARTIAL; refund collection and replacement fulfilment remain open.


## P535 — Razorpay refund execution for exchange customer-refund settlements
- Added exchange-specific Razorpay refund intent, cumulative refund guard, P212-governed dispatch/reconciliation and signed webhook confirmation with manual-review failure state.
- GAP-211 remains PARTIAL; guest refund and replacement fulfilment remain open.


## P536 — Exchange replacement fulfilment and inventory issue
- Added store-scoped replacement fulfilment creation, address/line snapshots and idempotent stock issue from reserved replacement inventory. Interrupted dispatches can resume safely.
- GAP-211 remains PARTIAL; carrier and POD integration remain open.


## P537 — Exchange replacement carrier tracking
- Added tenant-unique carrier tracking assignment and webhook status updates for exchange replacement fulfilments, preserving the recipient-proof gate before delivery completion.
- GAP-211 remains PARTIAL; carrier booking and POD remain open.


## P538 — Exchange replacement recipient proof of delivery
- Added customer OTP challenge, signature proof, abuse limits and immutable proof records for exchange replacement fulfilment. Completion requires valid OTP and recipient signature.
- GAP-211 remains PARTIAL; photo and guest proof remain open.


## P539 — Exchange replacement delivery proof photo evidence
- Added optional bounded JPEG/PNG evidence to customer exchange delivery proof, with SHA-256 verification and private customer-only retrieval.
- GAP-211 remains PARTIAL; guest proof and runtime acceptance remain open.


## P540 — Exchange replacement sale finance journal
- Added replacement-sale accounting for ecommerce exchanges with 2300 exchange credit application, 1020 collection/refund difference, 4000 revenue and 2110–2140 output GST, guarded by quote totals and balanced journal validation.
- GAP-211 remains PARTIAL; automated posting orchestration remains open.


## P541 — Exchange accounting orchestration and recovery
- Added recoverable ordered orchestration for exchange return COGS/disposal and replacement-sale journals, including persisted step checkpoints, stale processing lease recovery, finance/MFA-protected execution and status listing.
- GAP-211 remains PARTIAL; guest exchange paths and runtime/finance acceptance remain open.


## P542 — Exchange accounting orchestration source-integrity repair
- Restored full finance service source and reattached the P541 exchange accounting orchestration function; added source-integrity contract coverage. GAP-211 remains PARTIAL.


## P543 — Exchange lifecycle financial reconciliation diagnostics
- Added read-only cross-lifecycle diagnostics for settlement, provider confirmation, return COGS journals, replacement-sale journal, delivery proof and orchestration failures.
- GAP-211 remains PARTIAL; reconciliation visibility does not close underlying issues.


## P544 — Bounded exchange accounting backlog processing
- Added finance/MFA-protected bounded batch processing for eligible exchange accounting bundles, with per-quote failure isolation and recoverable orchestration.
- GAP-211 remains PARTIAL; no scheduled worker or runtime acceptance is claimed.


## P545 — Exchange accounting orchestration worker
- Added polling worker, dedicated tenant service-user identity, bounded processing settings, graceful shutdown, package command and runbook.
- GAP-211 remains PARTIAL; deployment and runtime/finance acceptance remain open.


## P546 — Exchange accounting retry governance
- Added exponential retry scheduling, dead-letter after eight attempts, due-only worker selection and finance/MFA-protected manual retry.
- GAP-211 remains PARTIAL; runtime/worker acceptance remains outstanding.


## P547 — Guest exchange settlement and delivery proof
- Added guest-session scoped exchange payment collection/reconciliation and replacement delivery OTP/signature/photo proof endpoints.
- GAP-211 remains PARTIAL; provider/SMS/storage/browser acceptance remains open.


## P548 — Guest exchange settlement visibility and route integrity
- Added guest exchange settlement/payment/refund status visibility and corrected storefront exchange service imports.
- GAP-211 remains PARTIAL; local runtime/build acceptance remains open.


## P549 — Exchange customer refund reconciliation worker
- Added a background worker for exchange refund dispatch/reconciliation with explicit enablement, tenant service identity, bounded polling/cooldown and manual-review exclusion.
- GAP-211 remains PARTIAL; provider sandbox and production acceptance remain open.


## P550 — Exchange customer payment reconciliation worker
- Added a background worker for exchange customer-due payment-link reconciliation with tenant service-user scope, bounded polling/batch and attempt cooldown.
- GAP-211 remains PARTIAL; provider/runtime acceptance remains open.


## P551 — Exchange replacement carrier booking
- Added carrier adapter booking for exchange replacement fulfilments, source-specific carrier shipment identity, provider lookup recovery and store/MFA-protected endpoint.
- GAP-211 remains PARTIAL; carrier sandbox/runtime acceptance remains outstanding.


## P552 — Exchange carrier tracking reconciliation worker
- Added exchange-only tracking poller with durable schedule, exponential backoff, consecutive-failure disablement and immutable webhook event processing.
- GAP-211 remains PARTIAL; carrier sandbox/runtime acceptance remains open.


## P553 — Exchange carrier booking recovery worker
- Added provider-lookup-first recovery for ambiguous exchange carrier bookings with durable retry schedule, capped backoff and manual-review stop condition.
- GAP-211 remains PARTIAL; carrier runtime acceptance remains open.


## Section F — P554 implementation update — 2026-12-04
- Added concurrency-safe lease claims to the exchange carrier tracking poller using row locks and SKIP LOCKED. Lease expiry enables crash recovery; only the lease owner can record poll success/failure and release the lease.
- GAP-211 remains PARTIAL. Regression contract authored, not executed; migration/rollback, PostgreSQL multi-worker concurrency, carrier sandbox and production acceptance remain owner-deferred.


## P555 — Store Admin exchange operations workbench
- Added Store Admin exchange inspection and replacement fulfilment/carrier operations UI, plus carrier/tracking details in the fulfilment response.
- GAP-211 remains PARTIAL; browser/build and inventory/carrier acceptance remain open.


## Section F — P556 implementation update — 2026-12-04
- Restored the full P554 leased exchange carrier tracking worker source; strengthened its source contract to detect hash-only content corruption. Lease claim, expiry, attempt accounting and owner-fenced updates are preserved.
- GAP-211 remains PARTIAL. Contract authored, not executed; runtime and carrier acceptance remain owner-deferred.


## P557 — Exchange fulfilment tracking metadata completion
- Completed carrier/tracking/dispatched fields in exchange fulfilment detail API and added API/UI contract coverage.
- GAP-211 remains PARTIAL.


## P558 — Customer exchange fulfilment and POD status visibility
- Added authenticated and guest customer exchange fulfilment status endpoints covering carrier/tracking, inventory issue and POD verification summary.
- GAP-211 remains PARTIAL; runtime/browser acceptance remains open.


## Section F — P559 implementation update — 2026-12-04
- Added tenant/store/quote-correlated operator reconciliation for uncertain/manual-review exchange carrier bookings, protected by commerce order-management permission and recent MFA. Store Admin now displays the linked carrier shipment and recovery action.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/RLS, TypeScript/build, carrier sandbox and browser acceptance remain owner-deferred.


## Section F — P560 implementation update — 2026-12-04
- Added concurrency-safe lease claims to the exchange carrier booking recovery worker using row locks and SKIP LOCKED. Expired leases enable crash recovery; only the lease owner can record recovery success/failure and clear the lease.
- GAP-211 remains PARTIAL. Regression contract authored, not executed; migration/rollback, PostgreSQL multi-worker concurrency, carrier sandbox and production acceptance remain owner-deferred.


## Section F — P561 implementation update — 2026-12-04
- Added Store Admin Accounting visibility for exchange lifecycle discrepancies and orchestration attempts/errors/next retry/dead-letter state. Added process-due and dead-letter retry controls using existing finance permission and recent MFA gates.
- GAP-211 remains PARTIAL. Contract authored, not executed; local build/API/PostgreSQL/RLS/finance/browser acceptance remains owner-deferred.


## Section F — P562 implementation update — 2026-12-04
- Extended exchange lifecycle reconciliation with carrier shipment identity/status, tracking, replacement fulfilment line issue counts and proof verification timestamp. Added flags for incomplete stock issue, missing tracking, carrier booking review, fulfilled-but-not-delivered and delivered-without-proof states.
- Store Admin Accounting now shows these fields alongside issue codes. GAP-211 remains PARTIAL. Contract authored, not executed; SQL plan/PostgreSQL/RLS/API/build/finance/browser acceptance remains owner-deferred.


## Section F — P563 implementation update — 2026-12-04
- Restored tenant/order/quote/customer-correlated exchange fulfilment status API and added authenticated route. Customer Mobile now loads exchange quote statuses for regular orders and marketplace child orders and displays replacement fulfilment, carrier/tracking, inventory issue and POD verification.
- Existing guest route is preserved. GAP-211 remains PARTIAL. Contract authored, not executed; API/RLS/build/mobile acceptance remains owner-deferred.


## Section F — P564 implementation update — 2026-12-04
- Added authenticated customer exchange settlement status and Customer Mobile display of settlement type/amount/status, latest payment attempt and refund state alongside fulfilment/POD status. Guest route remains supported.
- GAP-211 remains PARTIAL. Contract authored, not executed; TypeScript/build, authenticated/guest API, PostgreSQL/RLS and mobile acceptance remain owner-deferred.


## Section F — P565 implementation update — 2026-12-04
- Added Customer Mobile Pay exchange difference action for payment_due and Check exchange payment action for pending/unknown states. Both authenticated and guest paths reuse existing provider session/reconciliation APIs; checkout URL is HTTPS validated before opening.
- GAP-211 remains PARTIAL. Contract authored, not executed; TypeScript/build, Razorpay sandbox, deep-link/return and mobile device acceptance remain owner-deferred.


## Section F — P566 implementation update — 2026-12-04
- Added Customer Mobile Accept exchange / Decline actions for quoted exchange offers, quote expiry display and state refresh. Uses existing authenticated and guest quote decision APIs for regular and marketplace child orders.
- GAP-211 remains PARTIAL. Contract authored, not executed; TypeScript/build, authenticated/guest API, expiry/race and mobile device acceptance remain owner-deferred.


## Section F — P567 implementation update — 2026-12-04
- Customer Mobile can now request exchange quotes on completed, paid orders by selecting return line/quantity and an available replacement variant/quantity, with a reason and idempotency key. Authenticated and guest paths are supported; order detail refreshes to show the quote.
- GAP-211 remains PARTIAL. Contract authored, not executed; TypeScript/build, authenticated/guest API, quantity/reservation concurrency and mobile device acceptance remain owner-deferred.


## Section F — P568 implementation update — 2026-12-04
- Extended Customer Mobile exchange request builder to support multiple return lines and replacement variants with editable quantities. Submits one idempotent request through existing authenticated/guest APIs.
- GAP-211 remains PARTIAL. Contract authored, not executed; TypeScript/build, API, reservation concurrency and mobile device acceptance remain owner-deferred.


## Section F — P569 implementation update — 2026-12-04
- Customer Mobile now loads authenticated/guest server-computed returnable lines, hides exhausted lines and enforces each return quantity within the remaining quantity before submitting multi-line exchange requests.
- GAP-211 remains PARTIAL. Contract authored, not executed; TypeScript/build, API, concurrent reservation and mobile device acceptance remain owner-deferred.


## Section F — P570 implementation update — 2026-12-04
- Customer Mobile exchange quote submission now uses a persisted draft-scoped idempotency key. Unchanged drafts reuse the key after network interruption; changed drafts get a new key. The key is cleared only after successful response for both authenticated and guest customers.
- GAP-211 remains PARTIAL. Source contract authored but not executed; Expo build, device SecureStore and API acceptance remain deferred.


## Section F — P571 implementation update — 2026-12-04
- Persisted complete exchange draft and original idempotency key; Customer Mobile restores it on reopening the same order only for the same tenant/store and guest/authenticated mode. Successful submission clears the saved draft.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo build and device recovery acceptance remain deferred.


## Section F — P572 implementation update — 2026-12-04
- Customer Mobile now reconciles a persisted ambiguous exchange draft against server-loaded quotes before restoring it. Matching reason and complete line/quantity sets suppress duplicate restoration and clear stale local request state.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/device/API acceptance remains deferred.


## Section F — P573 implementation update — 2026-12-04
- Customer Mobile now reconciles restored exchange drafts with fresh server remaining quantities, removing exhausted lines and clamping over-limit quantities. A failed returnable-lines read preserves the saved draft instead of deleting it.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/device/concurrency/API acceptance remains deferred.


## Section F — P574 implementation update — 2026-12-04
- Added customer-visible exchange quote details in Customer Mobile: returned/replacement items and quantities, returned/replacement values, signed difference and settlement type. Existing decision/payment/fulfilment actions remain.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/device/currency acceptance remains deferred.


## Section F — P575 implementation update — 2026-12-04
- Enriched exchange quote returned-line records with original product name, SKU and line number; Customer Mobile now displays readable product identity with UUID fallback.
- GAP-211 remains PARTIAL. Contract authored, not executed; PostgreSQL/API/Expo/device acceptance remains deferred.


## Section F — P576 implementation update — 2026-12-04
- Replaced the single shared exchange draft key with tenant/store/order/customer-mode scoped storage and added migration for the prior single-key draft format. Multiple order drafts can now be retained independently.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/device/multi-order recovery acceptance remains deferred.


## Section F — P577 implementation update — 2026-12-04
- Completed the per-order exchange draft storage wiring: submit, restore and cleanup all use the same tenant/store/order/guest-mode key. Matching legacy drafts migrate without changing the original idempotency key. Added explicit source contract coverage.
- P577 corrects incomplete UI wiring in P576. GAP-211 remains PARTIAL; contract not executed and device acceptance remains deferred.


## Section F — P578 implementation update — 2026-12-04
- Added Customer Mobile return selection for completed paid orders: multiple eligible order lines, per-line quantities bounded by server remaining amounts, and authenticated/guest submission of selected scope. Existing cancellation path for in-progress orders remains.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/device/API acceptance remains deferred.


## Section F — P579 implementation update — 2026-12-04
- Added durable Customer Mobile idempotency for return and cancellation requests. Full request and key are persisted before authenticated/guest submission and reused for unchanged retries after ambiguous failures.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/device/API/concurrency acceptance remains deferred.


## Section F — P580 implementation update — 2026-12-04
- Added authenticated/guest return and cancellation history to Customer Mobile order details, including request state, reason, selected line quantities, store response and refund state. API history now includes product names/SKUs for returned lines.
- GAP-211 remains PARTIAL. Contract authored, not executed; database/API/mobile acceptance remains deferred.


## Section F — P581 implementation update — 2026-12-04
- Added indexed cleanup for per-order exchange and return request drafts. Logout now removes all indexed pending drafts and idempotency keys, including multiple orders, before clearing credentials.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/SecureStore/device acceptance remains deferred.


## Section F — P582 implementation update — 2026-12-04
- Selected return submission now refreshes order data and reopens the same order detail so request status/history and returnable quantities are visible immediately. In-progress cancellation flow remains unchanged.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/API/device acceptance remains deferred.


## Section F — P583 implementation update — 2026-12-04
- Return history is now nullable until successfully loaded. Customer Mobile only displays the empty state after a successful empty response; API failures show an unavailable/retry message for authenticated and guest customers.
- GAP-211 remains PARTIAL. Contract authored, not executed; Expo/API/device acceptance remains deferred.


## Section F — P584 implementation update — 2026-12-04
- Added provider refund reference, confirmed timestamp and refund event history to customer return/cancellation records. Customer Mobile displays the provider evidence alongside refund status and amount.
- GAP-211 remains PARTIAL. Contract authored, not executed; DB/API/provider/Expo acceptance remains deferred.


## Section F — P585 implementation update — 2026-12-04
- Added finance-governed remediation actions for exchange settlement exceptions: customer-due payment reconciliation and customer-refund dispatch/reconciliation. Routes require finance journal-manage permission and recent MFA; refund initiation has explicit confirmation in Store Admin.
- GAP-211 remains PARTIAL. Contract authored, not executed; provider/finance/runtime acceptance remains deferred.


## Section F — P586 implementation update — 2026-12-04
- Added refund evidence integrity checks to exchange lifecycle reconciliation: amount, provider reference, confirmation time, immutable event and original payment identity. Store Admin displays refund evidence and dispatch diagnostics; the diagnostic itself is read-only.
- GAP-211 remains PARTIAL. Contract authored, not executed; DB/API/build/finance/Razorpay/browser acceptance remains deferred.


## P587 — Exchange customer payment evidence integrity
- Added customer-due payment evidence validation alongside refund evidence: exact amount/currency, provider reference, payment link, payload hash and immutable confirmation event; exposed details in Store Admin.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P588 — Exchange payment reference consumption uniqueness
- Added serialized provider-reference consumption, one-confirmed-attempt-per-settlement enforcement, and partial unique indexes with duplicate-data preflight.
- GAP-211 remains PARTIAL; contract authored, not executed.


## P589 — Exchange payment attempt freshness diagnostics
- Added stale/expired exchange payment attempt detection and latest attempt diagnostics in Store Admin. No automatic payment-link reissue is triggered.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P590 — Historical duplicate exchange payment evidence diagnostics
- Added duplicate confirmed provider reference and multiple-confirmed-attempt detection to exchange lifecycle reconciliation and Store Admin.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P591 — Exchange refund provider-reference uniqueness
- Added advisory-lock serialization and tenant-scoped unique index for provider refund references, with fail-safe historical duplicate preflight.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P592 — Exchange refund event-to-settlement evidence convergence
- Strengthened confirmed exchange refund evidence checks for exact settlement amount/currency and event/provider-reference/payload-hash correlation.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P593 — Exchange refund attempt freshness diagnostics
- Added stale refund attempt detection and last-update/confirmation timestamps to exchange reconciliation and Store Admin.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P594 — Exchange refund dispatch worker leases
- Added tenant-scoped expiring dispatch leases to serialize provider refund operations and updated the reconciliation worker to skip active leases.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P595 — Exchange refund retry governance
- Added durable retry schedule, capped exponential backoff, ten-attempt manual-review ceiling, worker due-time filtering and finance workbench retry timestamps.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P596 — Finance-reviewed exchange refund recovery
- Added MFA/finance-permission-protected manual-review reopen workflow with append-only evidence and forced provider reconciliation before possible redispatch. Added finance wrappers and corrected malformed SQL quoting.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P597 — Exchange refund review audit visibility
- Added tenant-correlated immutable refund review history to lifecycle reconciliation and Store Admin, including actor, timestamp, reason and pre-reopen attempt count.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## Section F — P598 implementation update — 2026-12-04
- Added tenant-scoped expiring reconciliation leases around refund-dispute evidence provider status lookups. Claim is serialized under row lock; only the lease owner can apply a reconciliation result. Successful/failed lookups release the lease; a two-minute expiry recovers abandoned claims.
- Stale reconciliation queue excludes active leases. GAP-102 remains PARTIAL; contract authored but not executed, and provider/runtime acceptance remains deferred.


## P599 — Bounded exchange refund review history
- Added bounded ten-event refund review history to exchange finance reconciliation and Store Admin.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## P600 — Customer exchange settlement evidence transparency
- Added provider reference, confirmation timestamp, dispatch error/attempt details and immutable event timelines to authenticated/guest exchange settlement status; Customer Mobile displays them.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## Section F — P601 implementation update — 2026-12-04
- Added immutable exchange refund reopen requests and independent review decisions, with tenant RLS, append-only enforcement, self-approval prevention and MFA-protected finance endpoints.
- Approval revalidates manual-review state and dispatch-attempt count before reopening to outcome_unknown. Store Admin exposes pending requests and approve/reject actions.
- GAP-211 remains PARTIAL; contract authored, not executed, and migration/RLS/build/browser/finance/provider acceptance remain deferred.


## Section F — P602 implementation update — 2026-12-04
- Added a tenant-scoped bounded latest-ten history endpoint for exchange refund reopen requests and independent decisions. Store Admin now shows request/reviewer, request and decision notes, timestamps, prior dispatch attempts and pending/approved/rejected state.
- GAP-211 remains PARTIAL; source contract authored, not executed. PostgreSQL/RLS/query plan, TypeScript/build, browser, finance and Razorpay sandbox acceptance remain deferred.


## P603 — Exchange settlement customer evidence projection completion
- Completed the backend projection for customer payment/refund evidence and immutable event timelines consumed by Customer Mobile. Authenticated and guest routes share the same tenant/customer-scoped query.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## Section F — P604 implementation update — 2026-12-04
- Added out-of-order provider dispute snapshot protection. Stale events are retained in immutable provider event history with an explanatory note, while current dispute state and financial/marketplace side effects remain unchanged.
- Added freshness contract unit tests and a focused source regression contract. Tests are authored, not executed. GAP-139 remains PARTIAL.


## P605 — Bounded customer exchange event timelines
- Limited customer-facing payment/refund event history payloads to the latest 20 events and retained total counts; Customer Mobile displays the window/count.
- GAP-211 remains PARTIAL; source contract authored, not executed.


## Section F — P607 implementation update — 2026-12-04
- Added immutable maker-checker recovery for ambiguous refund-dispute evidence submissions missing provider references. A verified provider ID and HTTPS support/dashboard evidence are submitted for independent review; approved IDs are attached only after source/lease revalidation and remain outcome_unknown pending provider lookup.
- Added tenant RLS, append-only evidence, MFA/permission-gated APIs and Superadmin request/review controls. Contract authored, not executed. GAP-102 remains PARTIAL.


## Section F — P608 implementation update — 2026-12-04
- Chargeback posting outbox now uses durable processing leases to prevent concurrent workers from processing the same item and to recover abandoned claims after two minutes. Due-time is rechecked under row lock; retries retain exponential backoff and dead-lettering.
- Contract authored, not executed. GAP-139 remains PARTIAL pending PostgreSQL/RLS, multi-worker and finance/provider acceptance.


## Section F — P609 implementation update — 2026-12-04
- Corrected chargeback worker attempt accounting: terminal entries waiting for the reserve journal no longer consume a posting attempt when deferred. The worker releases its lease and schedules a short retry.
- Regression contract authored, not executed. GAP-139 remains PARTIAL.


## Section F — P610 implementation update — 2026-12-05
- Extended the chargeback posting integrity audit to detect reserve/terminal lifecycle inconsistencies in addition to journal balancing errors.
- Regression contract authored, not executed. GAP-139 remains PARTIAL; local PostgreSQL/RLS, finance, build/API/UI and provider acceptance remain deferred.


## Section F — P611 implementation update — 2026-12-05
- Extended chargeback integrity checks from outbox rows to provider dispute records so missing terminal outbox/journal events can be identified.
- Added findings for unposted expected terminal journals and provider outcome versus financial posting conflicts. Contract authored, not executed; GAP-139 remains PARTIAL.


## Section F — P612 implementation update — 2026-12-05
- Superadmin chargeback integrity diagnostics now identify dispute-level findings even when no outbox row exists, with stable keys and explicit identifier labels.
- P611 source contract regex escaping corrected and route/UI integration assertions added. Contract authored, not executed; GAP-139 remains PARTIAL.


## Section F — P613 implementation update — 2026-12-05
- Added a dedicated scheduled commerce chargeback posting worker with active-tenant iteration, bounded polling/batch configuration, one-shot execution, graceful shutdown and per-tenant error isolation.
- Added package commands, operational runbook and source contract. Contract authored, not executed; GAP-139 remains PARTIAL.


## Section F — P614 implementation update — 2026-12-05
- Added durable expiring leases and bounded retry scheduling to commerce dispute evidence provider reconciliation. Manual and scheduled operations share the same owner-token fenced service path.
- Pending/unknown lookups use capped backoff and stop automatic polling after ten attempts; provider status remains authoritative. Contract authored, not executed; GAP-139 remains PARTIAL.


## Section F — P615 implementation update — 2026-12-05
- Added mandatory finance review reason and immutable audit event for manual chargeback retry; retry event and outbox requeue commit atomically.
- Chargeback queue now exposes retry count and latest review actor/time/reason. Contract authored, not executed; GAP-139 remains PARTIAL.


## Section F — P616 implementation update — 2026-12-05
- Added scheduled polling for active commerce disputes. Due rows use `FOR UPDATE SKIP LOCKED` and expiring owner-token leases; bounded HTTPS provider reads use existing provider-operation governance. Snapshots are applied only through `syncCommerceOrderDisputeWebhook`, preserving event idempotency, stale-event handling, chargeback posting and customer notifications.
- Added retry diagnostics/backoff, migration/rollback, worker commands, runbook and source contract. GAP classifications remain unchanged pending audit and acceptance evidence.
- Migration, PostgreSQL/RLS, multi-worker concurrency, provider sandbox, TypeScript/build and browser acceptance remain owner-deferred.


## Section F — P617 implementation update — 2026-12-05
- Store dispute list/detail responses now expose provider poll timestamps, retry count, lease expiry and last error. Superadmin dispute review displays the polling diagnostics without adding a manual override or changing webhook authority.
- Added a focused source contract. Local typecheck/build, API/browser and migration-backed runtime validation remain owner-deferred. No global GAP status is changed.


## Section F — P618 implementation update — 2026-12-05
- Enforced HTTPS-only provider adapter configuration in the commerce dispute poller, matching the provider governance evidence schema even in development. Corrected Superadmin diagnostic fallback calls for the single-argument formatter and strengthened the worker contract.
- No GAP status changes. Source contracts remain authored but unexecuted; local typecheck/build and provider/database/browser validation remain owner-deferred.


## Section F — P619 implementation update — 2026-12-05
- Corrected the due-dispute claim CTE to put LIMIT before `FOR UPDATE SKIP LOCKED` and changed lease/retry scheduling to numeric interval arithmetic. Strengthened the polling source contract to guard the SQL shape.
- No GAP status changes. PostgreSQL migration/query execution, concurrent worker tests, provider sandbox, typecheck/build and browser acceptance remain owner-deferred.


## Section F — P620 implementation update — 2026-12-05
- Added optional provider snapshot identity checks for dispute ID, payment reference, amount and currency. Any supplied field must match the tenant-stored dispute/payment identity before canonical synchronization; status-only provider adapters remain compatible.
- Added source-contract coverage. Provider-specific response compatibility, sandbox, PostgreSQL, typecheck/build and browser validation remain owner-deferred; no GAP status changes.


## Section F — P621 implementation update — 2026-12-05
- Added bounded streaming for provider dispute snapshots. The worker checks declared Content-Length and enforces a 64 KiB cumulative byte cap while consuming the response stream, cancelling oversized bodies before JSON parsing.
- Extended the source contract. No GAP status changes; provider sandbox, runtime, typecheck/build and browser acceptance remain owner-deferred.


## Section F — P622 implementation update — 2026-12-05
- Added bounded ±20% jitter to provider dispute poll retry delays while preserving the configured minimum poll interval and six-hour maximum. Extended the source contract for the retry policy.
- No GAP status changes. Runtime retry timing, provider rate-limit behavior, typecheck/build and integration acceptance remain owner-deferred.


## Section F — P623 implementation update — 2026-12-05
- Hardened provider adapter startup validation to reject blank/CRLF-bearing API tokens and base URLs with embedded credentials, query strings or fragments; HTTPS remains mandatory. Added source-contract assertions.
- No GAP status changes. Deployment configuration, provider sandbox, runtime and local build validation remain owner-deferred.


## Section F — P624 implementation update — 2026-12-05
- Provider polling adapter keys now use the same lowercase provider-code grammar as P211 governance, failing fast for invalid configuration. Added source-contract coverage.
- No GAP status changes; deployment configuration, provider sandbox, local build and runtime acceptance remain owner-deferred.


## Section F — P625 implementation update — 2026-12-05
- Added a five-minute maximum future-skew guard for provider dispute event timestamps before canonical synchronization. This prevents a faulty provider clock from moving the dispute event watermark into the future and causing valid subsequent events to be ignored as stale.
- Added source-contract coverage. No GAP status changes; provider clock-skew and runtime acceptance remain owner-deferred.


## Section F — P626 implementation update — 2026-12-05
- Reconciled adapter-validation documentation/contracts with executable worker source. Startup now enforces the provider-code grammar, nonblank CR/LF-free tokens, HTTPS-only URLs, and rejects embedded credentials, query strings and fragments.
- No GAP status changes. Deployment/provider sandbox, build and runtime acceptance remain owner-deferred.


## Section F — P627 implementation update — 2026-12-05
- Provider snapshot event IDs must now be nonblank and at most 180 characters, matching `commerce.order_dispute_events.provider_event_id`, before canonical synchronization. Extended the source contract.
- No GAP status changes. Provider adapter compatibility and runtime acceptance remain owner-deferred.


## Section F — P628 implementation update — 2026-12-05
- Added tenant-level error isolation around provider polling claims and per-tenant batches. A tenant database/claim failure is logged and counted, then processing continues for subsequent active tenants.
- Existing dispute-level retry/backoff, lease-token fencing and canonical event synchronization are preserved.
- Added P628 source contract. Tests authored but not executed; PostgreSQL/RLS, multi-tenant failure injection, TypeScript/build and provider sandbox acceptance remain owner-deferred.
- No GAP status changes.


## Section F — P629 implementation update — 2026-12-05
- Added tenant-level error isolation around dispute evidence reconciliation candidate lookup and batch execution. Tenant failures are logged/counted and later tenants continue.
- Existing per-submission reconciliation outcomes, retry cap and lease eligibility remain unchanged.
- P629 source contract authored, not executed; PostgreSQL/RLS, worker concurrency, build/typecheck and provider sandbox acceptance remain owner-deferred. No GAP status changes.


## Section F — P630 implementation update — 2026-12-05
- Added a dedicated tenantErrors metric to provider poll worker summaries, separating tenant-level claim/batch failures from per-dispute provider failures while retaining the aggregate failed count.
- Added P630 source contract. Authored but not executed; local runtime, PostgreSQL/RLS, TypeScript/build and multi-tenant fault-injection acceptance remain owner-deferred. No GAP status changes.


## Section F — P631 implementation update — 2026-12-05
- Corrected tenant-level evidence reconciliation error logging to use an actual newline delimiter, preserving one JSON diagnostic per log line.
- Added focused source contract. Authored but not executed; runtime/build and deployed log-collector acceptance remain owner-deferred. No GAP status changes.


## Section F — P632 implementation update — 2026-12-05
- Tightened provider adapter parsing to require string URL/token values, cap bearer tokens at 4,096 characters and reject surrounding whitespace/CR/LF while preserving HTTPS and URL-component restrictions.
- Reconciled the P628 contract with the P630 tenantErrors metric shape. P632 source contract authored, not executed; deployment/provider sandbox acceptance remains owner-deferred. No GAP status changes.


## Section F — P633 implementation update — 2026-12-05
- Provider polling now requires application/json or application/*+json before reading/parsing provider snapshots. Non-JSON bodies fail with a bounded diagnostic.
- Added focused source contract, authored but not executed. Provider-specific media-type compatibility and sandbox acceptance remain owner-deferred. No GAP status changes.


## Section F — P634 implementation update — 2026-12-05
- Bounded provider occurredAt/evidenceDueAt strings to 64 characters before date parsing and explicitly validates evidenceDueAt type. Existing invalid-date and five-minute future-skew guards remain.
- Added focused source contract. Authored, not executed; provider timestamp compatibility and runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P635 implementation update — 2026-12-05
- Validated provider Content-Length as a non-negative safe integer when supplied; malformed or negative values fail before stream consumption. Existing 64 KiB declared/streamed caps remain.
- Added focused source contract, authored but not executed. Runtime/provider compatibility remains owner-deferred. No GAP status changes.


## Section F — P636 implementation update — 2026-12-05
- Provider event IDs must now be nonblank, already trimmed, single-line and at most 180 characters before canonical dispute synchronization.
- Added focused source contract, authored but not executed. Provider ID compatibility/runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P637 implementation update — 2026-12-05
- Added COMMERCE_DISPUTE_PROVIDER_REQUEST_TIMEOUT_MS (default 10,000 ms, bounded 1,000–30,000 ms) and applied it to AbortSignal.timeout.
- Added focused source contract, authored but not executed. Provider latency/runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P638 implementation update — 2026-12-05
- Changed bounded provider response decoding to fatal UTF-8 mode; malformed byte sequences produce `provider_snapshot_encoding_invalid` instead of replacement characters.
- Added focused source contract, authored but not executed. Provider encoding compatibility/runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P639 implementation update — 2026-12-05
- Provider polling now requires a non-null JSON object snapshot; arrays and primitive JSON values are rejected before event-field validation.
- Added focused source contract, authored but not executed. Provider compatibility/runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P640 implementation update — 2026-12-05
- Provider occurredAt/evidenceDueAt timestamps now require an explicit `Z` or numeric timezone offset before Date.parse, eliminating local-time ambiguity.
- Added focused source contract, authored but not executed. Provider timestamp compatibility/runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P641 implementation update — 2026-12-05
- When provider snapshots include amountMinor/currencyCode, amount must be a non-negative integer within 18 digits and match the stored dispute; currency must be a three-letter code and match stored currency.
- Added focused source contract, authored but not executed. Provider field compatibility/runtime acceptance remain owner-deferred. No GAP status changes.


## Section F — P643 implementation update — 2026-12-05
- Added a dedicated regression contract asserting the corrected provider snapshot regex source for event-ID CR/LF rejection, 18-digit non-negative minor-unit amounts, and explicit timezone offsets on occurredAt/evidenceDueAt.
- Contract authored, not executed. Local test/build, PostgreSQL/RLS, provider sandbox and runtime acceptance remain owner-deferred. No GAP status changes.

## Section F — P644 implementation update — 2026-12-05
- Provider-supplied currency codes must now match exactly three uppercase ASCII letters before persisted-currency comparison; lowercase and mixed-case values no longer pass through normalization.
- Added a focused source contract for the strict format and stored-currency comparison. Contract authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status changes.


## Section F — P645 implementation update — 2026-12-05
- Expanded provider event-ID validation to reject ASCII C0, DEL and C1 control characters while retaining trimming, nonblank and 180-character checks.
- Updated P643 regression coverage and added a focused P645 contract. Authored, not executed; provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P646 implementation update — 2026-12-05
- Provider amountMinor values represented as JSON numbers must now be safe integers before the existing non-negative, 18-digit and stored-amount identity checks.
- Added focused source contract, authored but not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.


## Section F — P647 implementation update — 2026-12-05
- Invalid/negative Content-Length and declared oversized provider responses now cancel their bodies before raising validation errors.
- Focused source contract authored, not executed; runtime/provider acceptance remains owner-deferred. No GAP status changes.

## Section F — P648 implementation update — 2026-12-05
- Non-successful provider HTTP responses now cancel their response bodies before reporting the HTTP status failure.
- Focused source contract authored, not executed; runtime/provider acceptance remains owner-deferred. No GAP status changes.

## Section F — P649 implementation update — 2026-12-05
- Unsupported provider response media types now cancel their response bodies before returning the bounded content-type error.
- Focused source contract authored, not executed; runtime/provider acceptance remains owner-deferred. No GAP status changes.

## Section F — P650 implementation update — 2026-12-05
- Bounded provider response stream readers now release their lock through finally, including error and oversized-body paths.
- Focused source contract authored, not executed; runtime/provider acceptance remains owner-deferred. No GAP status changes.


## Section F — P651 implementation update — 2026-12-05
- Added a consolidated source contract for HTTPS-only provider configuration, redirect rejection, bearer authorization, operation-ID correlation and bounded HTTP timeout.
- Contract authored, not executed. Provider sandbox and local runtime/build acceptance remain owner-deferred. No GAP status changes.

## Section F — P652 implementation update — 2026-12-05
- Added a consolidated source contract for provider dispute/payment identity, amount/currency consistency, supported status values and future event timestamp rejection.
- Contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.


## Section F — P653 implementation update — 2026-12-05
- Centralized response cancellation in a best-effort helper so cancellation failures cannot mask the primary validation error.
- Focused source contract authored, not executed; provider/runtime acceptance remains owner-deferred. No GAP status changes.

## Section F — P654 implementation update — 2026-12-05
- Reader failures and oversized streamed bodies now trigger best-effort reader cancellation, with lock release guaranteed by finally.
- Focused source contract authored, not executed; runtime acceptance remains owner-deferred. No GAP status changes.

## Section F — P655 implementation update — 2026-12-05
- Content-Length now requires decimal digit syntax and a safe integer representation before applying the 64 KiB declared/streamed response cap.
- Focused source contract authored, not executed; provider compatibility/runtime acceptance remains owner-deferred. No GAP status changes.

## Section F — P656 implementation update — 2026-12-05
- Added strict explicit-offset timestamp structure/calendar/time validation for provider occurredAt and evidenceDueAt before Date.parse; event future-skew remains in place.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P657 implementation update — 2026-12-05
- Calendar validation now applies Gregorian leap-year rules directly and rejects year zero, avoiding Date.UTC's 0–99 year coercion.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P658 implementation update — 2026-12-05
- Expanded provider event-ID control-character rejection to include Unicode line and paragraph separators U+2028/U+2029.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P659 implementation update — 2026-12-05
- Provider dispute URLs now resolve relative to the configured adapter base URL, retaining path prefixes such as /v1.
- Source contract authored, not executed. Provider sandbox and local runtime acceptance remain owner-deferred. No GAP status changes.

## Section F — P660 implementation update — 2026-12-05
- Extracted encoded dispute endpoint construction into a dedicated helper to keep path-prefix and identifier-encoding behavior consistent.
- Source contract authored, not executed. Provider sandbox and local runtime acceptance remain owner-deferred. No GAP status changes.

## Section F — P661 implementation update — 2026-12-05
- Canonical provider event hashes now use an explicit normalized projection of consumed snapshot fields, avoiding property-order and unconsumed-extension differences.
- Source contract authored, not executed. Provider event compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P662 implementation update — 2026-12-05
- Malformed provider JSON now maps to a stable provider_snapshot_json_invalid diagnostic.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P663 implementation update — 2026-12-05
- Added source contract coverage for every field included in the canonical provider event hash.
- Contract authored, not executed. No GAP status changes.

## Section F — P664 implementation update — 2026-12-05
- Added source contract coverage proving unconsumed provider extension fields are excluded from canonical event hashing.
- Contract authored, not executed. No GAP status changes.

## Section F — P665 implementation update — 2026-12-05
- Added source contract coverage for stable, bounded malformed-JSON diagnostics.
- Contract authored, not executed. No GAP status changes.

## Section F — P666 implementation update — 2026-12-05
- Canonical event hashes now use persisted dispute/payment identity and financial values as fallbacks when optional provider fields are omitted.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P667 implementation update — 2026-12-05
- Optional amountMinor and currencyCode provider fields now require scalar JSON types before format and identity validation; arrays/objects cannot pass through String coercion.
- Source contract authored, not executed. Provider compatibility and local validation remain owner-deferred. No GAP status changes.

## Section F — P668 implementation update — 2026-12-05
- Updated Snapshot.amountMinor to string | number to match accepted JSON representations while preserving runtime safe-integer validation.
- Source contract authored, not executed. Typecheck/build remains owner-deferred. No GAP status changes.

## Section F — P669 implementation update — 2026-12-05
- Added focused regression coverage for canonical uppercase currency typing and stored-currency identity matching.
- Contract authored, not executed. No GAP status changes.

## Section F — P670 implementation update — 2026-12-05
- Added focused regression coverage for safe integer numbers, bounded decimal strings and persisted amount identity.
- Contract authored, not executed. No GAP status changes.

## Section F — P671 implementation update — 2026-12-05
- Adjusted timestamp regex capture and calendar-array indexing to avoid unchecked indexed-access values under the repository's strict TypeScript configuration.
- Source contract authored, not executed; typecheck/build remains owner-deferred.

## Section F — P672 implementation update — 2026-12-05
- Added an aggregate package command for all focused commerce dispute provider polling source contracts P643–P671.
- Package-script contract authored, not executed; local test execution remains owner-deferred.

## Section F — P673 implementation update — 2026-12-05
- Added a regression contract ensuring the aggregate test command includes every phase-specific contract from P643 through P671.
- Contract authored, not executed.

## Section F — P674 implementation update — 2026-12-05
- Added a provider polling operations runbook with secret-safe adapter configuration, bounded worker settings, execution, failure recovery and local acceptance instructions.
- Runbook does not include real credentials. Runtime acceptance remains owner-deferred.

## Section F — P675 implementation update — 2026-12-05
- Updated README's latest cumulative checkpoint and linked the aggregate provider contract command and operations runbook.
- No GAP classifications changed.

## Section F — P700 implementation update — 2026-12-05
- Added stale commerce dispute evidence dispatch recovery: tenant-scoped bounded worker, database-time stale detection, SKIP LOCKED concurrency, transition to unknown/manual review, append-only event, migration/index/rollback and operator runbook.
- Automatic resend is deliberately disabled because the adapter contract does not declare provider idempotency or lookup-by-idempotency-key and the original request body is not immutably stored.
- Source contract authored, not executed. PostgreSQL/RLS/concurrency, TypeScript/build, provider and Superadmin acceptance remain owner-deferred. No GAP status promotion.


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


## Section F — P743 implementation update — 2026-12-05
- Tenant enumeration failures now use the shared stable failure classifier and appear as structured heartbeat diagnostics. Action-required enumeration failures elevate severity to critical; existing tenant warning thresholds are preserved.
- Added P743 source-contract coverage and package command. Contract authored, not executed. Runtime and production acceptance remain owner-deferred.


## Section F — P744 implementation update — 2026-12-05
- Aligned the recovery heartbeat alert boolean with critical action-required tenant-enumeration failures, preventing a critical severity record from carrying a false alert flag.
- Added P744 source-contract coverage and package command. Contract authored, not executed; runtime and alert routing remain owner-deferred.


## Section F — P745 implementation update — 2026-12-05
- Persisted poll-correlated recovery failure events for tenant-level and tenant-enumeration failures, including stable codes, severity, action-required status and occurrence counts. Added unique poll/scope/code protection and append-only mutation privileges.
- Source contract authored but not executed. Migration, runtime, PostgreSQL privileges, retention and Superadmin UI acceptance remain deferred.


## Section F — P746 implementation update — 2026-12-05
- Added worker failure incident upsert keyed by worker/scope/code, with last-seen and occurrence tracking. Recurrence reopens resolved incidents and clears stale acknowledgement metadata; active acknowledged incidents remain acknowledged.
- Added constrained open/acknowledged/resolved lifecycle schema and focused source contracts. Tests and migration remain unexecuted; API/UI acceptance remains deferred.


## Section F — P747 implementation update — 2026-12-05
- Added permission-protected Superadmin recovery incident listing with bounded filters and lifecycle/acknowledgement metadata, plus active severity/action-required summary counts.
- Source contract authored but not executed. Permission catalog/role grants, build, database runtime and browser/UI acceptance remain deferred.


## Section F — P748 implementation update — 2026-12-05
- Added dedicated platform recovery-incident read permission and idempotent grants to Platform Operations and Platform Security roles, with scoped rollback.
- Migration contract authored but not executed. Database and role assignment acceptance remain deferred.


## Section F — P749 implementation update — 2026-12-05
- Added MFA-protected acknowledge/resolve actions with dedicated platform permission, reason validation, guarded lifecycle transitions and audit events. Provisioned role grants and rollback.
- Route contract authored but not executed. Runtime, migration, audit and browser acceptance remain deferred.


## Section F — P750 implementation update — 2026-12-05
- Added Superadmin Recovery Incidents workspace with filters, aggregate counters, incident diagnostics and lifecycle actions connected to the P747/P749 APIs.
- UI contract authored but not executed. Browser, responsive, role/MFA and production build acceptance remain deferred.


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
- End-to-end source changes span Store Admin package capture, strict API validation, tenant/store-scoped carrier shipment persistence, order-line snapshot mapping, database constraints and rollback, and registered source-contract coverage.
- Shiprocket authentication, shipment creation, AWB, pickup, labels, tracking, cancellation and provider certification are explicitly not delivered in P768; proceed with the dedicated P769 connector phase. Test not executed; runtime and provider acceptance remain owner-deferred.


## Section F — P769 in progress: native Shiprocket connector foundation
- Added a dedicated server-side Shiprocket client foundation with tenant-scoped credential lookup, single-flight authentication, in-memory token caching with early refresh, bounded JSON responses and request timeouts.
- Added validated Shiprocket request mapping for adhoc order creation, courier serviceability, AWB assignment, pickup request, AWB tracking and order cancellation. This module is not yet wired into the carrier shipment workflow or Store Admin; P769 remains IN PROGRESS and is not counted as completed.
- Added a source-contract suite and package command. The test command is registered but has not been executed. Credentials, API build, PostgreSQL integration, provider sandbox and operational acceptance remain owner-deferred. GAP-196 and GAP-198 remain PARTIAL.


## P769 — Shiprocket booking lifecycle integration (in progress)
- Integrated native Shiprocket order creation, AWB assignment, pickup request and label generation into the existing delivery carrier booking service. The mapping uses the immutable commerce order/customer/address/line snapshots and existing package details.
- Persist provider order ID and shipment ID immediately after order creation, then AWB/courier and pickup milestone. A failure after external booking is retained as outcome_unknown to prevent duplicate provider orders.
- Added migration/rollback and source-contract coverage. Store Admin serviceability/courier selection, customer tracking, webhook normalization and retry-safe provider reconciliation remain open. P769 is not complete.


## P769 — Shiprocket tracking and webhook integration increment
- Native Shiprocket tracking refresh now retrieves AWB tracking activities, generates stable event identities and feeds normalized provider updates into the existing append-only, idempotent carrier webhook application service.
- Native webhook normalization accepts common nested Shiprocket event shapes, derives stable fallback event IDs and maps pickup, transit, delivery, RTO, cancellation and undelivered statuses. Unknown provider statuses are safely ignored rather than coerced.
- Shiprocket label download enforces HTTPS, a provider-domain allowlist, allowed media types and a 5 MB response cap. Provider sandbox payload compatibility and full event delivery certification remain deferred. P769 remains open for Store Admin serviceability/rates and Superadmin operational monitoring.


## P769 — Store Admin courier serviceability and selection increment
- Added a tenant/store-authorized Shiprocket courier serviceability API using pickup/delivery postcodes, package weight and COD mode.
- Store Admin now presents available courier names, rates and estimated delivery windows and allows the operator to select the provider courier ID for booking. Shipment rows expose Shiprocket provider order/shipment IDs, courier and provider status.
- UI and route postcode validation were corrected to enforce six numeric digits. Actual provider rates and ETA remain dependent on tenant Shiprocket account eligibility and sandbox/live credentials. P769 remains open for Superadmin monitoring and end-to-end runtime/provider verification.


## P769 — Superadmin carrier operations visibility increment
- Added a platform-permission-protected cross-tenant carrier operations endpoint. It enumerates tenants from the platform registry and sets tenant RLS context separately for each tenant before aggregating shipment states, provider statuses, unknown outcomes and action-required counts.
- Added a Superadmin Carrier Provider Operations tab with tenant/carrier filtering and operational metrics. The view excludes recipient PII and addresses. P769 remains open for provider certification and end-to-end verification.


## P769 — Recover known Shiprocket shipment IDs after partial booking failures
- Provider reconciliation now looks up the persisted Shiprocket shipment ID and verifies both provider shipment and order IDs before changing local state.
- When the provider confirms the shipment exists, reconciliation repairs missing AWB assignment, pickup scheduling and label generation in sequence, persisting each resulting identifier/milestone without recreating the provider order.
- If the initial create-order call failed before any provider shipment ID was persisted, automatic rebooking remains blocked; that case requires manual provider-account investigation.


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


## Section F — P771 implementation update — 2026-12-06
- Working branch adds native Delhivery B2C integration across tenant-encrypted credentials, serviceability, manifestation, waybill/tracking, PDF labels, pickup, cancellation, NDR reattempt, deferred delivery, detail edits and asynchronous UPL status polling, scan-push webhook authentication, Store Admin, customer-mobile and storefront web carrier tracking and Superadmin operations.
- Shipment manifestation fails closed for missing HSN/GSTIN and missing e-waybill on orders above ₹50,000. Multiple HSN values are serialized per order unit and require staging acceptance. Ambiguous creates are not automatically replayed.
- Added migration/rollback and registered Delhivery client/vault contract tests. Tests/build/migration/RLS/browser/provider sandbox acceptance have not been executed.
- P771 remains IN PROGRESS on a working branch; GAP-196 remains PARTIAL. Do not mark carrier integration resolved or production-certified.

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
