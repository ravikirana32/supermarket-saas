# P506 Delivery Report

Corrected derived exchange settlement status to require actual replacement bill posting and completed tender/refund outcomes. Prevents even exchanges and confirmed refunds from being reported settled while replacement bills remain unposted; customer-due exchanges require at least one confirmed tender.

Contract tests authored/extended, not executed. API/build/PostgreSQL/POS/browser acceptance remains owner-deferred. GAP-211 remains PARTIAL.
