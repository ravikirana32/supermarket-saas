# GR-07 P192 Lockfile Provenance Runbook

1. Run `pnpm p192:provenance-audit` after a real lockfile and owner evidence are supplied.
2. Confirm the lockfile SHA-256 exactly matches the P190 generation receipt and P180 approval.
3. Confirm P190 authorization binds the current six package manifests, P182 inventory file and approved registry origin.
4. Review every importer comparison. Resolve missing importers, missing dependency declarations, specifier mismatches and absent resolved versions before considering install.
5. Review the package resolution inventory, integrity metadata and peer dependency declarations. Missing integrity must be reviewed against the lockfile format and package source; do not infer trust.
6. Complete P180 sign-off fields for security, lifecycle scripts, licenses, peer dependencies, resolution diff and rollback test against exact lockfile bytes.
7. Re-run the audit; do not hand-edit the generated JSON report.
8. Only a separate owner-approved P181 gate may install. This audit itself never calls the registry or changes the lockfile.

The current baseline has no real lockfile or approval evidence, so the audit is expected to remain BLOCKED.
