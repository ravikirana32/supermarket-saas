# GR-07 P178 — Approved Lockfile Generation Runbook

## Offline checks
```sh
node scripts/p177-workspace-graph-audit.mjs
node scripts/p178-dependency-policy-audit.mjs
node scripts/verify-p178-dependencies.mjs
```

Review all shared dependency specification differences and package-specific engine/toolchain constraints. Do not automatically unify versions, especially across Expo/React Native and browser/desktop packages.

## Explicitly approved lockfile generation
Only after the project owner approves the registry and network access:

```sh
P178_LOCKFILE_GENERATION=1 \
P178_REGISTRY_APPROVED=1 \
P178_APPROVED_REGISTRY=https://registry.npmjs.org/ \
node scripts/p178-generate-approved-lockfile.mjs
```

The generator refuses an existing lockfile, validates workspace/dependency audits, checks pinned Corepack pnpm 10.0.0, runs lockfile-only resolution with lifecycle scripts disabled, and invokes the P176 lockfile audit.

## After generation
1. Review the complete lockfile diff and all registry origins.
2. Review exact versions, peer dependency warnings, integrity metadata, licenses, advisories and provenance.
3. Review P178 shared dependency specification differences.
4. Only after review, run the P176 frozen install gate with the same approved registry.
5. Keep lifecycle scripts disabled until native/build requirements are reviewed in an isolated environment.
6. Run workspace builds/typechecks and retain sanitized evidence.

Never store registry tokens or credentials in repository files, command logs or registry URLs.
