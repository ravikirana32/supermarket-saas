# P267 Implementation Checklist

- [x] Add tenant-scoped commerce order disputes, events and evidence tables with forced RLS.
- [x] Add signed provider dispute webhook using existing HMAC verifier.
- [x] Match disputes to settled/refunded commerce payments by provider code/reference.
- [x] Validate dispute amount/currency and map provider statuses.
- [x] Enforce provider event idempotency and reject status regressions.
- [x] Add store dispute list/detail APIs.
- [x] Add HTTPS evidence reference + SHA-256 attachment API.
- [x] Require recent MFA for evidence and operator transitions.
- [x] Require evidence before marking case evidence-submitted.
- [x] Prevent store operators from declaring won/lost.
- [x] Add authenticated/guest customer status read and mobile detail display.
- [x] Add superadmin/store dispute operations panel.
- [x] Add migration/rollback, contract tests, CI and phase docs.
- [ ] Execute PostgreSQL/RLS and store/tenant authorization tests.
- [ ] Execute signed webhook duplicate/replay/regression provider sandbox tests.
- [ ] Execute evidence deadline, MFA and superadmin/mobile E2E.
- [ ] Implement evidence file upload/retention, provider polling and chargeback accounting.
