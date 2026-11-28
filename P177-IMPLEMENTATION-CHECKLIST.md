# P177 Implementation Checklist

- [x] Verify P176 archive SHA-256 and CRC before extraction.
- [x] Inventory app/backend/package manifests.
- [x] Validate package JSON and package names.
- [x] Detect duplicate package names and package-manager drift.
- [x] Resolve internal workspace dependencies and enforce workspace protocol.
- [x] Detect dependency cycles.
- [x] Flag remote Git/tarball and relative local dependency specs for review.
- [x] Generate machine-readable audit evidence.
- [x] Add source contract verifier and package scripts.
- [x] Update roadmap, tracker, open-gaps register and runbooks.
- [ ] Generate and review real pnpm lockfile after explicit registry/network approval.
- [ ] Run frozen dependency install and workspace builds/typechecks.
- [ ] Execute disposable DB/API/browser acceptance when prerequisites are available.
