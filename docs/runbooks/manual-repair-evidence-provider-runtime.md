# Manual Repair Evidence Provider Runtime Runbook

## Current state
P155 supplies a provider-neutral runtime interface. Production provider activation is intentionally disabled until a provider and documented API contract are approved. The included in-memory adapter is test-only.

## Integration sequence
1. Approve the provider, region, API contract, authentication/signing model, object-key rules, health semantics, retrieval response and deletion confirmation semantics.
2. Implement a secret-manager resolver that accepts only external `secret://` references and returns the credential in memory.
3. Implement the provider factory with `healthCheck`, `retrieve` and `delete` methods; do not log credentials, signed headers or object contents.
4. Register the adapter only after configuration validation and operational/security review.
5. Run health checks, retrieval digest/size verification and idempotent deletion tests in a non-production provider sandbox.
6. Verify MFA/RBAC, legal-hold and retention gates, two-person approval, append-only audit behavior and failure recovery.
7. Obtain production approval before enabling object deletion.

## Failure handling
The runtime normalizes authorization, not-found, timeout, transient and permanent failures. Retries are bounded and should only be used for operations whose provider semantics are safe to retry. Deletion must use the stable P152 idempotency key and must require explicit provider confirmation.

## Never
- Store raw provider credentials in the database or configuration metadata.
- Treat a fake-adapter test as evidence of live provider connectivity.
- Treat a queued deletion as a completed deletion.
- Delete evidence while legal hold is active or retention has not expired.
