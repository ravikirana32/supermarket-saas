# GR-06 — Suppliers, procurement and replenishment

**Execution result:** GR6-01 delivered as one consolidated source increment on the P30 + GR5-01 cumulative baseline. Existing P11 supplier management, P12 replenishment, GR-04 GRN/outbox and GR-05 batch expiry foundations were extended rather than recreated.

## Included source work
- Supplier price effective-window overlap protection, tenant-configurable price approval, quantity-tier quote comparison and price/lead-time selection.
- Threshold-based multi-level PO approvals with distinct approvers, revision-scoped decisions and immutable amendment snapshots.
- Server-derived purchase tax from product tax code, registered supplier state, destination store state and effective rate snapshot.
- Supplier address/contact updates, archive, document metadata, return acknowledgement, credit-note and settlement tracking.
- Supplier on-time, receipt rejection, fill-rate and purchase-price variance analytics.
- POS/ecommerce demand history refresh, configurable 28/90-day forecast basis and seasonal factor.
- Scheduled replenishment worker with lease heartbeat, stable run idempotency, stale-job recovery, bounded retry and notification outbox.
- Inter-warehouse surplus/shortage proposals and batch-aware conversion into draft warehouse transfer orders.
- Replenishment exception creation and review for unavailable suppliers/prices, expiring stock and order quantity exceptions.
- Tenant-admin procurement/replenishment workspace.

## Gap decisions
RESOLVED at source: GAP-067, GAP-068, GAP-070, GAP-071, GAP-075, GAP-077, GAP-085.
PARTIAL retained: GAP-072, GAP-074, GAP-076, GAP-078, GAP-080.
OPEN runtime gates retained: GAP-073 and GAP-079.
GAP-046 and GAP-057 remain DEFERRED by prior user decision.

## Runtime boundary
PostgreSQL migration execution, RLS, effective-price concurrency, PO approval concurrency, scheduled worker crash recovery, replenishment calculation integration and full API/E2E tests were not run in this environment. Source syntax and static preflight are reported separately.
