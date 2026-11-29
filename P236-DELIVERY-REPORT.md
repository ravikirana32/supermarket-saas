# P236 Delivery Report — Workspace Dependency Manifest Integrity

**Baseline:** P235 cumulative main  
**Purpose:** Add deterministic, reviewable evidence for the workspace package manifest set while the repository's pnpm lockfile is absent.

## Delivered
- Added a dependency-free Node 22 audit of every workspace `package.json` outside generated/vendor directories.
- Validates the exact root pnpm pin (`pnpm@10.0.0`), unique workspace package names, dependency specifier safety and workspace-protocol dependency resolution.
- Emits a stable SHA-256 digest over sorted manifest paths and normalized manifest bytes.
- Reports lockfile presence, size and SHA-256 without fabricating or generating a lockfile.
- Added fixture-based tests for valid manifests, floating/URL dependencies, duplicate package names, unresolved workspace links, generated-directory exclusion and lockfile fingerprinting.

## Dependency limitation
The inspected P235 main branch has no committed `pnpm-lock.yaml`. Existing CI generates a lockfile candidate and uploads it, but that is not equivalent to a reviewed, committed lockfile. P236 does not invent dependency resolution data. Frozen-install reproducibility remains blocked until a network-enabled maintainer environment generates, reviews and commits the real pnpm 10 lockfile.

## Verification
Tests are authored but have not been executed in this environment. No dependency installation, semantic build or runtime test is claimed.

## Gap accounting
No historical gap is marked resolved by manifest auditing. GAP-228 remains OPEN until the generated lockfile is reviewed and committed and frozen installation succeeds.

**Exit:** source implementation delivered; execution pending; production readiness BLOCKED.  
**Next:** P237 — strengthen ordered migration inventory integrity and evidence contracts.
