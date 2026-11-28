# P73 — GR-07 / GAP-102 refund provider configuration hardening

## Objective
Harden the normalized refund-provider adapter configuration boundary and provide safe startup diagnostics without exposing credentials or provider endpoint details.

## Implemented
- Parse only plain JSON objects for the root and provider entries; reject arrays, nulls and non-object entries.
- Reject reserved provider keys (`__proto__`, `prototype`, `constructor`) and return a null-prototype provider map to avoid prototype-key mutation hazards.
- Reject unknown adapter fields so misspelled configuration keys cannot be silently ignored.
- Normalize both dispatch and optional status URLs. Remote endpoints must use HTTPS; HTTP is allowed only for explicit loopback hosts (`localhost`, `127.0.0.1`, `[::1]`).
- Reject URL user-info credentials and fragments.
- Validate optional timeout as a JSON number, integer and within 1,000–60,000 ms; reject numeric strings and out-of-range values.
- Validate bearer tokens as trimmed strings between 16 and 4,096 characters.
- Add a safe summary containing provider codes and configuration counts only; endpoint URLs and credentials are excluded.
- Refund dispatch worker emits a structured startup warning when no adapter is configured and a safe summary when adapters are present.
- Added Vitest contract cases for hostile keys, unknown fields, endpoint policy, URL normalization, token/timeout bounds and empty configuration.

## Validation performed
- Node v22.16.0 TypeScript syntax checks: adapter, dispatch worker and Vitest contract file PASS.
- Runtime contract probe using Node type stripping: 9 assertions PASS.
- Static integration/privacy assertions: 15/15 PASS.
- P72 baseline SHA-256 and ZIP integrity: PASS.
- Cumulative ZIP retention and integrity are recorded in `P73-ZIP-VERIFICATION.txt`.

## Not run
- Vitest (project dependencies are not installed in this workspace).
- Dependency-backed API TypeScript build/typecheck.
- Worker execution against PostgreSQL, deployed configuration/secrets, provider sandbox or live provider APIs.
- Provider-native SDK certification, network/egress policy acceptance, RLS, concurrency and end-to-end refund acceptance.

## Safety boundary
This phase validates configuration shape and endpoint policy at process startup. It does not prove that any provider implements the normalized request/status contract. No provider request was sent during validation, no refund was dispatched or confirmed, and no financial journal or database schema was changed.

## Gap status
GAP-102 remains PARTIAL. The master register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED. No gap status promotion.
