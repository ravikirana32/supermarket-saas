# GR-07 P196 Dependency Decisions and Approvals Runbook

1. Review the P182 inventory and each declaration in the six package manifests. Do not infer an approved version from the most common specifier.
2. For each `artifacts/p196-dependency-decision-ledger.json` row, the owner records the chosen specifier and version, reason, named owner, change reference, ISO-8601 decision time and review date. Mark `APPROVED` only after the organization's required review.
3. Recompute ledger bindings after any package manifest or P182 inventory change. A stale hash blocks approval use.
4. Add exceptions only when necessary. Each exception must identify package, narrow scope, justification, owner, change reference, creation time, expiry and status; approved exceptions additionally require approver and approval timestamp. Expired exceptions fail validation.
5. Add approval-chain entries in sequence. Each entry binds to exact decision-ledger, inventory and manifest hashes and references the preceding entry hash. Hash integrity is tamper evidence only; use organizational identity/signature controls for reviewer authentication and non-repudiation.
6. Run `pnpm run p196:decision-ledger-audit` and review `artifacts/p196-decision-ledger-audit.json`. A pending/blocked result is expected until real owner evidence exists.
7. Only after P182/P180/P190/P181 prerequisites are met may the separately authorized lockfile workflow be considered. P196 does not enable network, lockfile generation, installation or builds.
