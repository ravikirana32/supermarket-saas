# P549 Implementation Checklist

- [x] Add exchange refund reconciliation worker.
- [x] Select only refund_due/refund_pending settlements and eligible refund states.
- [x] Reuse existing provider lookup-before-redispatch service.
- [x] Require explicit Razorpay refund enablement and tenant service-user identity.
- [x] Add conservative bounded polling, cooldown and batch cap.
- [x] Add package command, environment examples and runbook.
- [x] Add source contract and update roadmap.
- [ ] Execute provider sandbox/webhook, PostgreSQL/RLS, build and production acceptance.
