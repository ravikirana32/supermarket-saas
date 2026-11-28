# GR7-03 — cash controls extension (consolidated within GR-07)

Date: 2026-11-25
Baseline: P30 + GR7-01 + GR7-02 cumulative

## Delivered
- Migration 051 creates tenant-isolated denomination-level shift counts, drawer handover records and bank deposit records.
- Denomination count API validates unique positive denomination values, count bounds, shift ownership and open-shift state. When denomination counts exist, shift closure rejects a counted-cash value that differs from their computed total.
- Drawer handover is limited to a closed source shift and open target shift on the same drawer; source cashier ownership and source counted-cash limit are checked. The handover request is fingerprint-idempotent and the receiving shift receives an auditable cash-in movement.
- Bank deposits can be recorded against a shift and matched once to a unique bank reference.
- Structured Z-report retrieval includes shift totals, denomination counts and deposit reconciliation state.
- GAP-112 moved OPEN → PARTIAL.

## API additions
- `PUT /cash/shifts/:shiftId/denomination-count`
- `POST /cash/drawers/handover`
- `POST /cash/bank-deposits`
- `POST /cash/bank-deposits/:depositId/match`
- `GET /cash/shifts/:shiftId/z-report`

## Verification
- TypeScript syntax transpilation for changed cash services, routes and tests: PASS.
- Documentation check: PASS (69 non-empty Markdown files).
- Static release preflight: PASS (46 ordered transactional migrations).
- Migration 051 structural checks: PASS (transaction wrapper, balanced parentheses and tenant RLS policies).
- Cumulative ZIP CRC: PASS (440 entries).
- Vitest, semantic typecheck, PostgreSQL migration application, RLS integration, concurrency tests, API/Electron E2E: NOT RUN in this environment.

## Remaining GR-07 work
- Atomic exchange replacement-sale workflow and exchange receipt.
- Split-cart independent checkout and full split-tender recovery.
- Provider-specific refund APIs, retry/reconciliation, chargebacks/disputes.
- Customer credit-note/account balance and refund accounting journal.
- Pending/partial external tender reservation recovery.
- Blind cash close, safe custody controls, deposit evidence and advanced multi-drawer handover.
- Provider/hardware adapters and live runtime acceptance.

GR-07 remains PARTIAL; no remaining functional or runtime gap is silently marked RESOLVED.
