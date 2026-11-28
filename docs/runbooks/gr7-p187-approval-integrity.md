# GR-07 P187 — Approval evidence integrity runbook

1. Run `pnpm run p187:approval-integrity`.
2. Review `artifacts/p187-approval-evidence-integrity.json`. Resolve any `errors` before asking an owner to review.
3. The P182 template must match both the semantic inventory digest and exact inventory file digest. If package manifests or inventory change, regenerate the inventory and refresh the template through the controlled review workflow.
4. An authorized owner completes all five P182 decisions with a reviewer, ISO-8601 timestamp, change reference and evidence-based rationale. Use `align` with a currently declared spec or `retain-with-rationale` with rationale for every affected workspace. Then run the P182 validator.
5. Only after registry authorization, run the guarded P178 lockfile generator. It requires P182 PASS and a credential-free HTTPS registry origin.
6. Review the generated lockfile. Complete P180 evidence with the exact lockfile hash and actual security, lifecycle, license and rollback review. Run the P180 validator.
7. Run P183/P186 readiness; only then execute P181 frozen install and workspace build gates with explicit opt-in.
8. Do not set approval flags, reviewer identity, timestamps or hashes without actual human review. Never commit credentials.
