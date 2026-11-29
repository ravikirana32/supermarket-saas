# P240 Delivery Report — Lockfile Reproducibility

- Added a deterministic pnpm 10 lockfile audit: package-manager pin, pnpm lockfile schema, root workspace importer, newline integrity and SHA-256 fingerprint.
- Added isolated tests for valid, missing, incompatible and malformed lockfiles.
- Wired audit into the CI dependency-provenance job after lockfile generation and before frozen installation. CI still owns actual frozen-install proof.

**Verification:** Contract tests and frozen install require CI execution. No committed lockfile or reproducible install is claimed until the workflow produces and verifies it.
