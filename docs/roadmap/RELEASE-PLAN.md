# Release Plan

## R1 – Retail pilot
Target after P19. One or more pilot stores can operate catalogue, purchasing, inventory, multi-counter POS, hardware and offline workflows.

## R2 – Ecommerce and mobile
Target after P24. Tenant storefronts and customer mobile shopping use shared catalogue, pricing, inventory and order rules.

## R3 – Marketplace
Target after P28. Store discovery, single-store checkout, multi-store parent/child orders and delivery.

## R4 – Commercial SaaS
Target after P30 and launch gates. Subscription billing, commissions, white-label, usage entitlements, enterprise administration and operational readiness.

## Launch gates
- Security review and tenant isolation tests.
- Payment provider certification and reconciliation.
- Hardware compatibility matrix.
- Backup/restore and disaster recovery exercise.
- Load and soak testing.
- Monitoring and incident runbooks.
- Privacy, GST, consumer and payment legal review.


## P230 — Final release gate
Production release is allowed only when the P230 evidence file proves all runtime checks PASS with immutable evidence references, critical/high open gaps are zero, all remaining gaps are reviewed, the dependency lockfile is approved and committed, application images have immutable SHA-256 provenance, staging and rollback drills pass, independent security review passes, and an approver other than the implementer approves production.

Current state: RELEASE_BLOCKED. Source/CI delivery is not equivalent to runtime acceptance. Do not deploy production until the strict P230 release gate passes and the protected production environment approval is satisfied.
