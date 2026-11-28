# GR-07 P191 Lockfile Impact Review Runbook

1. Run `pnpm p191:impact-review` to regenerate the read-only evidence report.
2. Review all five dependency drift groups in `artifacts/p191-lockfile-impact-review.json`; do not normalize versions automatically.
3. Obtain signed-off P182 dependency decisions and complete P190 authorization using the exact current manifest/inventory hashes.
4. If generation is approved, use the P190 gate. Preserve its generation receipt and resulting lockfile SHA-256.
5. Complete P180 review against the exact lockfile bytes and registry origin. Approval must not be copied from a template.
6. Re-run P191. Resolve every issue; do not edit the generated report by hand.
7. Before any replacement, preserve an immutable backup and verify its SHA-256. Prefer isolated generation over in-place overwrite.
8. Only after evidence is complete may an owner separately authorize P181 frozen installation. Builds remain a later gate.
9. On failure, restore the retained backup and verify its original SHA-256; record the change ticket and incident evidence.

Never place credentials or tokens in authorization files, logs, registry URLs, or reports.
