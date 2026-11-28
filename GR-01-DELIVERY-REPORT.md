# GR-01 — Final Delivery Report

**Status:** Source implementation complete.
**Baseline:** P30 + RH-01 + RH-02 + RH-03 + all GR-01 increments.

## Delivered
- Refresh-token history, transactional rotation, replay detection and session revocation.
- Authenticated TOTP enrollment, AES-256-GCM encrypted seeds, hashed one-time recovery codes and MFA disable verification.
- MFA-required password login challenge, one-time persisted challenge consumption, MFA-assured session issuance and assurance retention during refresh.
- MFA step-up middleware on sensitive tenant, store and platform RBAC mutations, requiring verification within the previous 10 minutes. Enabling/disabling MFA revokes existing sessions; trusted-device bypass is intentionally not supported.
- Tenant role listing/creation, permission catalogue, tenant member role assignment, store member role assignment, platform role listing/creation and platform user role assignment. New tenant provisioning assigns tenant-owner to the explicitly supplied owner. Existing tenants use a one-time explicit bootstrap command; ownership is never inferred from membership creation order.
- Secure one-time superadmin bootstrap command with active-user validation, advisory lock, and refusal after initial platform role exists.
- Atomic PostgreSQL-backed distributed rate limiting across API instances, keyed by hashed client-IP and login/challenge identity, with stale bucket cleanup. Redis remains an optional future storage adapter.
- Durable security event table/writer, MFA/login security event coverage, platform security-event read API, and append-only triggers for security and platform audit events.
- Tenant-scoped session access revocation that preserves a user's other tenant sessions.
- Three forward-only SQL migrations (033–035), API contract source tests, docs, checklist and master gap history.

## Security boundaries
- No raw refresh tokens or recovery codes are stored. `TRUST_PROXY_HOPS` defaults to zero; configure only the exact trusted reverse-proxy hop count in production.
- MFA challenge JWTs expire after five minutes and are backed by one-time database challenge IDs.
- Permission checks use persisted role assignments; client-supplied role/permission claims are not trusted.
- Sensitive RBAC mutations require MFA assurance.
- Tenant selector headers are not proof of membership; membership and tenant-scoped revocation are checked under transaction-local RLS context.
- Bootstrap command requires a pre-created active identity user and does not create credentials.

## Deferred by user request
- PostgreSQL migration execution and rollback, Redis connectivity, semantic typecheck/build, API integration tests, cross-tenant RLS tests and browser/mobile E2E.
- Dependency lockfile generation and full CI execution.

## Not claimed
No live database, runtime, production security audit, external authenticator interoperability or E2E result is claimed.
