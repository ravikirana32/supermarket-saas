# P216 Delivery Report — Provider Operation Correlation and Fault Injection

**Status:** Source/test contracts delivered; runtime acceptance pending.

- Added operation UUID/context propagation from P212 repository callback to provider request headers.
- Wired correlation headers into refund dispatch/status, payment status, evidence submission/status and dispute polling.
- Added 4 fault-injection cases and 4 adapter/worker correlation contract tests (8 authored, 0 executed).
- Provider sandbox log correlation, PostgreSQL runtime, unit tests and worker builds not executed.
- Gap counts unchanged: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). Readiness BLOCKED.
