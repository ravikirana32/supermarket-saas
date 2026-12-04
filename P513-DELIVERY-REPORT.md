# P513 Delivery Report

Delivered exact per-line ecommerce return scope. Return requests persist immutable order-line quantities; legacy storefront requests default to full-order scope, while supported API clients can specify partial quantities. Store inspection is limited to requested lines and cannot exceed quantity; active return requests cannot reserve overlapping quantities beyond the original ordered quantity; completion requires exact quantity for every requested line. Superadmin displays the approved scope.

Regression contract authored, not executed. Migration/rollback, PostgreSQL/RLS, API/build/browser acceptance remain owner-deferred. GAP-211 remains PARTIAL; customer-facing partial-line picker, refund amount valuation and POD integration remain open.
