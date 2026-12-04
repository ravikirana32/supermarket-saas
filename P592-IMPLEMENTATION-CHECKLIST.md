# P592 Implementation Checklist

- [x] Validate confirmed refund amount against exchange settlement amount.
- [x] Validate refund currency against settlement currency.
- [x] Require stored refund payload hash and confirmation timestamp.
- [x] Match immutable refund-confirmed event provider reference and payload hash.
- [x] Preserve original confirmed Razorpay payment identity check.
- [x] Add focused regression contract and update Section F docs.
- [ ] Execute PostgreSQL/RLS/query-plan, API/build/browser, finance and Razorpay sandbox acceptance.
