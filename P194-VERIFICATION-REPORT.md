# P194 Verification Report

| Check | Result |
|---|---|
| P193 baseline SHA-256 and sidecar | PASS |
| P194 contract tests | 14/14 PASS |
| P194 verifier | 4/4 PASS |
| P194 live lockfile audit | BLOCKED as expected — real lockfile absent |
| Registry/install/build/database/browser | NOT RUN |
| Prior cumulative path retention | See archive verification summary |
| ZIP CRC and SHA sidecar | See archive verification summary |

The lockfile audit's BLOCKED status is an environment/approval prerequisite, not a passing dependency graph assessment. Security status remains NOT ASSESSED.

## Executed cumulative regression
- P193 contract tests: 12/12 PASS.
- P193 verifier: 13/13 PASS.
- P192 provenance verifier: 11/11 PASS.
- P191 impact verifier: 12/12 PASS.
- P190 approval-package verifier: 14/14 PASS.
- P194 contract tests: 14/14 PASS.
- P194 verifier: 4/4 PASS.
- P194 live audit: exit 2 with `REAL_PNPM_LOCKFILE_MISSING` (expected prerequisite block).
