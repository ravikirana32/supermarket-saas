# P587 Implementation Checklist

- [x] Validate confirmed payment amount and currency against settlement.
- [x] Validate provider reference, payment-link identity and payload hash.
- [x] Require matching immutable payment-confirmed event.
- [x] Detect settlement/provider reference mismatch and payment amount mismatch.
- [x] Display evidence and issue count in Store Admin.
- [x] Add focused regression contract and update Section F documentation.
- [ ] Execute contract, PostgreSQL/RLS/query-plan, build/browser, finance and Razorpay sandbox acceptance.
