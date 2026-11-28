# P203 — GR-07 Provider, Identity & Evidence Lifecycle

## Delivered
- Identity claim mapping validates configured issuer, audience, subject, expiry, optional verified-email requirement and allow-listed role mapping. It returns a normalized actor only when all checks pass.
- Evidence lifecycle states: DRAFT, SUBMITTED, IN_REVIEW, APPROVED, REJECTED, REVOKED and SUPERSEDED.
- Explicit transition rules, required reasons, reviewer/approver role checks, submitter self-approval prevention, admin-only revocation and optional tenant-scope enforcement.
- Provider adapter conformance probe validates health capabilities, conditional immutable write, metadata digest/size parity, read-stream access and retention-aware tombstone.
- Operational acceptance report checks provider security capabilities, identity integration controls, lifecycle record quality and audit event completeness.
- Release readiness inherits P201 status and cannot be READY while P201 remains blocked.

## Current status
- Provider adapter: not configured; eight required capabilities are missing.
- Identity provider: not configured; six required controls are missing.
- Evidence lifecycle: zero real records, intentionally not fabricated.
- Audit events: zero real events.
- Operational and release readiness: BLOCKED.

## Integration boundary
The identity mapper consumes already-validated claims; it does not verify JWT signatures itself. Production must validate signatures, issuer/audience, expiry and key rotation using a trusted identity middleware before passing claims here. The provider conformance probe uses a test adapter in unit tests only; no real provider was connected or certified.
