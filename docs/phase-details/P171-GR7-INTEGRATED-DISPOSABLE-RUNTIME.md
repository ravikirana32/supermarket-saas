# P171 — GR-07 Integrated Disposable Runtime Acceptance

## Objective
Provide one safe, opt-in command that coordinates the existing P168 PostgreSQL governance integration suite and P169 authenticated API acceptance, after validating the disposable database target and API liveness.

## Delivered
- Added pure target-safety helpers for PostgreSQL URL and API origin validation.
- Database name must contain a delimited `test`, `tests`, `integration`, `sandbox` or `ci` token and must not contain production-like terms.
- Database host is restricted to local/test service names; arbitrary public hosts are rejected.
- API origin must be origin-only HTTP(S), without credentials, path, query or fragment, and use a local/test host.
- Added P171 runner requiring explicit `P171_RUNTIME_ACCEPTANCE=1` and `P171_RUNTIME_TARGET=disposable`.
- Runner checks `/health/live` before starting integration suites.
- Runner coordinates P168 PostgreSQL integration, P169 authentication/MFA unit tests and P169 authenticated HTTP checks.
- Sanitized evidence records timestamps, test labels, status and HTTP status only; file permissions are owner-only (`0600`).
- No migrations are applied by P171 and production provider activation remains false.

## Run safely
See `docs/runbooks/gr7-p171-integrated-runtime-acceptance.md`. Runtime requires pnpm/dependencies, a migrated disposable PostgreSQL database, a running local/test API and five test tokens issued through the supported auth flow.

## Verification boundary
The P171 source verifier and target-safety unit tests can run without infrastructure. The integrated runner's default behavior is a no-network SKIP. A successful source test does not imply that PostgreSQL, API or browser runtime tests passed.
