# P496 Implementation Checklist

- [x] Query only aged ambiguous/in-progress submissions with provider references.
- [x] Bound batch to 25 and scope to active tenant/dispute.
- [x] Require recent MFA and existing reconciliation permission.
- [x] Reuse provider identity-checked status lookup and append-only event history.
- [x] Isolate per-record errors; no blind resend or financial mutation.
- [x] Add RefundDisputes UI control and regression contract.
- [x] Update roadmap, tracker, continuation state and gap register.
- [ ] Execute Node contract, PostgreSQL/RLS, provider sandbox, API/build/browser acceptance locally.
