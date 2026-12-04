# P525 Delivery Report

Delivered ecommerce exchange quote acceptance and settlement intents. Customers can accept a live quote for their own order; stale quotes are expired, and accepted quotes create one idempotent settlement record classified as even, customer payment due or customer refund due. Settlement identity is immutable and event history is tenant-isolated. Legacy accepted quotes are backfilled, and the storefront displays the settlement intent. Quote cancellation is blocked once settlement has started or settled, while the existing inspection-started guard is retained.

Regression contract authored, not executed. Migration/rollback, PostgreSQL/RLS/concurrency, API/build/browser and provider acceptance remain owner-deferred. Provider collection/refund, replacement stock and fulfilment remain open. GAP-211 remains PARTIAL.
