# GR-05 delivery report — GR5-01

**Baseline:** P30 + GR4-14 cumulative.  
**Increment:** GR5-01 — consolidated GR-05 functional implementation.  
**Status:** Source implementation delivered; runtime acceptance pending.

## Delivered

- Batch and serial traceability extended without duplicating P10/GR-04 batch foundations.
- Batch-aware POS and ecommerce reservations/fulfilment with FEFO allocation; POS return allocations restore stock to the original batch.
- Batch-specific warehouse pick tasks created in FEFO order, are idempotent, reserve aggregate/batch stock and serial units, fulfil against the assigned batch, release short-pick balances, and support cancellation of unstarted waves.
- Batch IDs accepted by governed adjustments, damage, quarantine, quarantine release and write-off operations.
- FIFO cost layers with append-only consumption records; costs propagate across transfers, write-offs, issues and customer returns.
- Batch cost coverage reporting and finance valuation posting using complete cost-layer coverage.
- Batch recall workflow identifies prior issues, creates order/customer impact records, releases outstanding reservations, marks serial units recalled and queues customer notification messages.
- Scheduled expiry alert worker with per-warehouse policy, variant defaults, repeat interval and deduplicated notification outbox events.
- Tenant-admin batch operations UI and source contract tests.

## Gap register changes

Resolved at source level: GAP-050, GAP-051, GAP-054, GAP-056, GAP-061, GAP-062, GAP-063, GAP-064 and GAP-065.

Still OPEN: GAP-066 — live PostgreSQL migration/RLS/concurrency/API verification not executed. GAP-046 and GAP-057 remain DEFERRED by explicit user decision for later PostgreSQL validation.

## Important operating notes

- Cost layers are entered against a received batch after supplier invoice/landed cost is known; valuation posting fails closed if any positive warehouse stock quantity lacks cost-layer coverage or currency does not match the store/functional currency.
- Serial-tracked variants require integer quantities and registered serial units at the selected warehouse/location.
- Expiry notifications are queued to the existing notification outbox; provider delivery depends on the configured notification worker and provider credentials.
- Run `pnpm inventory:batch-expiry-alert-worker` as a supervised scheduled worker. Configure `BATCH_EXPIRY_POLL_MS` and `BATCH_EXPIRY_BATCH_SIZE` as needed.

## Not claimed

PostgreSQL migration execution, runtime RLS, concurrent transaction behavior, provider delivery, full TypeScript semantic typecheck, test-suite execution and browser/mobile E2E have not been run in this environment.


## Final phase status
- GR5-01 delivered the complete functional GR-05 scope in one increment.
- Resolved at source level: GAP-050, GAP-051, GAP-056, GAP-061, GAP-062, GAP-063, GAP-064 and GAP-065.
- GAP-066 remains OPEN for runtime verification; no live PostgreSQL, RLS, concurrency or E2E success is claimed.
- GAP-046 and GAP-057 remain DEFERRED as requested.

## Consolidated master register after GR5-01
- Total unique gaps: 235
- RESOLVED: 39
- PARTIAL: 98
- OPEN: 96
- DEFERRED: 2 (GAP-046 and GAP-057)
- Outstanding including deferred: 196
