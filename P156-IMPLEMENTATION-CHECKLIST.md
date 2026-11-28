# P156 Implementation Checklist — GR-07 Provider Sandbox Certification

- [x] Require explicit sandbox mode before certification.
- [x] Require isolated `certification/<run>/` object namespace.
- [x] Require fixture provisioner to confirm exact object key.
- [x] Verify provider health status.
- [x] Retrieve fixture and independently verify SHA-256 and byte count.
- [x] Require first and repeated deletion confirmations with stable idempotency key.
- [x] Detect tampered fixture bytes.
- [x] Add contract probe, source verifier and release-preflight gate.
- [x] Update roadmap, phase tracker, gap register and runbook.
- [ ] Select and approve a real provider and its documented API.
- [ ] Implement its concrete adapter and secret-manager connector.
- [ ] Run this certification against provider sandbox credentials and endpoint.
- [ ] Verify live MFA/RBAC, DB audit persistence and browser operations.
