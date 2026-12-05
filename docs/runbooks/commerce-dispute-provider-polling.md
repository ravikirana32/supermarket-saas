# Commerce dispute provider polling runbook

## Purpose

The scheduled commerce dispute provider poller reconciles open provider disputes into the canonical tenant-scoped dispute event flow. It uses the existing provider-read governance boundary and `syncCommerceOrderDisputeWebhook`; it does not bypass webhook identity, status-transition, idempotency, finance-posting or tenant-isolation controls.

## Configuration

Set `REFUND_DISPUTE_POLLING_ADAPTERS_JSON` as a JSON object keyed by the governed lowercase provider code. Each adapter requires:

- `baseUrl`: HTTPS URL; embedded username/password, query string and fragment are rejected. A path prefix is preserved when constructing the dispute endpoint.
- `apiToken`: non-empty, unpadded string, at most 4,096 characters, with no CR/LF characters. Store it in the deployment secret manager; never commit real credentials or include them in support logs.

Example shape only (replace placeholders through the secret manager):

```json
{
  "provider_code": {
    "baseUrl": "https://api.example.invalid/v1/",
    "apiToken": "<secret-managed-token>"
  }
}
```

Optional worker settings:

| Variable | Default | Accepted range |
|---|---:|---:|
| `COMMERCE_DISPUTE_PROVIDER_POLL_MS` | 300000 ms | 30000–3600000 ms |
| `COMMERCE_DISPUTE_PROVIDER_POLL_BATCH_SIZE` | 30 | 1–100 |
| `COMMERCE_DISPUTE_PROVIDER_POLL_LEASE_MS` | 60000 ms | 15000–300000 ms |
| `COMMERCE_DISPUTE_PROVIDER_REQUEST_TIMEOUT_MS` | 10000 ms | 1000–30000 ms |

## Execution

From `backend/api`, the package command is `npm run billing:refund-dispute-provider-poll-worker`. Append `-- --once` for a single bounded polling cycle. Run only after the P616 schema migration is applied and the provider adapter is configured.

The poller claims eligible disputes with tenant-scoped transactions and expiring lease tokens. Provider reads reject redirects, use the governed operation executor, enforce a request timeout and cap response bodies at 64 KiB while streaming. Responses must be JSON objects with valid event IDs, explicit-offset timestamps, supported status values and matching optional financial/dispute identity fields. Provider dispute endpoints are resolved relative to the configured adapter base path.

## Failure and recovery

- Provider read or snapshot validation failures are recorded against the claimed dispute and scheduled with capped exponential backoff plus jitter.
- Tenant-level claim failures are isolated so later tenants can still be processed.
- A successful provider read is synchronized through the canonical dispute webhook service; event idempotency and stale-event rules remain authoritative.
- Chargeback posting is handled by its durable outbox and existing finance reconciliation flow. Do not manually edit dispute rows or clear lease tokens to force progress.
- Review provider configuration, timeout, poll error and lease expiry before changing retry behavior. Do not replay a provider event with a changed event ID or fabricate a provider status.

## Local acceptance checklist (owner-deferred)

- Apply and roll back the P616 migration in a disposable PostgreSQL database.
- Run the aggregate source contract suite: `npm run test:commerce-dispute-poll-contracts`.
- Run API typecheck/build and focused dispute/chargeback integration tests.
- Verify tenant RLS, concurrent worker claims, lease expiry/fencing, provider timeout, redirect rejection, streamed body cap, malformed UTF-8/JSON, timestamp edge cases and duplicate-event replay.
- Verify each configured provider's real response media type, timestamp formats, event ID constraints and optional amount/currency formats in its sandbox.
- Confirm operational logs contain no bearer tokens or sensitive provider response bodies before production enablement.

Source contracts and runbook documentation are authored but have not been executed or production-certified. PostgreSQL/RLS, provider sandbox, local build/test and browser acceptance remain owner-deferred.
