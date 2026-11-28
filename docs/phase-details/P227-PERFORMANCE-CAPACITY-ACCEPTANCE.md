# P227 — Performance and Capacity Acceptance

## Safety
The harness accepts HTTP GET requests only and refuses all targets except 127.0.0.1, localhost or ::1. It requires explicit opt-in and bounds concurrency, duration, timeout and total requests. Never point it at production.

## Initial CI budgets
- Health endpoint p95 <= 500 ms.
- Health endpoint p99 <= 1,000 ms.
- Error rate <= 1%.
- 5 concurrent clients; hard maximum 20.

These are initial CI regression thresholds, not customer-facing production SLOs. Production SLOs require representative workload measurements.

## Required scenarios
- POS quote/checkout and payment callback bursts with idempotency retries.
- Customer catalogue browsing, cart and checkout concurrency.
- Inventory reservation/fulfilment contention.
- Procurement/replenishment batch generation.
- Delivery slot capacity contention.
- Tenant isolation under concurrent reads/writes.
- Worker backlog drain, retry storms and Redis failover.
- 30-60 minute soak tests.

Capture p50/p95/p99, throughput, error rates, CPU/memory, DB pool saturation, Redis latency and queue depth with commit/environment metadata.
