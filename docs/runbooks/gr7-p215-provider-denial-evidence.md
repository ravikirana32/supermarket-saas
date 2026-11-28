# P215 Provider Denial Evidence Runbook

1. Apply migration 202611280135 in a reviewed migration window.
2. Confirm the P215 denial table has FORCE ROW LEVEL SECURITY, the tenant policy and the immutable trigger.
3. Use the normal tenant runtime role (not a superuser or BYPASSRLS role) to verify tenant A cannot read or insert tenant B denial rows.
4. Trigger a sandbox-only denial (inactive provider, endpoint-origin mismatch or emergency disable) and confirm:
   - no outbound provider request occurred;
   - one DENIED row was committed for the tenant/provider/action;
   - the operation-history endpoint returns the DENIED record;
   - error codes are sanitized and no credential/body data appears.
5. Trigger an approved sandbox operation and a timeout/network failure; confirm SUCCEEDED/FAILED records remain queryable alongside DENIED.
6. Run the six worker-gate static tests and the P213 PostgreSQL race suite. Then run worker builds and provider sandbox acceptance.

If denial evidence cannot be committed, the operation must fail closed. Do not bypass the gate to restore availability.
