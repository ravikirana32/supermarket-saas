# GR-07 P184 — Dependency closure and lockfile approval

1. Run `pnpm run p184:dependency-closure` to verify the P182 inventory still matches all current source package manifests.
2. Review `artifacts/p184-dependency-closure-audit.json`. It must report `CURRENT`; regenerate P182 inventory if any declaration is stale.
3. Complete `artifacts/p182-dependency-review-approval.json` using the P182 template. All five drifts need a non-deferred action and rationale. Retained differences require workspace-level rationale.
4. Run `pnpm run p182:validate-dependency-review`. Do not proceed unless it reports PASS.
5. Only after explicit owner registry approval, use the existing P178 lockfile generator. It now independently invokes the P182 validator and refuses lockfile generation if review approval is absent.
6. Review the generated lockfile and P178 structural audit; complete P180 lockfile approval evidence against the exact lockfile SHA-256.
7. Run P183 readiness, then P181 frozen install. Builds remain gated on successful install evidence.
8. Do not place credentials in committed files or evidence. Never mark security, license, peer compatibility or build success based on declaration-level review.
