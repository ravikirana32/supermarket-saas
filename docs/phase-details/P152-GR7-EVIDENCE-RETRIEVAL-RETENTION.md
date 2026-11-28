# P152 — GR-07 Evidence Retrieval Verification and Governed Retention

## Objective
Extend P150/P151 evidence governance with independently verified retrieval, configurable retention policy records, and two-person deletion approval without inventing provider APIs or statutory retention periods.

## Delivered
- Added migration 122 with append-only retrieval-verification runs, retention policy configuration records, deletion requests and immutable deletion events.
- Added provider-neutral retrieval contract. It accepts an explicitly supplied provider adapter, fetches bytes through that adapter, independently calculates SHA-256 and compares digest and byte count with stored metadata.
- Distinguishes `verified`, `missing`, `mismatch`, `unavailable` and `not_configured`.
- Retention evaluation blocks active legal holds, unexpired retention and missing approval.
- Deletion requires requester plus two distinct approvers, a cleared legal hold and expired retention.
- Provider deletion is idempotency-keyed. Missing provider delete support returns `awaiting_provider`; it never claims that the object was deleted.
- No default statutory retention period is imposed. An authorized operator must configure an approved policy.

## Provider integration boundary
The P150 gateway source contract documents upload only (`POST /objects`). It does not document a retrieval or delete endpoint. P152 therefore does not invent `GET`/`DELETE` URLs, credentials, response shapes or provider guarantees. Production retrieval/deletion remains unconfigured until the storage provider publishes and approves its API contract and an adapter is wired to it.

## Safety and audit
- Evidence records are never physically deleted by this migration.
- Verification attempts and deletion events are append-only.
- Deletion request state records approval/rejection/provider outcome; the object is considered deleted only after provider confirmation.
- Legal hold takes precedence over retention expiry.
- No gap status is promoted on contract/source tests alone.
