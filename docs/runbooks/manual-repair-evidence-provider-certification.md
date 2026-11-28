# Evidence Provider Sandbox Certification Runbook

## Before certification
- Select the storage provider and approve its API/authentication contract.
- Implement a provider adapter compatible with the P155 runtime.
- Create a dedicated provider sandbox account/container with no production data.
- Supply a secret-manager reference for sandbox credentials only.
- Implement a fixture provisioner that writes only the exact key passed by the harness.
- Use a dedicated `certification/<run-id>/` object namespace.

## Required checks
The P156 harness checks provider health, remote byte retrieval, SHA-256, exact byte count and two successful deletion confirmations using one idempotency key. Tampered bytes must fail certification.

## Stop conditions
Do not run with production credentials, production buckets/containers or an unscoped object key. Do not treat the fake adapter's PASS as provider certification. A real provider is certified only after the harness passes against its isolated sandbox and the secret-manager, API authorization and audit controls are separately accepted.
