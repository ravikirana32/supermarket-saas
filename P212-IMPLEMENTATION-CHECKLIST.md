# P212 Implementation Checklist

- [x] Transactional provider operation executor with provider/control/grant row locks held through I/O.
- [x] Serialize P209 provider lifecycle and P210 emergency approval/re-enable changes against provider operations.
- [x] Validate registered endpoint origin against configured adapter origin.
- [x] Enforce break-glass scope at the actual operation boundary.
- [x] Gate refund-dispute provider submission (write) and status reconciliation (read).
- [x] Require gate callback; fail before fetch when missing or denied.
- [x] Persist append-only provider operation outcome, duration and sanitized error evidence.
- [x] Add forced-RLS migration, rollback and permission-protected history API.
- [x] Add four repository tests and six provider-client tests.
- [ ] Execute Node/Vitest tests and TypeScript build.
- [ ] Apply migration and verify RLS with runtime DB roles.
- [ ] Run PostgreSQL concurrent emergency-approval/provider-I/O fault tests.
- [ ] Validate provider endpoint registration/certification and real sandbox requests.
- [ ] Validate two-approver break-glass use/revocation under concurrency.
