# P193 — GR-07 Dependency Resolution Policy, Peer Compatibility & Integrity Evidence

## Objective
Introduce a deterministic, offline policy audit for a future approved pnpm lockfile. The policy distinguishes hard blockers from review findings and does not silently normalize dependency declarations.

## Delivered
- Proposed owner-review-pending policy baseline for lockfile v9 and pnpm 10.0.0.
- Peer dependency checks against resolved package inventory, including missing, incompatible and unsupported semver ranges.
- Registry package integrity metadata checks with protocol exemptions for workspace/link/file/git references.
- Multiple resolved version detection and a direct-versus-transitive package inventory.
- Direct dependency importer resolution checks.
- 12 fixture-based contract tests and source verifier.

## Current result
`BLOCKED`: no real `pnpm-lock.yaml` exists. The proposed policy is not owner-approved. Therefore no real peer compatibility, integrity or transitive dependency conclusions are claimed.

## Policy semantics
- Missing direct resolution and incompatible/missing required peer are blockers.
- Missing registry integrity, duplicate versions and unsupported ranges are review findings.
- Transitive-only dependencies are inventoried rather than automatically rejected; dependency graph completeness requires a real lockfile and review.
- The policy artifact is explicitly pending owner approval.

## Safety
No registry access, lockfile generation, installation, build, database or browser operation was performed.
