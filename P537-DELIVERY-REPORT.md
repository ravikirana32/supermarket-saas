# P537 Delivery Report

Added carrier tracking assignment and webhook status updates for exchange replacement fulfilments. Carrier events are tenant-scoped, payload-hash idempotent and append-only. A carrier-delivered update moves the fulfilment to awaiting recipient proof rather than marking it delivered.

Regression contract authored, not executed. Database/RLS, carrier integration and store acceptance remain owner-deferred. Carrier booking and recipient proof remain open. GAP-211 remains PARTIAL.
