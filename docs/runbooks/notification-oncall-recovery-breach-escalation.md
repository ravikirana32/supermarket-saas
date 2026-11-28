# Runbook — Recovery SLA Breach Escalation

1. Confirm the breach is valid in the recovery breach queue and inspect its severity, SLA basis and current recovery owner.
2. Configure level-one and level-two escalation delays and operator UUIDs separately for warning and critical severity.
3. Verify each configured operator is active and has `platform.notifications.delivery.manage` before enabling the policy.
4. Schedule the escalation worker at a cadence appropriate to the configured delays. The worker uses database time and safe row locking; multiple instances may run concurrently.
5. Review the escalation queue. A configured owner may acknowledge or reject only their own pending escalation, with a reason and recent MFA.
6. Rejection makes level two eligible on the next worker run. If no eligible operator is configured, the item is marked unassigned for manual platform recovery.
7. Acknowledgement is not recovery completion. Complete recovery through the separate recovery workflow and resolve the incident only after service health is verified.
8. Escalation is internal-only and does not dispatch customer notifications.
