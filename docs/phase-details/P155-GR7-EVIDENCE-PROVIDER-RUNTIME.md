# P155 — GR-07 Evidence Provider Runtime

## Objective
Move from P154 configuration readiness to a provider-neutral executable adapter runtime without guessing the production provider's API.

## Architecture
`createEvidenceProviderRuntime` requires a secret resolver and adapter factory. Registration accepts a validated provider identifier, external `secret://` reference and opaque provider configuration. The secret resolver receives the reference only; the resolved secret is passed in-memory to the adapter factory. Provider calls are bounded by configurable timeout and retry limits. Failure outcomes are normalized.

The runtime exposes health, retrieve and delete operations. Retrieval returns a defensive Buffer copy; P152's `verifyStoredEvidence` independently hashes the returned bytes and checks expected size. Deletion continues to flow through P152's legal-hold, retention and two-distinct-approver gate, and the provider adapter receives the deterministic deletion idempotency key.

A deterministic in-memory fake adapter is used only by tests. It is not wired into production routes and is not a production storage implementation.

## Safety and limitations
No approved provider API or secret-manager implementation was present in the baseline. Therefore no provider-specific HTTP requests, endpoint paths, signing schemes, SDKs or credential formats are invented. Production registration and activation remain disabled until the selected provider contract is reviewed and implemented. Source contract tests do not prove provider connectivity or actual storage lifecycle behavior.
