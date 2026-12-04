# P585 Implementation Checklist

- [x] Include order/store correlation in exchange lifecycle reconciliation.
- [x] Add finance/MFA-gated customer payment reconciliation route.
- [x] Add finance/MFA-gated customer refund dispatch/reconciliation route.
- [x] Reuse existing Razorpay identity, audit, idempotency and unknown-outcome logic.
- [x] Add Store Admin workbench actions for eligible settlement states.
- [x] Confirm explicitly before an action that may initiate a provider refund.
- [x] Add focused source contract and update Section F docs.
- [ ] Execute PostgreSQL/RLS/API/build and finance permission/MFA acceptance.
- [ ] Execute Razorpay sandbox payment/refund and browser acceptance.
