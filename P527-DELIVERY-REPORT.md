# P527 Delivery Report

Added guarded recovery for stale exchange replacement reservation batches. The endpoint rechecks settlement/inspection gates, reconciles already-created inventory reservations using stable identities, and compensates partial holds when recovery cannot complete. Compensation failures remain explicitly flagged.

Regression contract authored, not executed. Database, inventory concurrency, build and browser acceptance remain owner-deferred. GAP-211 remains PARTIAL.
