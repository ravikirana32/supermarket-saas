# GR-07 P173 — Disposable Runtime Setup

## Isolation guarantees
- Dedicated Compose project: `supermarket-p173-disposable`.
- PostgreSQL 16/PostGIS: `127.0.0.1:55432`, database `supermarket_p173_test`.
- Redis: `127.0.0.1:56379`.
- Dedicated named volume: `supermarket_p173_disposable_postgres_data`.
- No bind mount of the normal database volume and no production endpoint.
- No default password; inject a unique disposable password.

## 1. Start the disposable dependencies
Use a terminal in the repository root. Create a unique password of at least 24 characters and inject it through your shell secret manager/environment (do not commit it or paste it into logs).

```bash
export P173_DISPOSABLE_ENV=1
export P173_POSTGRES_PASSWORD='USE_A_UNIQUE_RANDOM_24_PLUS_CHARACTER_VALUE'
node scripts/p173-disposable-environment.mjs start
```

Check status:
```bash
node scripts/p173-disposable-environment.mjs status
```

Stop services but retain the disposable volume:
```bash
node scripts/p173-disposable-environment.mjs stop
```

## 2. Install dependencies
Use the package manager/version declared by the repository and install dependencies in the project root. The archive does not include `node_modules`; no lockfile is currently included, so review package-manager resolution before accepting dependency updates.

## 3. Apply migrations to the disposable database only
Inject:
```bash
export DATABASE_URL='postgresql://supermarket_p173:YOUR_URL_ENCODED_PASSWORD@localhost:55432/supermarket_p173_test'
```
Confirm the URL points exactly to localhost port 55432 and database `supermarket_p173_test`, then run:
```bash
pnpm db:migrate
```
This step writes schema only to the isolated P173 database. Never point it at any shared, staging or production database.

## 4. Start API
Set API configuration using the disposable DATABASE_URL and unique random JWT secrets. Keep production provider adapters and production activation disabled. Start in a separate terminal:
```bash
pnpm api:dev
```
Confirm `http://localhost:8080/health/live` returns HTTP 200.

## 5. Run readiness and integrated acceptance
```bash
export P172_READINESS_AUDIT=1
export P172_RUNTIME_TARGET=disposable
export P171_API_ORIGIN='http://localhost:8080'
pnpm audit:p172-runtime-readiness
```
Then run:
```bash
export P173_LIVE_ACCEPTANCE=1
export P173_RUNTIME_TARGET=disposable
pnpm p173:live-acceptance
```
The live runner checks API liveness, then invokes P172 readiness and P171's P168/P169 integration suites. Set the P168/P169 test-session tokens required by the P171 runbook through a secret manager/environment. No token values are written to evidence.

## 6. Evidence and cleanup
Evidence: `artifacts/p173-live-acceptance-evidence.json` (mode 0600). A BLOCKED or FAIL result is not a pass and must not close gaps. Production activation remains false.

Do not remove the dedicated volume until test evidence has been retained and the environment owner explicitly approves disposal. The provisioner intentionally has no automatic volume-destroy action.
