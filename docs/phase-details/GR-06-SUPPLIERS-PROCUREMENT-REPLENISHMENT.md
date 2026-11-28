# GR-06 — Suppliers, Procurement and Replenishment

GR6-01 extends the existing P11 supplier and P12 replenishment capabilities. It does not recreate supplier master, supplier product mapping, purchase orders, GRN/put-away, replenishment policy or proposal foundations.

## Supplier governance
Tenant policy can require supplier price approval; pending prices are excluded from quote selection until an approver activates them. Supplier prices can require tenant-configured approval; pending prices are excluded from quote selection until approved. Active prices are guarded by a transaction advisory lock and overlap check scoped to tenant, supplier product, currency and minimum-quantity tier. Quote comparison selects effective price tiers and reports pack/MOQ/lead-time/preferred attributes. PO approvals use configurable amount thresholds and sequential approval levels; the same user cannot approve twice in one revision and the PO creator is blocked when separation-of-duties is enabled. Amendments snapshot the prior header/line state and require reapproval.

PO line tax is derived server-side from the product tax code, supplier registered address state, destination store state and current effective tax rate. Missing supplier/destination state or required active tax rate fails closed. The caller's supplied tax rate is not trusted.

Supplier returns have acknowledgement, credit/debit-note and partial/full credit settlement tracking. Each settlement is append-only, tenant-scoped and idempotency-key protected; the ledger can be listed by supplier return. Supplier profile operations include address/contact updates, contact/supplier archive and document metadata references. Binary document storage and supplier self-service remain out of scope.

## Replenishment
POS posted bills and confirmed/paid or COD commerce orders are aggregated into tenant/warehouse/variant/day demand observations. Policy can select manual demand, recent 28-day demand or 90-day demand with a configured seasonal multiplier. The scheduler claims due work with row locks, persists idempotent worker runs and a stable replenishment-run key, heartbeats its 15-minute lease, retries failures after five minutes and reclaims expired processing leases. Notifications are queued to the existing identity notification outbox.

Inter-warehouse proposals compare available surplus against configured maximum stock and receiving warehouse reorder shortage. Approved proposals convert to draft transfer orders, preserving the existing warehouse approval/dispatch workflow; batch-tracked products carry an eligible source batch through the proposal and transfer. Replenishment exceptions capture supplier/price unavailability, expiring stock and maximum-order exceptions for operator review.

## Remaining limitations
- GAP-072: supplier portal and binary document upload/expiry automation remain.
- GAP-074: forecast backtesting, holiday/promotion adjustment and statistical seasonal learning remain.
- GAP-076: landed-cost components, contract rebates and delivery calendars remain.
- GAP-078: further automated PO approval/submission orchestration remains.
- GAP-080: supplier outage calendars and advanced exception actions remain.
- GAP-073/GAP-079: PostgreSQL/runtime acceptance remains open.
