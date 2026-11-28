# P193 Verification Report

- P192 baseline SHA-256: `382aa7e220dcb13ac965a14691a917aa97727a1cc037ec7f572be46d3517e5ef` — PASS.
- P192 ZIP CRC — PASS.
- P193 contract tests — 12/12 PASS.
- P193 source verifier — 13/13 PASS.
- Real lockfile policy audit — BLOCKED as expected: no `pnpm-lock.yaml` exists.
- Proposed policy status — `POLICY_BASELINE_PENDING_OWNER_REVIEW`.
- Peer range fixtures include caret, tilde, exact, zero-major caret and unsupported range cases.
- Registry, lockfile generation, installation, builds, DB and browser checks — NOT RUN.
- No gap status promotions.

- P190 pending authorization template refreshed to current six-manifest digest `9d2d4ef2c6e8c3fd48195bd2a0966adaa0e719aa96e918587734d4a1a7a32b69`; remains pending and all owner approval booleans remain false.
