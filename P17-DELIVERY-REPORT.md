# P17 Delivery Report — Cash Management

**Baseline:** P16 cumulative source  
**Delivered:** P17 source/documentation package  
**Next:** P18 — Hardware Integration

## Implemented
P17 adds cash drawer and cashier shift foundations, opening floats, cash-in/cash-out/safe drops, immutable cash movement ledger, shift-aware cash tenders, cash refund linkage and failure audit, pending-refund close protection, expected-versus-counted reconciliation and supervisor-authorized variance closure. Cash-out, safe-drop and confirmed cash refund operations are blocked when they would make expected drawer cash negative.

The expected cash calculation uses the signed movement ledger (including opening float and confirmed cash refunds) plus confirmed cash tenders assigned to the shift. This avoids double counting opening float or cash refunds.

## Files
- `database/migrations/202611240016-cash-management.sql`
- `backend/api/src/cash/service.ts`
- `backend/api/src/cash/routes.ts`
- Updated billing checkout and refund services/routes; POS renderer now supports opening shifts, cash movement entry, shift report refresh and closing count
- Updated `backend/api/src/server.ts`
- `docs/phase-details/P17-CASH-MANAGEMENT.md`
- `P17-IMPLEMENTATION-CHECKLIST.md`
- Updated roadmap, tracker, README and master open-gap register

## Verification performed
Static TypeScript/TSX syntax transpilation passed for 78 source files with zero syntax errors. All 8 JSON files parsed; 75 Markdown files were non-empty. Migration structure, tenant RLS policy generation, append-only guards, billing shift foreign keys and ZIP CRC/SHA-256 were checked.

## Not executed
No dependency installation, full TypeScript typecheck/build, PostgreSQL migration, RLS test, Jest/API integration, concurrency test, payment-provider test or Electron runtime/package test was executed. Source delivered; runtime pending.

## Known limitations
Denomination-level counting, blind close, physical drawer handover, bank deposit matching, historic cash tender reconciliation, Z reports and accounting journal integration remain open.
