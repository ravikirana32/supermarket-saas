# P212 Runbook — Provider Runtime Gate Integration

1. Apply migration `202611280134-gr7-p212-provider-operation-evidence.sql` after P211; retain rollback for controlled recovery.
2. Ensure the provider code used by the dispute is registered, sandbox-certified, approved and ACTIVE in P209 governance. The configured adapter origin must match the registered endpoint origin.
3. Run `pnpm --dir backend/api test:p212-provider-runtime`, `pnpm --dir backend/api test:refund-dispute-evidence-provider-p212`, `pnpm --dir backend/api verify:p212-provider-runtime` and the TypeScript build.
4. Use the operation-history API with the tenant and provider read permission to confirm SUCCEEDED/FAILED events and durations.
5. In an isolated test tenant, hold a provider operation open and concurrently approve an emergency disable. Confirm the approval waits for the in-flight operation and subsequent provider calls are denied.
6. Repeat with a pending emergency request, grant expiry and grant revocation. Verify exact break-glass scope and ACCESS_ASSERTED evidence.
7. Confirm a missing gate, endpoint mismatch, inactive provider or denied emergency state results in zero outbound provider requests.
8. Verify tenant RLS by attempting cross-tenant reads using runtime application roles.

Do not enable production until PostgreSQL concurrency, provider sandbox, API permissions and security acceptance all pass.
