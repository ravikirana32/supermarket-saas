# P176 — GR-07 Approved Lockfile Resolution & Clean Installation

**Status:** governance and safe execution tooling delivered; registry resolution and installation BLOCKED pending explicit owner approval and a lockfile.

## Scope delivered
- Added a lockfile audit that checks the pinned pnpm 10 lockfile format, importer section, registry URL origin, HTTPS-only URLs, credential leakage indicators, and records the lockfile SHA-256.
- Added a frozen-install runner requiring `P176_REGISTRY_APPROVED=1` and a credential-free HTTPS `P176_APPROVED_REGISTRY` origin.
- The runner audits before installing, verifies Corepack pnpm 10.0.0, uses `--frozen-lockfile`, disables lifecycle scripts, and pins the registry for the command.
- Added source contract verification and root package scripts.

## Safety boundaries
- No registry/network access was attempted in this phase.
- No `pnpm-lock.yaml` was fabricated or generated.
- No package installation, lifecycle script, build, database migration, Docker provisioning, API acceptance or browser acceptance was run.
- The lockfile audit is a structural/source gate, not a vulnerability scan or substitute for human review of package versions, peer dependency decisions, licenses, provenance and advisories.
- `--ignore-scripts` deliberately avoids dependency lifecycle execution; packages requiring native postinstall/build steps may need a separately reviewed, isolated build step after installation.

## Execution after approval
1. Review manifest changes and registry policy.
2. Owner explicitly approves the registry/network and sets `P176_REGISTRY_APPROVED=1` plus `P176_APPROVED_REGISTRY=https://...`.
3. Generate the lockfile using the existing P175 opt-in generator.
4. Audit it with `pnpm p176:lockfile-audit -- --registry https://...` (or the equivalent node script invocation).
5. Human-review all resolved packages, peer warnings, integrity metadata and registry origins.
6. Run `pnpm p176:frozen-install`.
7. Run workspace builds/typechecks and then P173 disposable DB + P168/P169/P170 acceptance where the required tools and test fixtures are available.

## Verification
- P176 source verifier: 12 checks (recorded in delivery report).
- Runtime execution remains BLOCKED by missing pnpm CLI/lockfile, Docker/Compose, psql, dependencies, DB/API target and auth sessions.
- No gap statuses are promoted; carry-forward register remains 194 IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED (163 outstanding).
