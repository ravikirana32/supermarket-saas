# P44 — GR7-11 refund recovery

P44 adds safe retry scheduling and dispute lifecycle foundations. Retries never mutate the failed attempt: they create a new pending refund intent with a fresh idempotency identity against the same confirmed original tender and adjustment. Backoff is deterministic (15/30/60/120/240 minutes) and capped at five attempts across the full retry chain. Cash refunds remain on manual cash-shift recovery; provider retries require a configured provider code.

The tenant-scoped retry queue can move due jobs from `scheduled` to `ready`. It is not a provider execution worker. External execution remains a separately configured provider adapter/worker responsibility. Dispute records have exact provider identity, request fingerprints, constrained lifecycle transitions and append-only evidence. Dispute lifecycle does not change refund settlement or journal entries.

GAP-102 remains PARTIAL pending actual provider execution, automated dispatch, chargeback/dispute network integration and runtime acceptance.
