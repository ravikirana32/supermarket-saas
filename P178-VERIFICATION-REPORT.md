# P178 Verification Report

| Check | Result |
|---|---|
| P177 baseline SHA-256 | PASS |
| P177 archive CRC | PASS |
| P178 dependency policy audit | PASS — 6 manifests, 33 dependency names |
| Shared dependency declaration differences | 5 names flagged for review |
| P178 source verifier | PASS — 14/14 |
| P177 source verifier | PASS — 11/11 |
| P176 source verifier | PASS — 12/12 |
| P175 source verifier | PASS — 13/13 |
| P177 workspace graph audit | PASS |
| P175 manifest audit | BLOCKED — lockfile absent; no structural errors |
| Registry resolution/lockfile generation | NOT RUN — owner approval absent |
| Dependency installation/build/typecheck | NOT RUN |
| Database/API/browser acceptance | NOT RUN |

No gap statuses changed. Offline source checks do not establish runtime acceptance.
