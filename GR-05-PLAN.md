# GR-05 — Batch, expiry, traceability and valuation

**Execution result:** complete functional GR-05 scope delivered in one cumulative increment, `GR5-01` (source implementation complete). The work must extend the existing P10 batch/expiry foundation and GR-04 batch propagation, not recreate them.

## Included gap IDs

| Gap | Workstream | Completion outcome |
|---|---|---|
| GAP-050 | Batch/lot, expiry and serial traceability | Batch/serial registry, lifecycle, policy, sale/return/recall trace |
| GAP-051 | Cost-layer valuation | FIFO cost layers, consumption, transfer/return cost propagation, finance valuation posting |
| GAP-054 | Durable receipt/put-away/pick posting | Uses the GR-04 warehouse outbox and fenced retry recovery |
| GAP-056 | FEFO picking | Expiry-aware batch allocation and batch-specific split pick tasks |
| GAP-061 | FEFO reservation/picking | Atomic reserve/release/fulfil APIs and task allocation |
| GAP-062 | Batch-aware stock controls | Damage, quarantine, write-off, adjustment and return movements retain batch identity |
| GAP-063 | Batch recall | Affected sale/order/customer impact, reservation release and customer notification outbox |
| GAP-064 | Expiry alerting | Bounded worker, per-warehouse policy, repeat interval and notification outbox |
| GAP-065 | End-to-end batch traceability | POS/ecommerce batch reservation and issue, POS return, supplier/warehouse movements and trace API |

GAP-066 remains an independent runtime verification gate; it is not closed by source-only tests. GAP-046 and GAP-057 remain DEFERRED by user decision for a later PostgreSQL validation window.

## GR5-01 implementation scope

1. Add tenant-isolated batch reservation request idempotency, FIFO cost layers and immutable consumption ledger, recall case/impact/action records, expiry alert policy/events and serial unit/event history.
2. Add FEFO batch reservation, release and fulfilment APIs; keep aggregate and batch stock balances synchronized.
3. Integrate batch reservations and batch-specific stock issues into POS and ecommerce checkout/fulfilment; preserve batch identity on POS returns and serial lifecycle transitions.
4. Allocate warehouse pick tasks by FEFO batch; post pick issues using the assigned batch.
5. Propagate cost through issue/write-off, transfer-out/transfer-in and customer return receipts. Provide cost coverage reporting and finance valuation journal posting from complete cost layers.
6. Initiate recalls against recorded batch issues, release outstanding batch reservations, mark serials recalled and queue customer notifications.
7. Add a scheduled expiry-alert worker using warehouse thresholds, variant defaults and repeat intervals.
8. Add tenant-admin batch operations UI and contract tests.

## Runtime acceptance boundary

Source contracts, syntax transpilation, documentation checks and migration preflight can run in this environment. Actual PostgreSQL migration execution, RLS, row-lock/concurrency behavior, notification delivery, full semantic typecheck and API/E2E execution require the configured project runtime. Those checks remain explicit in `GR-05-VERIFICATION-REPORT.md` and GAP-066.
