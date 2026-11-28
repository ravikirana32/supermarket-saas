# GR-07 P182 — Dependency declaration review

1. Run `pnpm run p182:dependency-review` to regenerate the manifest inventory.
2. Review `artifacts/p182-dependency-review-inventory.json`. Current shared spec differences are `@types/react`, `@types/react-dom`, `react`, `typescript` and `vite`.
3. Copy `artifacts/p182-dependency-review-approval.template.json` to `artifacts/p182-dependency-review-approval.json`.
4. Assign a reviewer, ISO timestamp and change reference. For every drift, record an action and rationale:
   - `align`: select one of the currently declared specs; change manifests only through a separately reviewed change, then regenerate inventory and re-review.
   - `retain-with-rationale`: keep differing declarations and document why each workspace needs its range.
   - `defer`: records the decision but intentionally blocks installation until resolved.
5. Set `reviewStatus` to `approved` only when all five drift decisions are complete. The validator checks inventory hash and exact inventory artifact hash to detect stale review.
6. Run `pnpm run p182:validate-dependency-review`. A BLOCKED result means stop.
7. P181 frozen installation now invokes this validator automatically in addition to P180 lockfile approval. Do not bypass either gate.
8. After approved install, use the P181 build runner. Only actual build output can establish compile status.

The inventory is not a substitute for lockfile peer resolution, vulnerability/advisory review or license review. Do not add credentials to evidence.
