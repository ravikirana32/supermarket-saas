# GR-07 P188 — Approval validation runbook

## Validate source changes
1. Run `pnpm run p188:approval-audit`.
2. Run `pnpm run p188:test-approval-validators`. The regression harness refuses to run if a real `artifacts/p182-dependency-review-approval.json` already exists; it creates a clearly labelled temporary fixture and deletes it in a `finally` block.
3. Run `pnpm run verify:p188-approval-validators`.

## Owner dependency approval
For each `retain-with-rationale` decision, supply exactly one rationale for every affected workspace shown in `artifacts/p188-approval-evidence-audit.json`. Do not add unknown workspaces or omit any affected workspace. For `align`, select one spec currently listed in the inventory. All five decisions require evidence-based rationale, reviewer, timestamp and change reference. Validate with the P182 validator.

## Lockfile approval
After registry authorization and real lockfile generation, P180 evidence must list exactly the current five dependency drift groups, each with a meaningful decision. Provide a timezone-qualified ISO-8601 timestamp, exact lowercase lockfile SHA-256, and a credential-free HTTPS registry origin (origin only, no path/query/fragment). Complete actual security, lifecycle, license and rollback reviews before setting approval booleans.

Never use the test fixture as approval evidence. Never commit credentials. Installation/build gates remain separately enforced by P181/P183/P186.
