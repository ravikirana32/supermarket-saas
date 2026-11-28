# P192 Verification Report

- P191 baseline SHA-256: `4dd8a4bc2cf8fb3bef21ba77055ef010b6fee6dc85d678661a164fc1ade91217` — PASS.
- P191 ZIP CRC — PASS.
- P192 fixture contract tests — 14/14 PASS.
- P192 source verifier — 11/11 PASS.
- P192 actual evidence audit — BLOCKED, correctly detecting missing real lockfile, P190 generation receipt, P190 authorization and P180 approval.
- Synthetic lockfile fixture checks only; no actual project lockfile exists.
- P190 pending authorization template refreshed to current six package manifest digest: `ad534a2bfefe7cfdbd87f4835d819b9dad33e7172f086e83f27a6d0f7ffe54ad`. It remains pending; no approval values were filled.
- Registry, lockfile generation, installation, builds, DB and browser checks — NOT RUN.
- Gap status promotions — none. Totals remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED; 163 outstanding. GAP-108 remains PARTIAL.
