# GR-07 P174 — Runtime Doctor Runbook

Run from the repository root.

## 1. Read-only doctor
```bash
export P174_RUNTIME_DOCTOR=1
pnpm p174:doctor
```
The doctor does not apply migrations, install dependencies, start services or write to a database. It checks prerequisites and writes sanitized evidence to `artifacts/p174-runtime-doctor-evidence.json`.

## 2. Resolve prerequisites
- Install Node.js 22+.
- Enable the repository-declared pnpm version (`pnpm@10.0.0`) through Corepack or your approved package-manager installation process.
- Resolve the missing `pnpm-lock.yaml` with the project owner before treating dependency installation as reproducible. Do not silently generate/commit a lockfile as part of runtime acceptance.
- Install Docker Engine/Desktop with Compose v2.
- Install PostgreSQL client tools (`psql`).
- Install workspace dependencies using the approved lockfile and review dependency changes.

## 3. Start P173 disposable services
Follow `docs/runbooks/gr7-p173-disposable-environment.md`. The P173 PostgreSQL and Redis ports are loopback-only and use a dedicated volume.

## 4. Configure only disposable targets
- `DATABASE_URL` must target `localhost:55432/supermarket_p173_test`.
- `P171_API_ORIGIN` must be `http://localhost:8080`.
- Provide the five P169 test-session tokens through a secret manager or shell environment. Never commit or print token values.

Run the doctor again. Resolve all BLOCKED prerequisites before starting acceptance.

## 5. Run acceptance
Only after the doctor is READY, run P172 readiness, then P173/P171 integrated acceptance using the P173 and P171 runbooks. A BLOCKED result is not a test pass. Do not use production credentials, databases or API endpoints.
