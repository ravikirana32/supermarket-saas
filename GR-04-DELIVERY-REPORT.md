# GR-04 Delivery Report — GR4-01

**Status:** Increment delivered — source implementation only  
**Date:** 2026-11-25  
**Baseline:** P30 + RH-01/RH-02/RH-03 + GR-01/GR-02/GR-03 cumulative source.

## Delivered
- Migration `202611250042-gr04-stocktake-cycle-count.sql`.
- Stocktake and line tables with tenant composite foreign keys, forced RLS and indexes.
- Stocktake create, read, count and finalize APIs.
- Transactional variance reconciliation with append-only stock movements.
- Stale snapshot and protected-stock conflict checks.
- `inventory.stocktake.manage` permission.
- Contract tests and phase documentation.

## Gap register impact
- GAP-049: OPEN → RESOLVED (source implementation).
- GR-04 remains IN PROGRESS.

## Verification
- ZIP archive integrity and SHA-256 will be checked for the cumulative package.
- TypeScript check attempted but blocked: missing `@types/node` / dependencies.
- PostgreSQL migration, RLS, concurrency and API integration tests not run. No runtime pass is claimed.

## Remaining
See `GR-04-IMPLEMENTATION-CHECKLIST.md` and `docs/phase-details/GR-04-INVENTORY-WAREHOUSE.md`.

## GR4-02 additions
- Added reservation fulfillment API with atomic on-hand/reserved decrement and immutable issue movement.
- Added bounded tenant-aware expiry service using `FOR UPDATE SKIP LOCKED`, immutable release movement and status transition.
- Added recurring worker script and package command `pnpm inventory:reservation-expiry-worker`.
- GAP-043 and GAP-052 remain PARTIAL pending commerce order-cancellation integration and runtime verification.

## GR4-03 additions
- Added tenant adjustment policy, mandatory reason codes, approval threshold and optional all-decrease approval.
- Added approve/reject API with requester/approver separation and append-only decision history.
- Added SHA-256 request fingerprints for movement, transfer, reservation, release and fulfilment idempotency.
- Added migration 043 and permissions for adjustment policy administration and approval.
- GAP-044 and GAP-047 resolved at source level.

- Extended movement fingerprint persistence to POS bill stock holds/issues/cancellation releases, e-commerce order reservation/fulfilment/cancellation releases and POS return-to-stock movements.

## GR4-04 additions
- Added migration 044 to extend transfer state and create a tenant-isolated transfer event ledger.
- Added partial receipt reconciliation with independent good, damaged and lost quantities; only good quantities post to destination saleable stock.
- Added idempotency fingerprint checks, outstanding quantity validation and append-only event records.
- Added transfer list/detail audit APIs and receive/audit permissions.
- GAP-055 resolved at source level. GAP-043/GAP-052 resolved at source level after source review of commerce/POS cancellation release integration.
- Remaining GR-04 work includes batch-level propagation, receipt inspection, durable recovery/outbox, operational UI and runtime verification.

## GR4-05 additions
- Added migration 045 for batch balance damaged/quarantined components, transfer batch references, quality-required receipt lines and append-only receipt inspection records.
- Batch IDs now propagate through put-away, inter-warehouse transfer, partial transfer receiving and stock movement ledger entries.
- FEFO availability and batch trace reports now include damaged/quarantined quantities.
- Quality-required receipt lines defer stock posting until inspection; accepted quantities post to saleable inventory, rejected quantities are recorded with a reason, and receipt completion is blocked until inspection is complete.
- Added `POST /api/warehouse/receipts/:receiptId/lines/:lineId/inspect` and `warehouse.receipt.inspect`.
- GAP-053 and GAP-060 resolved at source level.

## GR4-06 additions
- Added migration `202611250046-gr04-warehouse-outbox-recovery.sql`.
- Added durable tenant-scoped outbox, fingerprint-bound idempotency, append-only attempt audit, bounded exponential retry, stale lease recovery, dead-letter handling and manual requeue.
- Stock-posting workflows routed through outbox: GRN receive, quality inspection accepted stock, put-away, pick confirmation, transfer dispatch, transfer receipt and partial transfer reconciliation.
- Stock-ledger functions remain idempotent. After ledger posting, domain state finalization and outbox completion commit in one transaction; failures retry safely.
- Added worker `pnpm --filter @supermarket/api warehouse:outbox-worker`.
- Added dashboard/outbox APIs and tenant-admin warehouse control-tower UI.
- GAP-048 and GAP-069 resolved at source level; GAP-046 and GAP-057 partial pending live database tests.

### GR4-06 concurrency reservations
- Transfer receipt and partial discrepancy quantities are reserved under the transfer row lock before the outbox event is committed; pending quantities are converted into received/damaged/lost totals in the outbox finalization transaction.
- Put-away task creation reserves eligible received/accepted quantity; completion transitions tasks through `processing` and atomically converts pending put-away quantity to completed quantity.
- Pick confirmation transitions tasks through `processing` and commits the pick result with outbox completion. Duplicate requests must match the original aggregate and idempotency key.
- Outbox payload identity is immutable at the database layer; attempt history remains append-only.

## GR4-07 additions — lease fencing and acceptance coverage
- Hardened outbox worker lease ownership using `locked_by` plus monotonic `attempts` as a fencing token.
- Successful finalization now verifies and locks the current lease before changing warehouse state; completion uses a conditional update.
- Failure handling only releases/retries/dead-letters an item when the failing worker still owns the current lease. Stale workers return `lease_lost` and do not write retry history or mutate the reclaimed row.
- Expanded optional PostgreSQL integration suite to inspect forced RLS and tenant policies for every inventory table, verify cross-tenant invisibility, inspect tenant-composite foreign keys, and assert stale-owner completion is rejected.
- GAP-046 and GAP-057 remain PARTIAL; live PostgreSQL execution and task-level concurrency/failure-injection validation are still required.


## GR4-08 additions
- Hardened the opt-in PostgreSQL harness fixture validation: when DATABASE_URL is supplied, both tenant fixtures must be valid, distinct UUIDs; missing/invalid fixtures fail setup rather than silently skipping the suite.
- Added concurrent same-item worker-claim coverage (one claim, one persisted attempt, one completion).
- Added exhausted stale-lease sweep coverage for dead-letter transition and append-only attempt audit.
- Added static contract assertions to prevent regressions in lease fencing and the PostgreSQL acceptance suite.
- GAP-046 and GAP-057 remain PARTIAL until these tests and the broader workflow suite run against migrated PostgreSQL.


## GR4-09 additions
- Added an opt-in PostgreSQL failure-injection case for a deliberately invalid purchase-order line during receipt outbox finalization.
- Verifies failed domain finalization does not mark the outbox event completed, releases only the current worker lease, returns the item to pending, and appends a retry outcome without a success outcome.
- Added a static contract assertion for the failure/retry scenario.
- GAP-046 and GAP-057 remain PARTIAL pending execution against a migrated PostgreSQL database and broader task-level acceptance.

### GR4-10 — Tenant isolation and immutable outbox test precision
- Strengthened inventory RLS table discovery to include partitioned tables with tenant ownership.
- Replaced weak FK substring checks with catalog-derived column-pair assertions requiring `tenant_id` on both sides of a true composite FK.
- Added PostgreSQL tests for immutable outbox payloads and append-only attempt history.
- Updated contract tests, implementation checklist, verification report and remediation history.
- GAP-046 and GAP-057 remain PARTIAL; live PostgreSQL acceptance has not been executed.


### GR4-11 — Concurrent idempotency conflict and tenant-key isolation
- Added a PostgreSQL race test where two concurrent requests reuse one tenant-scoped idempotency key with different payloads; exactly one insert may win and the other must receive `WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT`.
- Added a cross-tenant test proving the same idempotency key is independently usable by two tenants and creates one outbox row per tenant.
- These cases validate advisory-lock serialization and tenant-scoped uniqueness under concurrent requests.
- GAP-046 and GAP-057 remain PARTIAL until the integration suite is executed against a dedicated migrated PostgreSQL database.


### GR4-12 — Receipt and put-away replay fingerprint race correction
- Corrected the post-advisory-lock receipt replay branch to recheck receipt-line identity and request fingerprint, preventing a concurrent different payload from being accepted as a replay.
- Corrected completed put-away replay to compare the persisted outbox fingerprint against the expected operation and finalization payload before returning success.
- Pick confirmation remains protected by the shared `insertWarehouseOutboxInTransaction` fingerprint comparison.
- Added contract regression assertions and updated delivery/remediation history.
- No runtime claim: PostgreSQL integration tests have not been executed; GAP-046 and GAP-057 remain PARTIAL.


### GR4-13 — Workflow quantity reservation and transition guards
- Added static regression assertions for the concurrency controls protecting receipt quantities, put-away reservations, pick task transitions and transfer receipt reservations.
- No production workflow behavior was changed in this increment; it protects existing row-lock and atomic SQL guard behavior from accidental regression.
- Runtime acceptance is still required. No gap status was promoted.


## GR4-14 — Transfer state-transition fencing
- Dispatch transition now uses `UPDATE ... WHERE status='approved' RETURNING id` under the transfer row lock and rejects a no-row result before outbox enqueue. This is a defensive write-time guard in addition to the locked state read.
- Added contract assertions for dispatch-versus-cancel state guards and transfer reconciliation quantity/fingerprint flow.
- GAP-046 and GAP-057 remain PARTIAL pending live PostgreSQL RLS/concurrency acceptance.
