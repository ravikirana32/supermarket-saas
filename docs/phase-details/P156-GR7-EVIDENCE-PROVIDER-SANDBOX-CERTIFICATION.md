# P156 — GR-07 Evidence Provider Sandbox Certification

## Goal
Provide a repeatable certification gate for any provider-specific adapter implemented against the P155 provider-neutral runtime.

## Certification flow
1. Caller explicitly enables sandbox mode.
2. Harness validates a namespaced `certification/<run>/` key.
3. Sandbox fixture provisioner writes known bytes and confirms the exact object key.
4. Runtime health must report `healthy`.
5. Retrieved bytes must be present and match the expected SHA-256 and exact byte count.
6. The same deterministic deletion idempotency key is issued twice; both calls must return positive deletion confirmation.

Any failed digest/size or unconfirmed deletion fails certification. The test does not attempt provider-specific setup itself; the injected fixture provisioner owns sandbox upload semantics.

## Safety
No live production configuration is accepted by default. The harness requires explicit sandbox mode and a tightly scoped namespace. The current probe uses an in-memory fake provider. This verifies the contract harness only, not a real provider's API, network, secret manager or remote storage semantics.
