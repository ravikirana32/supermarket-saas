# GR-04 Delivery History

## GR4-01 — Stocktake and cycle-count foundation
- Status: INCREMENT DELIVERED (source).
- Added tenant-isolated stocktake snapshots, count entry, variance review and transactional finalization.
- Variances post immutable inventory adjustments; stale stock snapshots and protected-stock underflow are rejected.
- GAP-049 is resolved at source level for warehouse stocktake/cycle-count/reconciliation workflow.
- Runtime and database verification remain pending.


## GR4-02 — Reservation fulfillment and expiry
- Status: INCREMENT DELIVERED (source).
- Added atomic reservation fulfillment and a bounded tenant-aware expiry worker using row locks with `SKIP LOCKED`.
- GAP-043 and GAP-052 remain PARTIAL because commerce order cancellation/release integration and runtime verification are still open.


## GR4-03 — Adjustment governance and idempotency
- Status: INCREMENT DELIVERED (source).
- Added tenant-configurable approval threshold and decrease approval policy, mandatory reason codes, requester/approver separation, approve/reject lifecycle and append-only decision history.
- Stock movement and reservation idempotency now compares SHA-256 request fingerprints; different payload reuse is rejected.
- GAP-044 and GAP-047 moved to RESOLVED at source level.

## GR4-04 — Warehouse transfer and receiving reliability
- Status: INCREMENT DELIVERED (source).
- Extended transfer lifecycle with partial receipt and explicit damaged/lost quantities while goods are in transit.
- Added tenant-isolated append-only transfer event ledger, request fingerprint binding, outstanding-quantity guards and transfer list/detail audit APIs.
- Added dedicated transfer receive/audit permissions and migration 044.
- GAP-055 moved OPEN → RESOLVED at source level.
- Source review confirms commerce/POS reservation release hooks are present; GAP-043 and GAP-052 moved PARTIAL → RESOLVED at source level.
- PostgreSQL execution, concurrency/RLS tests and full E2E remain release gates.

## GR4-05 — Batch traceability and receiving quality controls
- Status: INCREMENT DELIVERED (source).
- Added batch-aware stock transfer accounting: batch balances move with put-away and inter-warehouse transfer movements, and batch IDs are retained on transfer ledger rows.
- Added batch damaged/quarantined balance components and excluded those quantities from FEFO available stock.
- Added quality-required receipt lines; receipt stock posting is deferred until inspection, accepted units post to inventory, rejected units are recorded in an append-only inspection ledger, and receipt completion is blocked while received units remain uninspected.
- Added inspection API, reason codes, idempotency fingerprinting and permission.
- GAP-053 and GAP-060 moved to RESOLVED at source level.
- Runtime, migration, RLS, concurrency and E2E validation remain separate release gates.

## GR4-06 — Durable warehouse operation recovery and control tower
- Status: INCREMENT DELIVERED (source).
- Added a tenant-scoped operation outbox with request fingerprints, durable payloads, bounded retries, lease recovery, dead-letter handling and append-only attempt history.
- Routed pick confirmation, GRN stock posting, put-away, transfer dispatch/receipt, partial transfer reconciliation and quality-inspection accepted-stock posting through the outbox. Each stock movement remains idempotent; warehouse state finalization and outbox completion commit together.
- Added worker command `pnpm --filter @supermarket/api warehouse:outbox-worker`.
- Added tenant-scoped dashboard, outbox summary and dead-letter retry APIs; added warehouse control-tower tab to the tenant administration workspace.
- GAP-048 and GAP-069 moved to RESOLVED at source level. GAP-046 and GAP-057 moved to PARTIAL because RLS/concurrency foundations exist but live PostgreSQL integration tests are not executed.
- PostgreSQL migration execution, RLS, failure-injection, concurrency and E2E tests remain release gates.

## GR4-07 — Outbox lease fencing and expanded PostgreSQL acceptance suite
- Status: INCREMENT DELIVERED (source hardening).
- Added worker lease fencing: finalization now locks and verifies the current `locked_by` owner and attempt number; completion and retry updates are conditional on the same lease token.
- A stale worker that has lost its lease can no longer overwrite a newer worker's status or finalize warehouse domain state. Stock posting remains protected by its existing idempotency key.
- Expanded the opt-in PostgreSQL integration suite to inspect forced RLS and tenant policies across all inventory tables, verify cross-tenant visibility isolation, inspect tenant-composite foreign keys, and exercise stale-owner completion rejection.
- GAP-046 and GAP-057 remain PARTIAL until the expanded suite and live workflow/concurrency tests are executed against a dedicated migrated PostgreSQL database.


## GR4-08 — Concurrent claim and dead-letter acceptance coverage
- Status: INCREMENT DELIVERED (test hardening).
- PostgreSQL integration harness now validates both tenant UUIDs and rejects identical tenant fixtures when DATABASE_URL is configured.
- Added a concurrent same-outbox claim test proving only one worker claims the item and the persisted attempt count remains one.
- Added exhausted stale-lease sweep coverage asserting dead-letter status and append-only dead-letter attempt history.
- Added source contract assertions for lease fencing and the new PostgreSQL integration cases.
- No gap status promoted: GAP-046 and GAP-057 still require live PostgreSQL execution; test code authored is not runtime evidence.


## GR4-09 — Outbox finalization failure and retry acceptance
- Status: INCREMENT DELIVERED (test hardening).
- Added PostgreSQL failure-injection coverage that deliberately makes receipt-domain finalization fail after the outbox item is claimed.
- The test asserts the transaction does not mark the event completed, the current lease is released, the event returns to pending with an error, and an append-only retry attempt is recorded without a succeeded attempt.
- Added a static contract assertion to keep this failure/retry acceptance case present.
- No gap status promoted: GAP-046 and GAP-057 still require live PostgreSQL execution and full workflow concurrency evidence.

## GR4-10 — Tenant-composite FK precision and immutable outbox regression coverage
- Status: INCREMENT DELIVERED (test hardening).
- Strengthened inventory schema acceptance to include ordinary and partitioned tenant-owned tables when inspecting forced RLS.
- Replaced the broad `tenant_id` substring FK check with catalog-derived local and referenced column arrays; each selected inventory table must have an actual multi-column foreign key containing `tenant_id` on both sides.
- Added PostgreSQL regression coverage proving outbox payload identity cannot be updated and attempt history cannot be mutated.
- No gap status promoted: GAP-046 and GAP-057 still require successful execution against a dedicated migrated PostgreSQL database and live workflow concurrency evidence.


## GR4-11 — Concurrent idempotency conflict and tenant-key isolation
- Added race coverage for two concurrent payloads reusing one tenant-scoped idempotency key; one request must succeed and the other must fail with an idempotency conflict.
- Added cross-tenant namespace coverage proving identical keys remain independent across tenants.
- No gap status promoted: GAP-046 and GAP-057 still require live PostgreSQL execution.


## GR4-12 — Receipt and put-away replay fingerprint race correction
- Status: INCREMENT DELIVERED (source hardening).
- Fixed a race in `receiveReceiptLine`: after waiting for the tenant/key advisory lock, a concurrent prior receipt posting is now revalidated against both receipt-line identity and the original request fingerprint before replay is returned. A different payload reusing the key is rejected with `RECEIPT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST`.
- Fixed completed put-away replay so the persisted outbox fingerprint is compared with the expected operation/finalization payload before returning a replay. Reusing the key with a different actor or operation payload now fails with `WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT`.
- Added source-contract assertions for both locked replay checks. Pick confirmation already passes through the shared outbox fingerprint check and remains protected.
- No gap status promoted: GAP-046 and GAP-057 still require live PostgreSQL RLS, concurrency and workflow execution.


### GR4-13 — Workflow quantity reservation and transition guards
- Added contract-level regression coverage for concurrency invariants across receipt, put-away, pick confirmation and transfer receipt.
- Receipt coverage asserts row locking, tenant/idempotency advisory locking and the atomic expected-quantity ceiling.
- Put-away coverage asserts receipt-line locking and inclusion of completed and pending quantities in eligibility.
- Pick and put-away completion coverage asserts task row locks and explicit processing-state transitions.
- Transfer receipt coverage asserts row locking, pending quantity reservation and an atomic upper bound including received, damaged, lost and pending quantities.
- This is source-contract evidence only. PostgreSQL execution remains outstanding; GAP-046 and GAP-057 remain PARTIAL.


### GR4-14 — Transfer dispatch/cancellation transition fencing
- Strengthened transfer dispatch transition with a conditional `status='approved'` update and `RETURNING` check while holding the transfer row lock. Dispatch now fails closed if the state transition did not occur, rather than relying only on the earlier locked read.
- Added contract coverage for dispatch row locking, conditional approved-state transition, cancellation's draft/approved guard, and transfer reconciliation quantity/fingerprint flow.
- No gap status promoted: GAP-046 and GAP-057 still require live PostgreSQL RLS, cross-tenant and workflow concurrency execution.


## GR-04 closeout decision — 2026-11-25
- GR-04 source implementation increments GR4-01 through GR4-14 are delivered.
- GAP-046 and GAP-057 are moved from PARTIAL to DEFERRED by explicit project decision so feature remediation can continue in GR-05.
- This is a scheduling deferral only; neither gap is resolved. Inventory RLS/cross-tenant verification and warehouse PostgreSQL concurrency/failure-recovery acceptance remain mandatory before production release.
- GR-05 may proceed while these two runtime gates remain in the deferred register. Reopen both when a migrated PostgreSQL test environment and required tenant fixtures are available.

## GR-04 closeout — source implementation (2026-11-25)
- GR4-01 through GR4-14 source increments carried forward in P30 + GR5-01 cumulative archive.
- GAP-046 and GAP-057 are DEFERRED by user decision for later live PostgreSQL validation; do not treat as resolved.
- GAP-054 durable receipt/put-away/pick recovery is closed at source level by GR4-06 outbox and GR4-07 onward fencing/recovery hardening; runtime proof is retained under GAP-066.
