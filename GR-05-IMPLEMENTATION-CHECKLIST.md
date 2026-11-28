# GR-05 implementation checklist — GR5-01

## Batch/serial traceability
- [x] Preserve P10 batch/expiry master and GR-04 balance propagation.
- [x] Tenant-scoped serial unit registry and append-only lifecycle events.
- [x] Batch trace response includes balances, movements, serials/events and cost layers.
- [x] POS/ecommerce sale reserves and consumes serial units when serial tracking is enabled.
- [x] POS returns update serial state and restore the originating batch allocation.

## FEFO and warehouse
- [x] Atomic FEFO batch reservation with idempotent response replay.
- [x] Batch-aware release, fulfilment and expiry release.
- [x] POS and ecommerce checkout allocate batch reservations in FEFO order.
- [x] Warehouse pick tasks split across eligible batches in FEFO order.
- [x] Pick task creation is idempotent and reserves aggregate/batch stock and serial units.
- [x] Pick confirmation fulfils the task reservation against the assigned batch.
- [x] Short picks release unpicked quantity and associated serial reservations.
- [x] Draft/released pick waves can be cancelled with reservation release.
- [x] Damage, quarantine, write-off and governed adjustment accept batch identity.

## Cost accounting
- [x] FIFO cost layers and append-only movement consumption.
- [x] Cost consumption on issue/write-off.
- [x] Transfer cost propagation from source warehouse/location to destination.
- [x] Customer return cost restoration to originating batch.
- [x] Cost coverage and uncosted quantity reporting.
- [x] Weighted-average finance valuation snapshot and journal posting from complete cost layers.

## Recall and expiry
- [x] Batch recall cases and append-only impact/action history.
- [x] Recall resolves affected POS/ecommerce issue movements and customer/order links.
- [x] Recall releases active batch reservations and marks related serial units recalled.
- [x] Customer notification events queued to notification outbox.
- [x] Warehouse expiry alert policy and deduplicated alert events.
- [x] Bounded expiry-alert worker with repeat interval and notification outbox.

## UI and delivery
- [x] Tenant-admin batch operations tab for batch list, policy, creation, cost layer, valuation, recall, expiry policy and serial lifecycle.
- [x] Contract tests for migration, FEFO, POS/ecommerce, warehouse pick, recall, expiry and valuation.
- [x] Update master gap register and remediation history.
- [x] Add migration and worker operating instructions.
- [ ] Execute migration against PostgreSQL.
- [ ] Run full semantic TypeScript checks and test suite with project dependencies.
- [ ] Run live RLS, concurrency, POS/ecommerce API and end-to-end acceptance.

Runtime items above remain tracked by GAP-066; no runtime pass is claimed.
