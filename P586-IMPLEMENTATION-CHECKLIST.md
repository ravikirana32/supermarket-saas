# P586 Implementation Checklist

- [x] Validate confirmed refund amount against settlement amount.
- [x] Validate provider refund reference and confirmation timestamp.
- [x] Require immutable provider refund confirmation event evidence.
- [x] Validate original confirmed Razorpay payment identity.
- [x] Return provider refund status, confirmed amount, attempts and last error.
- [x] Display refund evidence diagnostics in Store Admin.
- [x] Keep diagnostic read-only; retain P585 as the explicit remediation action.
- [x] Add focused source contract and update Section F docs.
- [ ] Execute PostgreSQL/RLS/query-plan, API/build, finance and browser acceptance.
- [ ] Execute Razorpay refund sandbox evidence acceptance.
