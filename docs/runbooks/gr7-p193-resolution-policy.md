# GR-07 P193 Resolution Policy Runbook

1. Review `artifacts/p193-dependency-resolution-policy.json`; it is a proposed policy, not an approved production control.
2. Obtain an actual lockfile only through the P190 owner-authorized generation gate.
3. Run `pnpm p193:resolution-policy-audit`.
4. Resolve all BLOCK findings: unresolved direct imports, missing required peers and incompatible peer versions.
5. Review findings: registry integrity omissions, duplicate resolved versions, unsupported semver ranges and packages not linked to declared dependency graph.
6. Check whether transitive-only packages are expected through dependency edges; do not add arbitrary allowlist exceptions without owner rationale.
7. Record an owner-approved policy version and exceptions through change control. Never modify generated audit output to suppress findings.
8. P193 does not authorize registry calls or installation. P181 remains a separate approval-gated step.
