# P211 — GR-07 Provider Gate Enforcement and Governance Automation

## Objective
Operationalize P210 controls at provider-operation boundaries and automate SLA escalation, delivery retry and expiry.

## Delivered design
- Provider authorization checks registry status and active emergency-disable state inside a tenant transaction.
- Emergency-disabled operations fail closed. An active break-glass grant overrides only its exact tenant/provider/action before expiry; every override appends ACCESS_ASSERTED evidence.
- Governed evidence-object wrapper checks authorization before PUT, HEAD and version-specific DELETE.
- Scheduled worker evaluates severity-based incident SLA clocks and idempotently queues escalation notices.
- Worker expires emergency controls and break-glass grants while retaining append-only history.
- Optional HTTPS webhook delivery uses bounded attempts, exponential retry, durable leases and persisted outcomes.
- Tenant advisory locks and SKIP LOCKED prevent concurrent worker duplication.

## Configuration
- P211_GOVERNANCE_WORKER_ENABLED=true (required)
- P211_GOVERNANCE_POLL_MS=30000 (5 seconds–5 minutes)
- P211_GOVERNANCE_TENANT_BATCH=25 (1–100)
- P211_ESCALATION_MAX_ATTEMPTS=8 (1–12)
- P211_ESCALATION_WEBHOOK_URL (optional HTTPS endpoint)
- P211_ESCALATION_WEBHOOK_TOKEN (optional bearer secret; never log)
- DATABASE_URL and optional DATABASE_SSL=true

Without a webhook URL, SLA evaluation and expiry continue but delivery remains pending. Do not claim notification delivery until a real endpoint succeeds and a receipt is persisted.

## Acceptance boundary
Static source contracts do not prove migration/RLS, provider consumer wiring, webhook delivery, scheduler restart/overlap or production security. Runtime acceptance remains mandatory.
