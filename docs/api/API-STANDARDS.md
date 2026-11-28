# API Standards
**Version:** 1.0

- Base path `/api/v1`.
- REST/JSON for commands and queries; Socket.IO for supported real-time updates.
- OpenAPI is the contract source.
- Validate requests with shared Zod schemas.
- Require authenticated actor, tenant scope and resource scope.
- Never trust tenant_id/store_id supplied by the client without authorization checks.
- Use idempotency keys for sale, order, payment, refund and sync commands.
- Use cursor pagination for large event/transaction lists.
- Standard response envelope and stable machine-readable error codes.
- Include request/correlation IDs.
- Version webhooks, sign payloads and retry with backoff.
- Rate-limit authentication and public discovery endpoints.
- Avoid exposing internal database errors or secrets.
