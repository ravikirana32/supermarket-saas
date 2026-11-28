# P195 Verification Report

| Check | Result |
|---|---|
| P194 baseline sidecar SHA-256 | PASS |
| P194 baseline ZIP CRC | PASS |
| P195 contract tests | 14/14 PASS |
| P195 verifier | 4/4 PASS |
| P195 live lockfile audit | BLOCKED as expected — real lockfile absent |
| Registry/install/build/database/browser | NOT RUN |

## Cumulative regression
P194 contract tests 14/14; P194 verifier 4/4; P193 contract tests 12/12; P193 verifier 13/13; P192 verifier 11/11; P191 verifier 12/12; P190 approval-package verifier 14/14. All passed in this phase's regression run.

The live audit blocker is not a passing lockfile assessment. It is a prerequisite failure due to missing real lockfile and pending owner authorization.
