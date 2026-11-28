# GR-07 P203 Provider, Identity & Evidence Lifecycle Runbook

## Identity provider
1. Configure the trusted issuer and audience.
2. Validate token signature, algorithm allow-list, key rotation, issuer, audience, expiry and revocation using trusted server middleware.
3. Map identity-provider roles to the explicit application roles; reject unknown roles.
4. Pass only verified claims to `mapIdentityClaims`.
5. Enforce authorization server-side and test inactive users, cross-tenant access, missing MFA and role escalation.

## Evidence lifecycle
1. Create a record in DRAFT with a verified immutable evidence reference.
2. Contributor submits with a reason; record transitions to SUBMITTED.
3. Reviewer moves it to IN_REVIEW and records review rationale.
4. An independent release approver may approve; submitter cannot approve their own record.
5. Rejection may be resubmitted with a new review trail. Revocation is restricted to release-admin and requires a reason.
6. Preserve all transition events and reference digests; do not overwrite history.

## Provider conformance
- Implement the five methods in the P202 adapter contract.
- Run `conformanceCheck(adapter)` in a controlled integration environment.
- Confirm encryption, TLS, immutability, private access, retention/legal hold, least privilege and audit logging against provider configuration.
- Do not treat a passing mock adapter test as provider certification.

## Operational acceptance
Run:
- `node scripts/p203-operational-acceptance-audit.mjs <release-root>`
- `node scripts/verify-p203-operational-acceptance.mjs <release-root>`

Production acceptance requires actual provider evidence, identity configuration, audit events, lifecycle records and independent review.
