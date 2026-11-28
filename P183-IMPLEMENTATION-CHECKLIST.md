# P183 Implementation Checklist

- [x] Verify P182 archive SHA-256 and ZIP CRC before extraction
- [x] Preserve P182 cumulative tree
- [x] Add offline readiness audit
- [x] Check lockfile, P180 approval, P182 approval and install evidence
- [x] Bind successful install evidence to current lockfile hash
- [x] Harden P182 decision validation against duplicate and malformed entries
- [x] Require per-workspace rationale for retained dependency differences
- [x] Add source verifier, runbook and phase detail
- [x] Update package scripts, roadmap, tracker, gap register and checksum manifests
- [ ] Complete owner-approved dependency decisions
- [ ] Generate and approve actual lockfile
- [ ] Run frozen installation
- [ ] Execute workspace builds/typechecks and remediate failures
- [ ] Runtime/database/browser acceptance
