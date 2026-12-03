# P329 — Partial PSP settlement allocations

- Settlement source allocations can specify partial amounts in minor units; omitted amounts allocate the remaining unsettled balance.
- Source allocations are capped against confirmed payment/refund amounts and all prior settlement batches, including drafts.
- Multiple settlement batches can reference the same provider payment/refund; uniqueness is per batch/source.
- Batch replay comparison includes exact allocated amount.
- Settlement journals retain the bank-net, fees, tax and PSP clearing structure for each partial batch.
- PostgreSQL migration, concurrency, provider statement matching, API builds and E2E remain user-deferred.
