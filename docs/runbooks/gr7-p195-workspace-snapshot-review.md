# GR-07 P195 Workspace and Snapshot Review Runbook

1. Confirm P190 owner authorization, P182 dependency decisions and P180 review requirements are complete.
2. Supply the exact owner-approved `pnpm-lock.yaml` at repository root. Preserve its source, generation receipt and SHA-256; do not hand-edit it to clear findings.
3. Run `pnpm run p195:workspace-review`.
4. Confirm all six expected importers are present: `.`, `backend/api`, `apps/superadmin`, `apps/customer-mobile`, `apps/pos-desktop`, `apps/storefront`.
5. Resolve BLOCK findings: missing importer, missing manifest dependency, specifier mismatch or unresolved importer version.
6. Investigate REVIEW findings: unexpected importer, stale lock importer dependency, package metadata without a snapshot, multiple peer-context snapshots and duplicate package identity.
7. Review `artifacts/p195-workspace-review.json` alongside P192 provenance, P193 policy and P194 graph reports. Do not interpret a clean source report as approval to install.
8. Only after explicit authorization, follow P181 frozen install/build controls. Do not enable lifecycle scripts or registry access outside the approved workflow.
