# P169 — GR-07 Authenticated API, MFA & RBAC Acceptance

P169 adds focused middleware unit tests and an opt-in live HTTP acceptance harness for the evidence-provider governance API.

## Implementation
- Unit tests exercise bearer authentication, invalid/revoked/expired sessions, inactive users, session-backed MFA recency and persisted permission checks.
- The tests explicitly verify that client-supplied role claims do not grant authorization.
- The HTTP harness validates 401 unauthenticated behavior, 403 persisted-permission denial, 200 authorized registry reads, 403 missing/expired MFA and 403 recent-MFA-without-permission behavior.
- HTTP execution requires explicit disposable-target flags and refuses production-like API hostnames.
- Tokens and response bodies are never printed.

## Scope boundary
P169 does not provision identities, mint tokens, migrate a database, perform provider certification or activate production. Live HTTP tests require the operator's disposable API and secure test-token injection. P168 database concurrency/audit tests and P165 Superadmin browser workflows remain separate acceptance requirements.
