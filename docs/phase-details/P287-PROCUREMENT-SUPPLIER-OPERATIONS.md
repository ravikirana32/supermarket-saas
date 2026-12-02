# P287 — Procurement and Supplier Operations

## Delivered at source level
- Three-way supplier invoice matching links a posted supplier invoice line to a received GRN receipt line and its originating PO line. It verifies supplier, warehouse, PO, GRN, variant, invoice amount, ordered/received/invoiced/matched quantities and computes price variance. Matching is tenant-scoped, serialized per invoice line and idempotent.
- Supplier delivery calendars support timezone-aware recurring weekday windows, effective dates, capacity, overlap prevention, PO-linked delivery bookings, idempotency and guarded booking lifecycle transitions. Supplier portal contacts can list delivery windows and book against their own eligible POs; PO detail responses include bookings.
- Supplier rebate agreements support draft/activate governance, percentage or per-unit terms, minimum purchase thresholds, caps and idempotent accrual against posted invoices only after every invoice line has a successful three-way match.
- Supplier document expiry sweep creates deduplicated 30/7/1-day, due-today and expired notices, queues email outbox messages for linked active supplier contacts, and retries a notice when no recipient existed on the first sweep.
- Added tenant-RLS tables, indexes, constraints, overlap guard, migration rollback, contract tests and an independently runnable expiry worker.

## API surface
- GET /api/procurement/suppliers/:supplierId/documents/expiry
- POST /api/procurement/supplier-documents/expiry-sweep
- POST /api/procurement/supplier-delivery-windows
- GET /api/procurement/suppliers/:supplierId/delivery-windows
- POST /api/procurement/supplier-delivery-bookings
- POST /api/procurement/supplier-delivery-bookings/:bookingId/:status
- GET /api/procurement/supplier-portal/purchase-orders/:purchaseOrderId/delivery-windows
- POST /api/procurement/supplier-portal/purchase-orders/:purchaseOrderId/delivery-bookings
- POST /api/procurement/supplier-invoice-lines/:invoiceLineId/three-way-match
- POST /api/procurement/supplier-rebates
- POST /api/procurement/supplier-rebates/:agreementId/activate
- POST /api/procurement/supplier-rebates/:agreementId/invoices/:invoiceId/accrue
- GET /api/procurement/suppliers/:supplierId/rebate-accruals

## Worker
Run the API package script procurement:supplier-document-expiry-worker under the process supervisor. Default polling interval is six hours and can be tuned with SUPPLIER_DOCUMENT_EXPIRY_POLL_MS.

## Boundaries
- Supplier document binary upload/storage-provider signing remains governed by the existing document storage integration; this phase adds expiry lifecycle and reminders, not a new object-storage vendor.
- Rebate accrual is recorded as a supplier credit/accrual record; cash settlement and accounting journal posting require the tenant's existing finance settlement workflow.
- No external supplier ERP, EDI or logistics carrier integration is claimed.

## Validation
Typecheck, build, migration/rollback execution, PostgreSQL RLS, GRN/PO/invoice end-to-end scenarios, worker delivery, time-zone/capacity concurrency, supplier portal authentication and finance reconciliation were not run.
