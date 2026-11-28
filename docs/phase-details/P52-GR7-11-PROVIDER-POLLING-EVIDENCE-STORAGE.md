# P52 — GR7-11 provider polling and evidence storage

P52 advances GAP-102 with a generic provider dispute polling worker and a secure evidence-storage gateway integration.

## Provider polling
- Configure a JSON map by provider code with HTTPS `baseUrl` and `apiToken`.
- Worker polls active disputes and expects `GET /disputes/{providerDisputeId}` to return `eventId`, `status`, `occurredAt`, and optional `providerReference`.
- Snapshots pass through the existing tenant-scoped synchronization service; provider event IDs retain replay protection and dispute state-machine checks.
- Unconfigured providers are skipped. Failed polls are logged and retried on the next cycle.

## Evidence upload
- Authenticated API: `POST /billing/refund-disputes/:disputeId/evidence/upload`.
- Requires recent MFA and `billing.refund.dispute.evidence.upload`.
- Accepts PDF/JPEG/PNG, at most 640 KiB, with content signature validation.
- Computes SHA-256 and sends bytes to an HTTPS storage gateway using a stable idempotency key.
- Database stores append-only metadata and the storage object key under tenant RLS; bytes are not stored in PostgreSQL.

## Deployment requirements
The storage gateway must support the documented POST `/objects` contract and enforce private object access, encryption, tenant prefix isolation, retention and legal hold. Provider adapters require provider-specific API compatibility testing and secret management.

## Acceptance boundary
Source implementation is delivered. No PostgreSQL, RLS, object-storage, live provider or E2E runtime test is claimed. GAP-102 remains PARTIAL pending those checks and provider-native evidence submission.
