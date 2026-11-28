# GR-07 P200 Release Evidence & Owner Handoff Runbook

1. Review `artifacts/p200-release-evidence-matrix.json` and confirm all six workspace manifest digests.
2. Obtain an explicit release-owner decision for dependency drift and lockfile generation. Do not edit package manifests as part of this handoff.
3. Generate `pnpm-lock.yaml` only through the previously approved, lockfile-only workflow; retain command, tool version, environment and output hashes.
4. Run the approved frozen install with lifecycle scripts disabled; preserve the actual exit code and package inventory.
5. Build each workspace under the approved environment; preserve per-workspace logs and artifact SHA-256 values.
6. Re-run the P198/P199 validators and regenerate P200 matrix.
7. Attach security/license review and named, dated owner sign-off.
8. Release only when matrix is READY, score is 100, blocker count is zero and the owner checklist is complete.

Never convert a template, planned action or pending receipt into execution evidence. Never place secrets or tokens in evidence logs.
