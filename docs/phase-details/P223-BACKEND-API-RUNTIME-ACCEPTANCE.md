# P223 — Backend/API Runtime Acceptance

## Health endpoint contract
- GET /health/live reports process liveness and must not require PostgreSQL.
- GET /health/ready checks the configured Sequelize/PostgreSQL connection.
- Readiness returns HTTP 200 and a dependency status when healthy.
- Readiness returns HTTP 503 and sanitized dependency status when the database is unavailable.
- Raw connection errors, secrets, SQL and stack traces are never returned in readiness payloads.

## API route completeness
The route inventory compares Express router imports in server.ts with app.use registrations. It fails when a router is imported but not mounted or mounted without a matching import.

## Disposable HTTP smoke
The CI workflow creates a fresh PostgreSQL database, applies the repository migration chain, starts the actual API entrypoint, checks liveness and readiness over HTTP, then stops the process and emits its logs. Test-only credentials are scoped to the disposable service container.

## Acceptance status
Source and CI wiring are delivered. Runtime acceptance is pending a functioning GitHub Actions runner. Production remains disabled.
