# backend

Reserved for implementation in the relevant roadmap phase. This directory is intentionally scaffolded; no production functionality is claimed in P01.

### GR7-11 provider dispute recovery (P52)

- Configure `REFUND_DISPUTE_EVIDENCE_STORAGE_URL` and `REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN` for the HTTPS evidence storage gateway. The gateway must accept `POST /objects` with an `Idempotency-Key` and JSON containing tenant/dispute prefix, filename, MIME type, byte count, SHA-256 and base64 content. It must return `{ "objectKey": "refund-disputes/<disputeId>/...", "sha256": "...", "sizeBytes": 123 }`. Only PDF, JPEG and PNG files up to 640 KiB are accepted by the API; file signatures are checked before upload.
- Upload evidence with `POST /api/billing/refund-disputes/:disputeId/evidence/upload` using recent MFA and `billing.refund.dispute.evidence.upload`. The binary is not stored in PostgreSQL; only append-only metadata and an object key are stored. The storage gateway must enforce private access, encryption at rest, tenant prefix isolation, retention and deletion/legal-hold policy.
- Configure `REFUND_DISPUTE_POLLING_ADAPTERS_JSON` as a JSON map keyed by provider code, for example `{"stripe":{"baseUrl":"https://provider.example.com","apiToken":"..."}}`. Each adapter exposes `GET /disputes/{providerDisputeId}` and returns `eventId`, `status`, `occurredAt`, and optionally `providerReference`.
- Run `npm run billing:refund-dispute-provider-poll-worker` to poll active disputes. Set `REFUND_DISPUTE_PROVIDER_POLL_MS` (default 300000) and `REFUND_DISPUTE_PROVIDER_POLL_BATCH_SIZE` (default 50). Provider polling is disabled for providers without a configured adapter. Configure tokens as secrets; never commit them.
- Provider polling and storage are adapter contracts. Actual provider credentials, provider API compatibility, gateway behavior and delivery must be verified in each deployment before production use.
