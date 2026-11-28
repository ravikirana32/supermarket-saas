# GR-07 P186 — Workspace build preflight

1. Run `pnpm run p186:build-preflight`.
2. Inspect `artifacts/p186-workspace-build-preflight.json`. It must report `READY_FOR_P181_BUILD_GATE` and zero blockers before any build execution.
3. Complete P182 dependency decisions in `artifacts/p182-dependency-review-approval.json`; validate with `pnpm run p182:validate-dependency-review`.
4. Obtain explicit registry authorization, then generate the real lockfile using the guarded P178 command. Do not use credentials in committed configuration.
5. Review the lockfile and complete P180 approval evidence against its exact SHA-256. Validate using the P180 validator.
6. Run P183 installation readiness. Only when all gates pass, run P181 frozen install with explicit opt-in and lifecycle scripts disabled.
7. Rerun P186. It verifies frozen-install evidence against the current lockfile and approval hash.
8. Only when P186 is READY, run the P181 workspace build gate with explicit opt-in. The configured matrix is API typecheck/build, Superadmin typecheck/build, Storefront build, POS Desktop build, Customer Mobile typecheck.
9. Review generated per-workspace results and remediate failures. Customer Mobile tenant configuration generation is not represented as a production app bundle.

P186 never approves dependencies or triggers network, install or build operations.
