# P188 Implementation Checklist

- [x] Verify P187 SHA-256 sidecar and ZIP CRC before extraction
- [x] Preserve all P187 cumulative archive paths
- [x] Require exact affected-workspace rationales for retained dependency drift
- [x] Reject missing, duplicate and unexpected workspace rationale entries
- [x] Require exact P180 review coverage for current dependency drift groups
- [x] Harden P180 timestamp, lockfile digest and registry-origin validation
- [x] Add offline P182 validator regression fixture with guaranteed cleanup
- [x] Add P188 audit, verifier, package scripts, runbook and phase detail
- [ ] Obtain actual owner dependency approvals
- [ ] Generate and approve real lockfile after registry authorization
- [ ] Complete frozen install and workspace builds
