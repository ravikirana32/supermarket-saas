# P174 — GR-07 Runtime Prerequisite Doctor & Acceptance Hardening

## Delivered
- Read-only P174 doctor checks Node.js, pnpm/Corepack, Docker Compose v2, psql, lockfile presence, dependency installation, ordered migration inventory, GR-07 migration files, exact P173 DB/API target, all five P169 sessions, local service ports and API liveness.
- Sanitized evidence is written with owner-only permissions. No environment values or tokens are emitted.
- Exact target constraints: PostgreSQL at localhost/127.0.0.1:55432, database `supermarket_p173_test`; API at localhost/127.0.0.1:8080.
- Missing prerequisites are BLOCKED, not FAIL. Source-contract violations are FAIL.
- No migration or database mutation is performed.

## Current execution result
This environment has Node.js 22.16.0, but Docker, Docker Compose, pnpm, psql and installed node_modules are absent. The P173 archive also has no pnpm lockfile. Runtime readiness is therefore BLOCKED; no live P168/P169 test is claimed.
