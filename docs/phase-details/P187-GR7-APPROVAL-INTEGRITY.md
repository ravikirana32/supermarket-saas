# P187 — GR-07 Approval Evidence Integrity

## Objective
Verify the owner-facing dependency and lockfile approval templates remain aligned with the exact dependency inventory and that no approval state is inferred from a prepared template.

## Delivered
- P187 integrity audit binds the P182 template to both the inventory semantic digest and exact inventory file SHA-256.
- Checks that P182 and P180 templates cover exactly the five current dependency drift groups.
- Checks P180 package-manager pin and requires all security, lifecycle, license and rollback confirmations to remain false until actual owner review.
- Calls the existing P182 and P180 validators and reports the real approval state.
- Explicitly records that registry, lockfile generation, install and builds were not performed.

## Current result
`OWNER_APPROVAL_REQUIRED`, with zero template/inventory integrity errors. P182 and P180 validators are BLOCKED because actual approvals and a real lockfile are absent. Both templates remain pending and unapproved.

## Scope boundary
This phase validates evidence shape and provenance. It does not decide dependency versions, approve owner decisions, certify security/licenses/peer compatibility, or create the lockfile.
