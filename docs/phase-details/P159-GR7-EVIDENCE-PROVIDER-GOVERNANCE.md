# P159 — GR-07 Provider Approval, Activation Governance & Credential Lifecycle

Date: 2026-11-27

## Objective
Introduce a provider governance state machine that separates dossier submission, sandbox certification, independent security/operations approval, credential rotation and emergency revocation.

## Delivered
- Provider dossier submission reuses the P157 validation contract.
- Sandbox certification requires all eight P158 lifecycle checks to be positively recorded.
- Production approval requires two distinct authorized actors: one `platform_security` and one `platform_operations`.
- Rejected approvals terminate review; duplicate approvers and generic superadmin approvals are rejected.
- Credential rotation accepts only external `secret://` references, requires explicit confirmation and invalidates previous approvals.
- Revocation immediately moves governance state to `revoked`, clears approvals and keeps production disabled.
- Append-only in-process audit event sequence records governance transitions without raw credential values.
- Added contract probe, source verifier, package commands and release preflight checks.

## Critical architecture boundary
This phase supplies an in-memory reference state machine and source-level contract. It is not durable production governance: it does not add database persistence, transactional concurrency control, authenticated HTTP routes, Superadmin UI, external secret-manager rotation, or runtime activation. `productionEnabled` is always false. These are explicit follow-up acceptance requirements, not claimed as complete.

## Validation
See `P159-VERIFICATION-REPORT.md`. Tests use a synthetic certification summary and validate governance rules; they do not prove a real provider sandbox or database audit persistence.

## Gap accounting
No gap status promotion. Counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding). GAP-108 remains PARTIAL.
