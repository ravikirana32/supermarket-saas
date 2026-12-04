# P540 Delivery Report

Added an idempotent finance journal for the replacement-sale side of ecommerce exchanges. It applies returned-goods credit to the sale, records collected/refunded price difference through payment clearing, and credits replacement revenue and GST from the quote's tax snapshot. Settlement direction and journal balance are validated.

Regression contract authored, not executed. Database, chart-of-accounts, finance, build and runtime acceptance remain owner-deferred. Automatic orchestration remains open. GAP-211 remains PARTIAL.
