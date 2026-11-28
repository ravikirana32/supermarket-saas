# GR-07 P175 — Workspace Dependency Reproducibility

## 1. Audit workspace manifests
```bash
pnpm p175:manifest-audit
```
The audit is read-only. It reports workspace package count, duplicate package names, invalid manifests, package-manager declaration drift and lockfile presence. Exit 2 means lockfile is absent (BLOCKED), not manifest corruption.

## 2. Approve lockfile resolution
Before generating a lockfile:
- Confirm the dependency manifests are the intended release inputs.
- Confirm the approved npm registry and network policy.
- Review package licenses, security advisories, peer dependencies and transitive dependency policy.
- Use a clean working copy and preserve the generated resolver output for review.

## 3. Generate lockfile (explicitly gated)
Only after approval:
```bash
P175_LOCKFILE_GENERATION=1 pnpm p175:generate-lockfile
```
The generator invokes pinned Corepack pnpm 10.0.0 with `install --lockfile-only --ignore-scripts`. It does not execute lifecycle scripts or install package contents. It refuses to overwrite an existing lockfile.

Review the generated `pnpm-lock.yaml` and the full diff. Do not accept unresolved peer warnings or unexpected registry/version changes. Commit the reviewed lockfile as a release input.

## 4. Verify reproducibility
```bash
pnpm p175:manifest-audit
pnpm install --frozen-lockfile --ignore-scripts
```
The second command is only appropriate after the lockfile is reviewed and committed. Run full builds/tests in a clean environment after dependencies are installed.

## 5. Continue disposable runtime
Once frozen install passes, follow P173/P174 runbooks to provision disposable PostgreSQL/Redis, apply migrations and execute P168/P169 live tests. Never use production credentials or targets.
