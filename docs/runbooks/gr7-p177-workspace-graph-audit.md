# GR-07 P177 — Workspace Manifest & Dependency Graph Audit

## Run offline
From repository root:

```sh
node scripts/p177-workspace-graph-audit.mjs
node scripts/verify-p177-workspace-graph.mjs
```

The audit emits a JSON summary to stdout. It does not install dependencies or contact a registry.

## Review findings
- Resolve invalid JSON, missing/duplicate package names and workspace glob drift.
- Every internal `@supermarket/*` dependency must resolve to a workspace package and use the `workspace:` protocol.
- Resolve any dependency-cycle errors before attempting builds.
- Review warnings for remote Git/tarball or relative local dependency specs.
- Keep the root `packageManager` pinned to `pnpm@10.0.0`.

## Limits
A clean graph audit is not a lockfile, package vulnerability scan, build, typecheck, or runtime test. Use P175/P176 approval and lockfile gates before dependency resolution.
