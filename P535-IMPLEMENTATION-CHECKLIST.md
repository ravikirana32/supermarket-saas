# P535 Implementation Checklist

- [x] Create exchange-specific durable refund intent.
- [x] Require original confirmed Razorpay payment and supported INR amount.
- [x] Enforce cumulative refund ceiling across commerce and exchange refunds.
- [x] Dispatch through existing Razorpay refund adapter with P212 governance.
- [x] Reconcile submitted/unknown provider outcomes before retry.
- [x] Route signed refund webhooks to exchange refund confirmation.
- [x] Settle exchange on confirmed refund; route failure to manual review.
- [x] Add tenant-RLS and immutable provider event evidence.
- [x] Add MFA-protected store dispatch endpoint and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute provider sandbox, webhook replay, P212, database/build/finance acceptance.
