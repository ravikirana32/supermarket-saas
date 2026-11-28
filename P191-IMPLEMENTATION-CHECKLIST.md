# P191 Implementation Checklist

- [x] Verify P190 archive checksum and ZIP CRC before extraction.
- [x] Generate dependency impact matrix from current P182 inventory.
- [x] Validate lockfile/receipt/authorization/manifest/approval evidence chain.
- [x] Enforce fail-closed behavior for missing or stale evidence.
- [x] Document backup, replacement and rollback safeguards.
- [x] Add 11 contract tests and source verifier.
- [x] Preserve P180–P190 approval boundaries; no automatic approvals.
- [x] Update roadmap, tracker, gap register and checksum manifests.
- [ ] Owner decisions, registry authorization, actual lockfile and P180 review (external prerequisites).
- [ ] P181 frozen installation and workspace builds (later, separately authorized).
