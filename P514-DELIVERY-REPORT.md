# P514 Delivery Report

Delivered authenticated customer partial-return selection and legacy scope reconciliation. Storefront customers can choose specific order lines and quantities; the API exposes remaining quantities and enforces active return reservations. A migration backfills legacy P512 returns with completed inspected quantities or conservatively reserves the full order when no completion exists. Guest checkout retains full-order default.

Regression contract authored, not executed. PostgreSQL/RLS/API/build/browser acceptance remains owner-deferred. GAP-211 remains PARTIAL for refund valuation and POD lifecycle integration.
