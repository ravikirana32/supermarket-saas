# GR-07 P176 — Approved Lockfile & Frozen Install Runbook

1. Confirm dependency changes and the approved HTTPS registry with the project owner.
2. Set `P176_REGISTRY_APPROVED=1` and `P176_APPROVED_REGISTRY` to the approved registry origin. Do not place credentials in the registry URL or repository.
3. Generate a missing lockfile only with the explicit P175 lockfile-generation gate.
4. Run `node scripts/p176-lockfile-audit.mjs --registry https://registry.example/` using the actual approved origin.
5. Review package versions, peer dependencies, integrity values, licenses, advisories, provenance and any registry redirects.
6. Run `P176_REGISTRY_APPROVED=1 P176_APPROVED_REGISTRY=https://... node scripts/p176-frozen-install.mjs`.
7. Because lifecycle scripts are disabled, separately review and execute only required build steps in an isolated environment.
8. Preserve sanitized logs and lockfile SHA-256. Never commit tokens, `.npmrc` auth values, environment dumps or raw credential-bearing URLs.
9. Proceed to workspace build/typecheck, disposable DB, migration and authenticated API/browser acceptance only after their own safety gates pass.
