# P210 — GR-07 Provider Emergency Controls, Incident SLA Escalation and Break-glass Recovery

## Outcome
Adds a tenant-scoped, separately approved provider emergency disable/re-enable control; severity-based incident SLA clocks and an idempotent notification outbox; and short-lived break-glass grants with two independent approvals and explicit action/provider scope.

## Provider emergency controls
- Requests require fresh MFA, a reason, exact provider/action scope, a command ID and an expiry no more than four hours away.
- A different operator approves. Re-enable is a separate request that targets an existing active emergency control and also requires independent approval.
- The effective-state view reports BLOCKED, EMERGENCY_DISABLED or ENABLED. Provider consumers must check this gate before every provider operation; existing external integrations are not automatically retrofitted by this phase.
- Emergency disable does not revoke secret-manager credentials or modify the P209 provider registry.

## Incident SLA and escalation
- Tenant-owned policies define acknowledgement, mitigation and resolution clocks for LOW, MEDIUM, HIGH and CRITICAL.
- A deterministic evaluator uses the current incident state and persists idempotent escalation messages to a tenant-scoped outbox.
- Delivery workers/providers are external. They must deliver pending rows and call the receipt endpoint with a provider receipt or failure code; repeated evaluation does not enqueue the same deadline twice.

## Break-glass
- Grants expire within 60 minutes and name allowed provider codes and actions.
- Two distinct approvers, neither the requester, are required before activation.
- Every scope assertion is tenant checked and append-only audited. It does not bypass route authentication or ordinary permission middleware; protected consumers must explicitly assert the grant.

## Verification boundaries
Source contracts cover the policy, repository, API, migration and route mount. PostgreSQL apply/rollback, RLS runtime, provider gate enforcement in every integration, notification provider delivery, and application/API runtime remain for local acceptance. Production enablement remains disabled pending security review.