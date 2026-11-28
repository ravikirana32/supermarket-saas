# P210 Runbook — Provider Emergency Controls, Incident SLA and Break-glass

## Apply and permission setup
Apply migration 202611280132-gr7-p210-emergency-controls-sla-and-breakglass.sql after P209. Confirm forced RLS on all seven P210 tables. The migration adds permission catalogue entries only; assign them to approved platform/on-call roles through the normal permission administration process. It does not grant permissions to roles automatically.

## Emergency disable
1. Confirm provider identity and the incident/change reference.
2. Submit a DISABLE request with explicit provider code and action scope, reason, unique command ID and expiry (maximum four hours).
3. A different recent-MFA operator approves the pending request.
4. Confirm effective_state=EMERGENCY_DISABLED. Every provider adapter must check identity.evidence_audit_provider_effective_state before each provider operation.
5. Emergency disable does not rotate or revoke the external secret. Handle credential revocation separately through the secret manager/provider when required.

## Re-enable
1. Confirm the containment issue is cleared and obtain the active emergency control ID.
2. Submit a REENABLE request targeting that control.
3. A second operator, different from the requester, approves it.
4. Confirm the original control is RELEASED and effective state is ENABLED. Do not release a revoked or expired provider.

## Incident SLA
1. Configure one SLA policy per severity for each tenant. Clocks must be ordered: acknowledgement <= mitigation <= resolution.
2. Schedule the evaluator using a trusted job runner. It enqueues escalation notices idempotently; it does not send them.
3. Deliver pending outbox rows through the approved notification channel and record the delivery receipt or failure code. Never place customer data, credentials or provider response bodies in payloads.
4. Reconcile FAILED deliveries and ensure notification receipts are retained.

## Break-glass recovery
1. Request only the minimum provider/action scope, add a clear incident reason and expiry no longer than 60 minutes.
2. Two independent approvers must approve; neither may be the requester.
3. The protected application action must call the grant assertion endpoint with the grant ID, tenant, provider code and action before doing work.
4. Record all uses in the append-only break-glass event history. Revoke/expire grants after recovery and review the access evidence.
5. Break-glass is not a generic authentication bypass and does not replace MFA, ordinary route authentication or security review.

## Production gate
No production credential is changed or external provider disabled by the database record alone. Validate that every provider adapter enforces the effective-state gate, that notification delivery is operational, and that break-glass consumers explicitly call the assertion path before requesting security sign-off.