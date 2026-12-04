# P528 Delivery Report

Added explicit recovery for exchange replacement reservation batches that require compensation. The operation enumerates all active stock holds linked to the quote, retries idempotent releases, and only clears the compensation-required state after confirming no active holds remain.

Regression contract authored, not executed. Database, inventory concurrency, build and store acceptance remain owner-deferred. GAP-211 remains PARTIAL.
