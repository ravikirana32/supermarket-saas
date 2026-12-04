# P522 Delivery Report

Delivered ecommerce exchange quote and price-difference model. Customers can quote specific returned order lines against replacement variants. Return value uses original line totals and cumulative quantity allocation; replacement value uses the existing ecommerce price/tax engine and store jurisdiction. The immutable quote records even/customer-due/customer-refund settlement, expires after 15 minutes and reserves return quantities with shared advisory locks.

Regression contract authored, not executed. Migration/rollback, PostgreSQL/RLS/concurrency, pricing API/build/browser acceptance remain owner-deferred. Payment/refund collection, inspection, stock reservation and replacement fulfilment remain open. GAP-211 remains PARTIAL.
