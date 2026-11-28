# P216 — GR-07 Provider Operation Correlation and Fault Injection

## Delivered
- The P212 repository now passes its generated operation UUID and tenant/provider/actor/action context into the provider callback.
- Refund dispatch and reconciliation, payment status, evidence submission/lookup and dispute polling propagate the same operation UUID in the `x-provider-operation-id` request header.
- Operation history retains the same operation UUID used by the provider request, enabling support-side correlation across application evidence and provider logs.
- Added fault-injection tests linking callback correlation IDs to persisted FAILED evidence for timeout, connection reset and ambiguous provider responses.
- Added source contract tests for correlation propagation across four adapter/worker paths.

## Verification
Eight tests are authored; not executed. No PostgreSQL migrations were required. PostgreSQL runtime, provider sandbox correlation, unit tests and worker builds remain pending.

## Operational note
The correlation header is supplemental metadata, not an idempotency key and not proof that a provider supports or logs it. Keep the original business idempotency key unchanged. Provider support must confirm header retention in sandbox before relying on it operationally.

**Readiness: BLOCKED.**
