# P153 — GR-07 Evidence Lifecycle API and Superadmin Operations

## Delivered
- Added a read-only lifecycle inventory endpoint exposing evidence metadata, latest retention date, legal-hold state, latest retrieval verification, and deletion request status.
- Added retention policy configuration with bounded retention days and required operator rationale; no statutory default is assumed.
- Added MFA/permission-protected retrieval verification request endpoint. Because no approved provider read adapter is present, it writes an immutable `not_configured` verification attempt and explicitly returns `verified:false`.
- Added deletion request endpoint gated by expired retention and absence of legal hold.
- Added two distinct approvals. The requester cannot approve; the second approver must differ from requester and first approver.
- Added execution endpoint. After approvals and a fresh hold/retention check, it records `awaiting_provider` because provider delete is not configured; it does not delete an object or claim deletion.
- Added Superadmin Evidence Lifecycle tab for policy setup, evidence review, verification requests, legal-hold apply/release, deletion requests, approvals and explicit deferred execution.
- Fixed hold/retention projection so latest legal-hold event and latest retention date are resolved independently.

## Security and provider boundary
- Mutations require recent MFA and `platform.notifications.delivery.manage`.
- Reads require `platform.notifications.delivery.read`.
- Provider read/delete operations remain unavailable until an approved provider adapter contract is supplied and wired.
- No evidence object is physically deleted. No `verified` result is emitted without actual provider bytes.
- The UI explicitly displays provider capabilities as not configured.

## Validation boundary
Source contracts and TS/TSX syntax checks are run in this phase. PostgreSQL, live MFA/RBAC, provider, and browser acceptance remain pending.

## Follow-on
P154 defines provider integration readiness. It does not register a live provider or enable object retrieval/deletion.
