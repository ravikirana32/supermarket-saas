# P267 — Commerce Chargebacks and Dispute Case Management

## Delivered
- Added tenant-scoped commerce dispute cases linked to a settled/refunded order payment, order, customer and store.
- Added signed provider dispute webhook using the existing HMAC verification contract. The webhook maps provider statuses (needs response, under review, won, lost, closed), validates payment provider reference, dispute amount and currency, and stores provider event IDs/payload hashes for idempotent replay.
- Provider status regression is rejected; duplicate events with the same identity and payload are replay-safe.
- Store managers can list and inspect disputes, attach evidence references and transition eligible cases to evidence-submitted or closed. Provider alone determines won/lost.
- Evidence requires an HTTPS reference, title, note and SHA-256 content hash, and is blocked after the evidence deadline or terminal dispute outcome.
- Evidence and final operator transitions require recent MFA and store order-management permission.
- Added authenticated and verified-guest customer dispute status reads and mobile order-detail display.
- Added superadmin/store dispute operations panel, migration/rollback, contract tests, CI wiring and documentation.

## Important boundaries
- Evidence files are referenced by HTTPS URI and content hash; this phase does not upload, store or independently verify external file bytes.
- Provider callback status is authoritative for dispute outcome. Store operators cannot mark a dispute won or lost.
- This dispute workflow does not automatically reverse sales, payments or refunds. Chargeback financial accounting, evidence file storage/retention, provider status polling and external PSP sandbox acceptance remain.
- Migration, RLS, webhook signature, provider sandbox, store permission, MFA, superadmin/browser/mobile E2E are not executed here.

## Provider webhook
POST /api/commerce/payment-adapter/disputes/webhook

The provider signs the raw JSON body with HMAC-SHA256 using REFUND_DISPUTE_WEBHOOK_SECRET and sends the hex signature in x-dispute-signature. Payload must include tenantId, providerCode, providerDisputeId, providerEventId, providerPaymentReference, amountMinor, currencyCode, reasonCode, status, occurredAt and optional evidenceDueAt.
