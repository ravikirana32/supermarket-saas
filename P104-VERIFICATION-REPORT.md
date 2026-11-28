# P104 Verification Report

## Baseline and package checks

- Baseline: P103 cumulative archive.
- Baseline archive entries retained: **774 / 774 PASS**.
- Final archive entries: **780** (includes the top-level directory entry).
- Root manifest: **778 / 778 PASS**.
- GR-07 manifest: **643 / 643 PASS**.
- ZIP CRC test: **PASS**.
- External SHA-256: **PASS** — `3e5deb824cf62cbedb4027443ac2857023956cdc9c395ee36f71d98df26d4f58`.
- Final archive size: **1,425,085 bytes (1.425 MB / 1.359 MiB)**.
- Root manifest regenerated over all packaged source/document files and includes the GR-07 manifest digest.
- GR-07 manifest updated from the prior GR-07 manifest plus six P104 artifacts; all listed digests verified against archive bytes.
- ZIP CRC test and external SHA-256 verification: run after packaging; results are included in this report's final packaged copy.

## Executed checks

| Check | Result |
|---|---:|
| P104 provider delivery contract | 10/10 PASS |
| P104 source verification | 12/12 PASS |
| P103 source verification | 12/12 PASS |
| P102 source verification | 16/16 PASS |
| P101 source verification | 12/12 PASS |
| P100 source verification | 13/13 PASS |
| P99 source verification | 11/11 PASS |
| P98 source verification | 10/10 PASS |
| P97 source verification | 12/12 PASS |
| P96 source verification | 11/11 PASS |
| P95 source verification | 8/8 PASS |
| P101 notification contract | 10/10 PASS |
| P102 notification delivery contract | 12/12 PASS |
| P103 notification recovery contract | 11/11 PASS |
| Changed TypeScript transpilation | 2/2 PASS |
| JavaScript worker syntax | PASS |
| Root/API package JSON parse | PASS |

## Runtime checks not executed

- PostgreSQL migration apply/rollback, forced RLS, cross-tenant denial and concurrent callback/replay tests.
- Provider sandbox signatures, event ordering, message-ID mapping, bounce/complaint/permanent-failure callbacks and delivery semantics.
- Real email/SMS dispatch and recipient acceptance.
- Full API dependency-backed build/typecheck, complete Vitest suite, Superadmin/browser acceptance and full E2E.

These remain deferred to final local validation. Do not interpret static probes as proof of live provider behavior.
