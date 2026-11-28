# P161 Evidence Provider Governance Operations Runbook

1. Apply migration `202611270125-gr7-evidence-provider-governance-operations.sql` after the P160 migration.
2. Confirm the four permission codes exist and are granted only to the dedicated `platform_security` and `platform_operations` roles.
3. Provision named security and operations users using the established platform role assignment workflow; do not use a generic superadmin as an approval actor.
4. Confirm each operator can complete MFA step-up and has an active session.
5. Open Superadmin → provider-governance and inspect the registry and audit history.
6. Submit provider dossier using an external `secret://` reference. Never paste secret material.
7. Record only an independently obtained sandbox certificate digest; this UI does not perform provider validation.
8. Obtain one approval from each distinct role and distinct user. Reject attempts from the same actor or role.
9. Rotate credential references only after external secret-manager rotation is completed; the application records fingerprints and invalidates existing approvals.
10. Revoke immediately when required; confirm state is `revoked` and approvals are cleared.
11. Keep production disabled until a real provider, its secret manager and operational certification have been independently approved.

Rollback removes rotation history and the dedicated permission catalog entries where unused. Export audit evidence and obtain change approval before rollback.
