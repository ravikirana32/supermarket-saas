# P190 Implementation Checklist

- [x] Verify P189 archive checksum sidecar and ZIP CRC before extraction
- [x] Preserve all P189 cumulative paths
- [x] Add owner authorization template bound to dependency inventory and package manifests
- [x] Add explicit registry/network/overwrite/rollback authorization checks
- [x] Add opt-in lockfile-only generation gate with lifecycle scripts disabled
- [x] Refuse overwrite of an existing lockfile
- [x] Record generation hashes and keep generated lockfile pending P180 review
- [x] Add approval audit, contract tests, docs, runbook and verifier
- [ ] Obtain P182 owner dependency decisions
- [ ] Obtain P190 owner authorization and registry approval
- [ ] Generate and review real lockfile
- [ ] Complete P180 approval and P181 install/build
