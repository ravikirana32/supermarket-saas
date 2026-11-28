# P209 Runbook — Provider Governance and Operational Incidents

## Migration and permission setup
Apply `202611280131-gr7-p209-provider-governance-and-operational-incidents.sql` after P208. Validate the five P209 tenant tables have forced RLS and that the API/worker roles receive only the SQL privileges they require. The migration inserts permission catalogue values only; a security owner must grant the permissions to approved platform roles.

## Register a provider
1. Run P208 sandbox certification against the isolated provider sandbox and confirm a fresh `CERTIFIED` receipt exists for the same tenant and provider code.
2. Provision a secret in the approved secret manager. Pass only the versioned secret reference; never pass the secret value to the application API.
3. Submit provider code, display name, HTTPS origin, certification ID, secret reference and reason.
4. Registration remains `PENDING_REVIEW`. A different operator with `platform.evidence_audit.provider.approve` and recent MFA must approve it.
5. Confirm the provider is `ACTIVE` and the credential reference version is active. ACTIVE means approved for its configured scope, not production approved.

## Rotate credentials
1. Create a new credential version in the secret manager and pass only its reference to the rotation request.
2. The registry records a `PENDING` credential reference; the currently active reference is unchanged.
3. A different recent-MFA operator activates the pending reference using the returned revision.
4. Confirm the new version is active and the old version is `RETIRED` in lifecycle history.
5. Revoke the old secret in the secret manager only after provider-side validation and deployment-owner approval. P209 does not delete secret-manager versions.

## Revoke a provider
For suspected compromise, call the revoke endpoint with current expected revision, command UUID and reason using the dedicated revoke permission and recent MFA. The application clears its active reference and marks active/pending versions revoked. Separately revoke the secret at the secret manager/provider; record that external receipt in the security incident/change system.

## Incident workflow
- Trigger tenant-scoped signal evaluation with `POST /api/platform/evidence/provider-incidents/evaluate` using a recent-MFA operator with incident-manage permission. The evaluator reads only tenant worker heartbeats, dead-letter outbox status and recent integrity runs; it does not read event payloads or provider response bodies.
- Inspect open incidents ordered by severity and last observation.
- Acknowledge ownership, move to mitigating as needed, then resolve only after the source signal is cleared and evidence is reviewed.
- Close resolved incidents after follow-up confirms no recurrence.
- Use expected revision and a unique command ID for each transition; conflicts require refresh rather than blind retry.
- Do not put provider response bodies, customer data, access tokens or raw outbox payloads in incident summaries.

## Production gate
P209 provides governance records, not production approval. Production requires separate security sign-off, a real provider certificate, secret-manager policy/access review, data residency/retention review, provider-side credential rotation/revocation evidence and a deployment change. No P209 API enables production.
