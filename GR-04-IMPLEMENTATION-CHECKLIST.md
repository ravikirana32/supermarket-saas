# GR-04 Implementation Checklist

## GR4-01 — Stocktake / cycle count
- [x] Tenant-scoped stocktake schema and forced RLS
- [x] Warehouse stock snapshot
- [x] Count entry with actor/time
- [x] Stocktake read API
- [x] All-counted gate before finalization
- [x] Transactional variance posting to append-only stock ledger
- [x] Reject stale stock snapshots
- [x] Protect reserved, damaged and quarantined quantities
- [x] Permission and authenticated API routes
- [x] Contract tests added
- [ ] PostgreSQL migration execution
- [ ] RLS and cross-tenant integration tests
- [ ] Concurrent stock mutation tests
- [ ] TypeScript build and API integration tests

## Remaining GR-04
- [x] Mandatory adjustment reason codes and tenant approval thresholds\n- [x] Distinct approver approve/reject workflow\n- [x] Append-only adjustment decision audit
- [x] Reservation fulfillment and order cancellation integration
- [x] Reservation expiry worker and idempotent expiry handling
- [x] SHA-256 request fingerprint mismatch detection for core stock mutations, transfers and reservations
- [x] Partial transfer receipt and in-transit loss/damage
- [x] Durable workflow recovery/outbox for multi-step warehouse posting
- [x] Admin UI and operational reconciliation views

## GR4-04 — Transfer reliability
- [x] Partial transfer receipt
- [x] Explicit in-transit damage and loss quantities
- [x] Tenant-isolated append-only transfer event history
- [x] Fingerprint-bound reconciliation idempotency
- [x] Reject reconciliation quantities exceeding outstanding transfer quantity
- [x] Transfer list/detail audit APIs and permissions
- [x] Durable outbox recovery across stock posting and transfer-state finalization (retry-safe eventual consistency; not a false single-transaction claim)
- [x] Batch-level balance propagation through transfer/put-away
- [x] Receipt quality inspection workflow
- [x] Durable outbox/recovery for multi-step posting
- [ ] PostgreSQL, RLS, concurrency and E2E execution

## GR4-05 — Batch and quality controls
- [x] Batch-aware inter-warehouse transfer and put-away ledger movements
- [x] Batch damaged and quarantined quantity balances
- [x] FEFO available quantity excludes reserved/damaged/quarantined stock
- [x] Quality-required receipt line configuration
- [x] Defer inventory posting until quality inspection for configured receipt lines
- [x] Record accepted/rejected inspection quantities in append-only tenant ledger
- [x] Block receipt completion until required quantities are inspected
- [x] Idempotent inspection API and rejection reason validation
- [x] Durable recovery/outbox across warehouse state and stock posting
- [x] Warehouse admin operational reconciliation UI
- [ ] PostgreSQL, RLS, concurrency and E2E execution

## GR4-06 — Durable recovery and control tower
- [x] Tenant-scoped durable operation outbox with request fingerprint mismatch rejection
- [x] Append-only outbox attempt history
- [x] Bounded exponential retry and stale worker lease recovery
- [x] Dead-letter state and manual retry API
- [x] GRN receipt stock posting enqueued atomically with receipt posting metadata
- [x] Quality inspection accepted stock posting enqueued atomically with inspection history
- [x] Put-away stock transfer and task finalization recovery
- [x] Pick stock issue and task finalization recovery
- [x] Transfer dispatch/receipt and partial reconciliation recovery
- [x] Tenant-scoped warehouse operations dashboard and outbox APIs
- [x] Tenant-admin warehouse control-tower UI
- [ ] Execute migration 046 on PostgreSQL
- [ ] Run cross-tenant RLS/composite-FK tests
- [ ] Run failure-injection and concurrent duplicate-transition tests
- [ ] Run API/mobile/web end-to-end tests against a live environment

## GR-04 source-level gap disposition
- [x] GAP-043 reservation fulfillment/expiry/order cancellation integration
- [x] GAP-044 request fingerprint idempotency
- [x] GAP-047 adjustment governance
- [x] GAP-048 warehouse receiving/put-away/picking/dispatch/transfer workflows
- [x] GAP-049 stocktake/cycle count
- [x] GAP-052 reservation expiry/cancellation release integration
- [x] GAP-053 supplier PO/GRN quality inspection
- [x] GAP-055 partial transfer receipt and in-transit discrepancy handling
- [x] GAP-060 batch-level transfer/put-away propagation
- [x] GAP-069 PO/GRN durable stock-posting recovery
- [ ] GAP-046 live inventory RLS integration validation
- [ ] GAP-057 live warehouse concurrency/duplicate transition validation

- [x] Add opt-in PostgreSQL integration harness for outbox concurrency, fingerprint mismatch, stale lease recovery and tenant RLS
- [ ] Execute the opt-in PostgreSQL integration harness against a dedicated migrated database

## GR4-07 — Lease fencing and verification expansion
- [x] Fence outbox finalization using current worker owner and attempt number.
- [x] Fence retry/dead-letter updates so stale workers cannot overwrite a reclaimed lease.
- [x] Expand opt-in PostgreSQL suite to inventory table forced-RLS policy inspection.
- [x] Expand suite with cross-tenant inventory visibility and tenant-composite FK assertions.
- [x] Add stale-owner completion rejection coverage.
- [ ] Execute expanded PostgreSQL suite with normal non-superuser application role.
- [ ] Execute live duplicate receipt, put-away and pick transition concurrency tests.
- [ ] Execute failure-injection and outbox worker crash/reclaim tests.


## GR4-08 — Concurrent claim and dead-letter acceptance coverage
- [x] Validate configured integration tenant IDs as distinct UUIDs
- [x] Add concurrent same-outbox claim test and assert a single attempt/completion
- [x] Add exhausted stale-lease dead-letter transition and append-only history test
- [ ] Execute PostgreSQL integration suite on migrated database
- [ ] Complete live warehouse workflow concurrency/failure-injection validation


## GR4-09 — Failure injection and retry acceptance
- [x] Add PostgreSQL integration failure injection for receipt-domain finalization failure after outbox claim
- [x] Assert no false completion/success record is written when finalization fails
- [x] Assert only the current lease is released and a retry attempt is appended
- [x] Add static contract assertion for failure/retry coverage
- [ ] Execute the failure-injection case against migrated PostgreSQL
- [ ] Execute live duplicate receipt, put-away and pick API transition tests
- [ ] Complete GAP-046 and GAP-057 runtime acceptance gates

## GR4-10 — Tenant isolation and immutable outbox test precision
- [x] Include partitioned tenant-owned inventory tables in forced-RLS catalog checks.
- [x] Assert real composite FK column pairs rather than a tenant_id text substring.
- [x] Add outbox payload immutability trigger integration coverage.
- [x] Add append-only attempt-history mutation rejection coverage.
- [ ] Execute GR-04 PostgreSQL acceptance suite against a dedicated migrated database.
- [ ] Complete live duplicate receipt, put-away, pick and cross-tenant workflow tests.


## GR4-11 — Concurrent idempotency and tenant isolation
- [x] Add concurrent same-tenant key reuse with differing payloads; assert exactly one winner and one conflict.
- [x] Add same idempotency key across two tenants; assert independent outbox records.
- [x] Preserve explicit runtime gate; authored tests do not count as passed runtime evidence.
- [ ] Execute the new PostgreSQL cases against the migrated integration database.


## GR4-12 — Receipt and put-away replay race correction
- [x] Revalidate receipt-line identity and request fingerprint after acquiring the idempotency advisory lock.
- [x] Reject concurrent receipt key reuse with a different line or quantity.
- [x] Verify completed put-away replay against the persisted outbox request fingerprint.
- [x] Add source-contract regression assertions.
- [ ] Execute receipt/put-away concurrency tests against migrated PostgreSQL.
- [ ] Close GAP-046 and GAP-057 only after live RLS and concurrency evidence.


## GR4-13 — Workflow quantity reservation and transition guards
- [x] Add contract assertions for receipt row locking, idempotency advisory locking and expected-quantity bounds.
- [x] Assert put-away availability includes completed and pending quantities under a receipt-line row lock.
- [x] Assert put-away and pick completion lock tasks and use explicit processing transitions.
- [x] Assert transfer receipt reserves pending quantity under a transfer row lock with a total-quantity SQL bound.
- [ ] Execute service-level concurrency scenarios against migrated PostgreSQL.
- [ ] Complete live RLS and cross-tenant acceptance for GAP-046.
- [ ] Complete live warehouse concurrency and failure-recovery acceptance for GAP-057.


## GR4-13 — Workflow quantity reservation and transition guards
- [x] Add contract assertions for receipt row locking, idempotency advisory locking and expected-quantity bounds.
- [x] Assert put-away availability includes completed and pending quantities under a receipt-line row lock.
- [x] Assert put-away and pick completion lock tasks and use explicit processing-state transitions.
- [x] Assert transfer receipt reserves pending quantity under a transfer row lock with a total-quantity SQL bound.
- [ ] Execute service-level concurrency scenarios against migrated PostgreSQL.
- [ ] Complete live RLS and cross-tenant acceptance for GAP-046.
- [ ] Complete live warehouse concurrency and failure-recovery acceptance for GAP-057.


## GR4-14 — Transfer dispatch/cancellation transition fencing
- [x] Add conditional approved-state predicate to transfer dispatch update and verify `RETURNING` row before stock outbox enqueue.
- [x] Preserve cancellation guard to draft/approved states only.
- [x] Add source-contract assertions for competing transfer state transitions.
- [x] Add contract assertions for bounded transfer reconciliation and idempotency fingerprint wiring.
- [ ] Execute transfer dispatch-versus-cancel race against migrated PostgreSQL.
- [ ] Complete GAP-046 and GAP-057 live RLS/concurrency acceptance.
