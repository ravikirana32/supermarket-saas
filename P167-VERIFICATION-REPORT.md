# P167 Verification Report

| Verification | Result |
|---|---:|
| P167 governance negative-path/dual-control contract | 17/17 PASS |
| P167 governance safety source verifier | 12/12 PASS |
| P166 governance revocation safety | 15/15 PASS |
| P165 API/Superadmin acceptance | 21/21 PASS |
| P164 migration-ledger contract | 8/8 PASS |
| Package JSON parsing | PASS |
| P167 JavaScript syntax | PASS |
| Root and GR-07 SHA manifests | PASS |
| Live PostgreSQL concurrency | NOT RUN — no disposable database |
| Authenticated HTTP/MFA/RBAC | NOT RUN — API runtime and test identities unavailable |
| Superadmin browser acceptance | NOT RUN — browser runtime/dependencies unavailable |

The adapter-backed probe validates repository decisions and SQL operation ordering against a deterministic test adapter. It is not a substitute for PostgreSQL row-lock semantics, transaction isolation, database constraints or HTTP middleware execution.

No gap is promoted from source-level checks. GAP-108 remains PARTIAL.
