# P217 — GR-07 Provider Circuit Breaker and Retry Suppression

## Delivered
- Added tenant-scoped provider circuit state with CLOSED, OPEN and HALF_OPEN states.
- Uses a rolling failure window, configurable threshold and bounded cooldown; expired OPEN circuits permit one HALF_OPEN probe.
- Concurrent requests cannot take multiple half-open probes. Suppressed requests produce immutable circuit events.
- P214's shared executor checks circuit state before outbound provider I/O and records success/failure afterward. Unknown outcomes and HTTP 5xx count as transient provider failures; business rejections do not.
- Circuit-open denials are persisted through P215's DENIED evidence path; no provider request is sent.
- Added forced-RLS state/event tables, immutable event trigger, rollback, six repository tests and source verifier.

## Verification
Six circuit tests and nine structural assertions are authored; not executed. Migration, PostgreSQL locking, multi-worker concurrency, adapter tests/builds and provider sandbox fault acceptance remain pending.

**Readiness: BLOCKED.**
