# P76 — GR-07 GAP-102 provider-specific capability routing

## Scope
Bind each refund provider configuration to its own validated dispatch/status-lookup capabilities and normalized provider status aliases. Fail closed before network access when a requested capability is not supported or the provider identity does not match.

## Implementation
- Added `supportsDispatch`, `supportsStatusLookup` and `statusAliases` provider configuration fields.
- Dispatch and status endpoints are now capability-specific: dispatch-enabled entries require `endpoint`; status-lookup-enabled entries require `statusEndpoint`. Status-only entries need not configure a dispatch endpoint.
- Capability profiles are bound to the provider key and checked at the adapter boundary.
- Reconciliation receives the persisted provider code and applies that provider's own status alias map.
- Unknown/future provider statuses remain unknown; no financial refund confirmation is produced by polling.

## Acceptance evidence
- Strict standalone TypeScript compile: PASS.
- TypeScript syntax checks: PASS.
- Compiled adapter runtime probes: 10/10 PASS.
- Vitest, PostgreSQL/RLS/concurrency, live worker/API, provider sandbox and end-to-end refund acceptance: NOT RUN.

## Outcome
GAP-102 remains PARTIAL. Native provider certification and deployed runtime acceptance remain outstanding.
