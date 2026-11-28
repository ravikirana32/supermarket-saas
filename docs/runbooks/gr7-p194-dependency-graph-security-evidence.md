# GR-07 P194 Runbook

1. Obtain owner approval using the existing P190 authorization and P180/P182 review records. Do not bypass those gates.
2. Generate or supply the real pnpm v9 lockfile only through the approved P190 workflow. Preserve generation receipt, exact lockfile SHA-256 and disabled lifecycle scripts.
3. Place `pnpm-lock.yaml` at repository root, then run `pnpm run p194:dependency-graph-audit`.
4. Review `artifacts/p194-dependency-graph-audit.json`. Resolve BLOCK findings before install/build; investigate REVIEW findings, especially orphan snapshots and unresolved transitive edges.
5. Generate SBOM and obtain advisory evidence from the organization-approved security source. Copy the template to `artifacts/p194-security-evidence.json`; replace all placeholders and hash each evidence file exactly.
6. Re-run the audit. `EVIDENCE_INTAKE_VALIDATION_PASS` means only that supplied evidence files match their hashes and schema-level fields. It is not a vulnerability scan or security clearance.
7. Record human reviewer, date, disposition, exception expiry and remediation owner in the approval record. Never set `CONFIRMED` without source-backed advisory details.
8. Do not run installs, builds or production activation until all existing approvals and release gates are satisfied.
