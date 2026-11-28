# P200 Implementation Checklist

- [x] Enumerate six required workspace package manifests.
- [x] Hash manifest bytes and detect missing/invalid manifests.
- [x] Inventory generation/install/build/attestation/artifact/inventory evidence.
- [x] Detect missing and unverified evidence.
- [x] Reconcile blocker count and readiness state.
- [x] Reject READY with blockers or incomplete score.
- [x] Generate owner handoff checklist and schema.
- [x] Add contract tests, verifier, audit and runbook.
- [x] Preserve package manifests and dependency baseline.
- [ ] Owner approves lockfile generation inputs.
- [ ] Lockfile is generated and committed.
- [ ] Frozen install and all workspace builds execute with retained receipts.
- [ ] Inventory/artifact hashes and security review are accepted.
- [ ] Named owner signs release handoff.
