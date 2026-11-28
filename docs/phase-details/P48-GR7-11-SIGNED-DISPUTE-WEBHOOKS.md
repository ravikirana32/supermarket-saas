# P48 — GR7-11 signed provider dispute webhook ingestion

## Endpoint

`POST /api/billing/provider-disputes/webhook`

This is a provider-to-platform endpoint and is intentionally mounted before authenticated billing routers. It is rate-limited and requires `x-dispute-signature` containing either a lowercase/uppercase hex SHA-256 HMAC or `sha256=<hex>`.

## Signature

The signature is HMAC-SHA256 over the exact raw HTTP request bytes, using `REFUND_DISPUTE_WEBHOOK_SECRET` (minimum 32 characters). Comparison is constant-time. Missing configuration returns 503; missing/invalid signature returns 401. The standard Express JSON middleware captures the raw bytes before parsing.

## Signed body

```json
{
  "tenantId": "<tenant UUID>",
  "providerCode": "provider-key",
  "providerDisputeId": "provider-dispute-reference",
  "eventId": "provider-event-reference",
  "status": "needs_response | under_review | won | lost | closed",
  "occurredAt": "2026-11-25T12:00:00.000Z"
}
```

Tenant and provider dispute identity must resolve to one existing `billing.refund_disputes` row. The update passes through the existing state transition graph. A new event is appended to the dispute timeline with a SHA-256 hash of the exact signed body.

## Replay rules

A repeat provider event ID is accepted as an exact replay only when dispute identity, provider status, occurrence timestamp, provider dispute reference and payload hash all match. Reuse of an event ID with changed content fails closed. The unique tenant/provider event index remains the final concurrency guard.

## Configuration

Set a dedicated `REFUND_DISPUTE_WEBHOOK_SECRET` in the API environment. Do not reuse payment or email webhook secrets. The provider must sign the exact body bytes; JSON reserialization between signing and delivery invalidates the signature.

## Scope and acceptance boundary

P48 adds authenticated webhook ingestion and stronger replay identity. It does not add provider API polling, native SDK-specific provider clients, binary evidence storage, provider evidence submission or deadline notification delivery. Migration 065 has not been executed against PostgreSQL in this delivery. Full semantic typecheck, Vitest, RLS, rollback, concurrency and API/E2E acceptance remain pending. GAP-102 remains PARTIAL.
