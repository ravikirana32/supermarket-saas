# P194 — GR-07 Dependency Graph Reachability, Lockfile Consistency & Security Evidence Handoff

## Objective
Provide deterministic, read-only analysis of pnpm lockfile dependency reachability, orphan snapshots, unresolved workspace references and package metadata consistency. Define a hash-bound intake for external SBOM/advisory evidence without manufacturing findings or treating intake as a security clearance.

## Delivered
- Graph analyzer uses the P192 pnpm lockfile parser and traverses dependency and optional-dependency edges from every importer.
- Reports reachable/unreachable snapshots, unresolved importer/transitive references, duplicate resolution names and snapshot metadata omissions.
- Emits exact lockfile SHA-256 to bind the audit.
- Security evidence JSON Schema and template bind each supplied evidence file to its SHA-256 and require explicit advisory statuses.
- Confirmed advisory entries require advisory ID, package, version and source URL.
- Security validator explicitly returns `NOT_ASSESSED_BY_THIS_VALIDATOR`; it is an evidence-integrity check, not a vulnerability scanner.

## Safety and limitations
No pnpm-lock.yaml exists in the supplied baseline. The audit therefore reports `REAL_PNPM_LOCKFILE_MISSING` and exits 2 without generating or downloading one. No registry/network, package install, lifecycle script, build, database or browser operation is performed. No SBOM or advisory feed was supplied, so no security conclusion or vulnerability count is asserted.

## Acceptance
- P194 contract tests: 14/14.
- P194 verifier: 4/4.
- Cumulative P190–P193 regression and source verifiers: see delivery report.
- Actual six-workspace lockfile graph acceptance remains blocked until owner-approved lockfile evidence is supplied.
