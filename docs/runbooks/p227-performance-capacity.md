# P227 Performance and Capacity Runbook

1. Use disposable infrastructure and synthetic tenant/store/customer/product data only.
2. Verify API readiness and database/Redis health.
3. Run the harness against /health/live and /health/ready with explicit P227_LOAD_APPROVED=true.
4. Capture JSON output, commit SHA and environment sizing.
5. For business load, use authenticated scenarios with dedicated test credentials and idempotency namespaces.
6. Start at five concurrent users and increase gradually; stop at first error/latency/resource threshold.
7. Test stock reservation contention, checkout idempotency, duplicate payment callbacks and delivery slot capacity.
8. Run soak testing only after short-run correctness passes.
9. Never point the current harness at production without a separate approved plan.

Initial CI guardrails: p95 500 ms, p99 1,000 ms, error rate 1%; do not present as measured production SLOs.
