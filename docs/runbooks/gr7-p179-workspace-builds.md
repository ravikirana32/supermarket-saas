# GR-07 P179 — Workspace Build Readiness & Build Runner

## Offline readiness checks
```sh
node scripts/p179-workspace-build-readiness.mjs
node scripts/verify-p179-build-readiness.mjs
```

The audit checks the five workspace targets:
- API: `typecheck`, `build`
- Superadmin: `typecheck`, `build`
- Storefront: `build`
- POS desktop: `build` (includes main/renderer TypeScript and preload copy)
- Customer mobile: `typecheck`

## Execute only after installation
First generate and human-review the real lockfile, run the P176 frozen-install gate, and confirm dependencies are installed. Then:

```sh
P179_BUILD_EXECUTION=1 node scripts/p179-run-workspace-builds.mjs
```

The runner refuses to proceed without the explicit flag and lockfile. It runs targets sequentially and stops after a failing command. Sanitized output tails and exit statuses are written to `artifacts/p179-workspace-build-results.json`.

The mobile `build:tenant` script is not treated as an app bundle. Native iOS/Android/EAS build and device validation remain separate. Build success does not establish database/API/browser acceptance.
