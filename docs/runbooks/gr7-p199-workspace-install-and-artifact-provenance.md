# GR-07 P199 Workspace Install and Artifact Provenance Runbook

1. Obtain owner-approved P182 dependency decisions, P180 lockfile approval, P190 generation authorization, P196 approval chain and a valid P197 freshness audit.
2. Generate the actual pnpm lockfile through the separately authorized P190 workflow. Capture its SHA-256 and P198 generation receipt.
3. After separately approved frozen install, capture P198 install receipt and environment fingerprint. Keep lifecycle scripts disabled for this attestation workflow.
4. Produce the expected package inventory from the actual approved lockfile and workspace resolution evidence. Preserve package name, version, integrity, resolved source and peer context where available.
5. Produce the observed package inventory from the actual installed workspace state using an approved read-only inventory capture. Do not infer installed packages from package manifests.
6. Run `node scripts/p199-install-artifact-audit.mjs`. Resolve every missing, unexpected, duplicate, version, peer-context, integrity or resolution mismatch.
7. After a separately approved successful build, capture the P198 build receipt. Create one artifact manifest per workspace, listing only real build output paths, byte sizes and SHA-256 digests.
8. Keep artifact paths relative to the repository root. Do not include parent traversal, absolute paths or symlinks. Retain raw build logs and receipts under change control.
9. Re-run the audit and preserve its output. A BLOCKED result is expected until all real evidence is available. The audit is read-only and does not install, build or access registries.
