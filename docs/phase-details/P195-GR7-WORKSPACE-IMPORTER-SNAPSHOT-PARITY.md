# P195 — GR-07 Workspace Importer Coverage, Package Snapshot Parity & Review Closure

## Objective
Close the source-level checks around the six declared workspace package manifests and pnpm lockfile importer/snapshot parity, while preserving owner approval and execution gates.

## Delivered
- Explicitly inventories the six workspace manifests: root, API, superadmin, customer mobile, POS desktop and storefront.
- Checks every expected lockfile importer and flags unexpected importers.
- Compares dependencies, devDependencies and optionalDependencies from each manifest to the lockfile importer: missing entries, specifier drift, missing resolved versions and stale lock entries.
- Compares snapshot identities to package metadata identities, detects snapshots without package metadata, metadata without snapshots, duplicate package identities and multiple peer-context snapshot variants.
- Preserves peer-context variants instead of collapsing them into one version identity.
- Binds the review output to the exact lockfile SHA-256.

## Important interpretation
Package metadata without a snapshot is a REVIEW finding, not automatically a failure: package metadata may be retained without an active snapshot. Multiple snapshot peer contexts are reported for review, not incorrectly classified as duplicate package versions.

## Constraints
No real `pnpm-lock.yaml` is present. The live audit exits 2 with `REAL_PNPM_LOCKFILE_MISSING`. No lockfile was fabricated or fetched. No registry, installation, build, database or browser operation was run. Existing P190/P180/P181 approvals remain required.

## Acceptance
P195 contract tests 14/14 PASS and verifier 4/4 PASS. Live six-workspace importer/snapshot review remains blocked pending the real approved lockfile.
