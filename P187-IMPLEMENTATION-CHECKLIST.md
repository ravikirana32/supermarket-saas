# P187 Implementation Checklist

- [x] Verify P186 sidecar SHA-256 and ZIP CRC before extraction
- [x] Preserve all P186 cumulative archive paths
- [x] Bind P182 template to semantic and exact file digests
- [x] Verify P182/P180 templates cover exactly five drift groups
- [x] Verify safe pending state and false approval defaults
- [x] Invoke live P182/P180 validators and report blockers
- [x] Add P187 source verifier, package scripts, runbook and phase detail
- [ ] Obtain actual owner dependency decisions
- [ ] Generate lockfile after registry authorization
- [ ] Complete actual lockfile security/license/lifecycle/rollback review
- [ ] Frozen install and five-workspace build/typecheck
