# P214 — GR-07 Provider Adapter Gate Enforcement

## Outbound call-site review
P213's inventory was traced into reachable billing workers. P214 gates:
1. Refund retry dispatch — provider.write.
2. Late-capture refund dispatch — provider.write.
3. Refund retry reconciliation service/worker — provider.read.
4. Late-capture refund reconciliation — provider.read.
5. Payment provider status reconciliation — provider.read.
6. Refund dispute polling direct HTTP request — provider.read.
7. Refund-dispute evidence submission/lookup were already gated by P212.

Settlement CSV adapters parse caller-supplied bytes, not outbound network calls. Provider-neutral evidence runtime modules delegate transport to injected runtime methods; the concrete runtime implementation still needs independent inspection and certification.

## Implementation
- Added a shared executor backed by P212's transaction-held governance repository.
- Refund dispatch, refund status and payment status adapter exports fail closed without an executor.
- Six worker/service call paths bind tenant, provider, actor, action and endpoint origin. Dispute polling executes fetch inside provider.read gate.
- Test paths use explicit test-only executors; no production no-op default exists.

## Verification
Tests and source changes authored. Unit tests, TypeScript builds, migrations, PostgreSQL concurrency and provider sandbox calls were not executed. Readiness remains BLOCKED.
