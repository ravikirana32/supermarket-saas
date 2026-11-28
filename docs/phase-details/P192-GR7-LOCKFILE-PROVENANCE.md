# P192 — GR-07 Lockfile Provenance, Resolution Diff & Owner Sign-off

## Objective
Add an offline audit layer for a future real pnpm lockfile. Bind its exact bytes to P190 generation provenance, compare all workspace importer declarations to package manifests, inventory resolved packages and peer dependencies, and validate the completeness of P180 owner sign-off.

## Delivered
- A dependency-free pnpm lockfile v9 structural reader for importers, packages, snapshots, integrity metadata and peer dependency declarations.
- Exact SHA-256 provenance checks across lockfile, P190 generation receipt/authorization, six current package manifests, P182 inventory and P180 approval.
- Importer declaration comparison for dependencies, devDependencies and optionalDependencies; reports missing importers, missing declarations, specifier drift and missing resolved versions.
- Resolution inventory including package keys, versions, integrity presence and peer dependency metadata.
- P180 sign-off completeness checks for security, lifecycle, license, peer dependency, resolution-diff and rollback review.
- 14 fixture-based contract tests and a source verifier.

## Current result
`BLOCKED`: no real `pnpm-lock.yaml`, P190 generation receipt/authorization or P180 approval is present. Consequently no resolved package versions can be asserted. The report does not invent or infer a lockfile.

## Safety
No registry, generation, installation, build, database or browser operation was performed. A structurally valid lockfile and complete evidence only qualify for separate human review; they do not automatically authorize installation.
