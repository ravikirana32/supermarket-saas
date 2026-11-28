# Runbook — GR-07 Evidence Provider Onboarding (P157)

1. Obtain the provider's official API documentation and confirm the exact product/service and supported region.
2. Create a dedicated provider sandbox account/container/bucket and document its isolation boundary.
3. Record the HTTPS documentation URL, API base URL and sandbox base URL from official provider documentation. Do not guess endpoint paths.
4. Document the provider's authentication and request-signing model from its official documentation.
5. Create a secret in the approved secret manager; record only its `secret://` reference. Never paste credential values into the dossier, source code, logs or tickets.
6. Document health, upload, retrieve and delete operations, including response semantics and error handling.
7. Document deletion idempotency/replay behavior and how sandbox-only scope is enforced.
8. Run `pnpm --dir backend/api test:evidence-provider-p157-onboarding` to validate the dossier through the contract API after wiring the approved dossier into the consuming workflow.
9. A `ready_for_security_review` result permits review only. It does not authorize sandbox execution or production enablement.
10. After approval, implement the provider-specific adapter strictly against official documentation, then run P156 certification against the isolated sandbox.
11. Keep production registration disabled until security, legal, operational and runtime acceptance are explicitly approved.

Do not run destructive certification against production. Do not log secret values. Record provider request IDs and sanitized outcomes only.
