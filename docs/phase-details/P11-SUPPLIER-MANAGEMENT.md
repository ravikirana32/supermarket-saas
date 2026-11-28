# P11 — Supplier Management

## Delivered source
- Tenant-scoped supplier master with supplier code, legal name, GST/tax identifiers, email/phone/website, payment terms, currency and status.
- Supplier registered/billing/shipping/warehouse addresses and contact people.
- Supplier-to-variant mapping with supplier SKU, purchase UOM, pack size, lead time, minimum order quantity and preferred flag.
- Effective-dated supplier price records with currency and minimum quantity.
- Purchase orders with warehouse, expected delivery date, line quantities, unit price, tax rate and totals.
- Purchase order submit/approve/reject/cancel lifecycle with persisted approval decisions.
- PO-linked GRN creation and receipt lines. Partial receipt quantities update PO received quantities and order state; receipt line creation checks remaining PO quantity including already staged receipt quantities.
- Supplier returns with variant/batch lines and dispatch that issues stock through the inventory ledger.
- Supplier performance report with ordered/received quantities and fill-rate percentage.
- Tenant RLS, composite tenant foreign keys, permissions and API wiring.

## API surface
- `POST/GET /api/procurement/suppliers`
- `POST /api/procurement/suppliers/:supplierId/addresses`
- `POST /api/procurement/suppliers/:supplierId/contacts`
- `PUT /api/procurement/suppliers/:supplierId/products`
- `POST /api/procurement/supplier-products/:supplierProductId/prices`
- `POST /api/procurement/purchase-orders`
- `POST /api/procurement/purchase-orders/:purchaseOrderId/lines`
- `POST /api/procurement/purchase-orders/:purchaseOrderId/{submit|approve|reject|cancel}`
- `POST /api/procurement/purchase-orders/:purchaseOrderId/mark-submitted`
- `POST /api/procurement/supplier-returns`
- `POST /api/procurement/supplier-returns/:returnId/lines`
- `POST /api/procurement/supplier-returns/:returnId/dispatch`
- `GET /api/procurement/reports/supplier-performance`
- Warehouse receipt creation accepts `purchaseOrderId`; receipt lines accept `purchaseOrderLineId`.

## Boundaries and limitations
- Supplier price effective-date overlap prevention, price approval and automatic PO price selection are not implemented.
- PO tax is an operator-entered percentage and is not a substitute for the P07 tax engine or GST compliance review.
- Purchase-order approval is a single-step permission-controlled decision; configurable approval thresholds/workflows are not implemented.
- PO/GRN receipt updates and inventory posting span transactions; durable outbox/recovery orchestration and concurrent multi-GRN stress tests remain necessary.
- Supplier returns issue inventory but do not create debit notes, credit notes, carrier records or supplier acknowledgement workflows.
- Supplier performance currently reports fill rate; on-time delivery, quality/rejection, price variance and lead-time analytics are not complete.
- Address/contact update/archive APIs, supplier document attachments and supplier portal are not included.
- Runtime migrations, TypeScript build and integration tests were not executed.

## Migration
`database/migrations/202611240010-supplier-management.sql`
