# P17 Implementation Checklist

- [x] Tenant-scoped cash drawer master
- [x] Cashier shifts tied to store, terminal, drawer and cashier
- [x] Prevent duplicate open shift per drawer and terminal
- [x] Capture opening float in immutable movement ledger
- [x] Cash-in, cash-out and safe-drop entries with reason and idempotency
- [x] Assign cash tenders to matching open shift
- [x] Require active shift for cash checkout
- [x] Link cash refund intents to same-store, same-currency open shift\n- [x] Record failed cash refund reason/actor/time\n- [x] Prevent shift closure while cash refunds remain pending\n- [x] Prevent cash-out, safe-drop and cash refund from exceeding available drawer balance\n- [x] Restore active shift after POS renderer reload
- [x] Record confirmed cash refund as negative movement
- [x] Calculate expected cash from ledger and confirmed cash sales
- [x] Require authorized supervisor for non-zero variance closure
- [x] Shift reconciliation report endpoint
- [x] Tenant RLS and permissions
- [ ] Execute migration on PostgreSQL and verify RLS
- [ ] Run TypeScript typecheck/build and complete test suite
- [ ] Run API/concurrency tests for shift opening, tender posting and closure
- [ ] Validate legacy tender/refund migration and real drawer workflow
- [ ] Validate Electron cashier UX and hardware integration
