# P596 Implementation Checklist

- [x] Add manual-review-only refund reopen operation.
- [x] Require finance review note and record prior attempts immutably.
- [x] Reopen to outcome_unknown so provider reconciliation runs first.
- [x] Protect route with finance journal permission and recent MFA.
- [x] Add Store Admin review action.
- [x] Add missing finance wrappers and repair malformed SQL quoting.
- [x] Add migration/rollback, regression contract and update Section F docs.
- [ ] Execute PostgreSQL/RLS, TypeScript/build, browser, finance and Razorpay sandbox acceptance.
