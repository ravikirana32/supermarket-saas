# P178 Implementation Checklist

- [x] Verify P177 cumulative archive checksum and CRC before extraction.
- [x] Inventory dependency declarations across six manifests.
- [x] Report shared dependency specification differences.
- [x] Distinguish exact and ranged dependency declarations.
- [x] Add two-flag explicit registry/network approval gate.
- [x] Require credential-free HTTPS registry origin.
- [x] Refuse to overwrite an existing lockfile.
- [x] Run workspace graph and dependency policy audits before generation.
- [x] Use pinned Corepack pnpm 10.0.0 and lockfile-only resolution with lifecycle scripts disabled.
- [x] Audit generated lockfile and record SHA-256 evidence.
- [x] Add source verifier, package scripts, reports, runbook and roadmap updates.
- [ ] Obtain owner approval and generate the actual lockfile.
- [ ] Human-review resolved packages, peer dependencies, integrity, license, advisory and provenance metadata.
- [ ] Run frozen install and workspace builds/typechecks.
- [ ] Run disposable DB/API/browser acceptance when prerequisites are available.
