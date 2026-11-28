# P17 — Cash Management

## Delivered
- Tenant-scoped cash drawer master with store ownership and active/inactive status.
- Cashier shift opening bound to authenticated cashier, store, registered terminal and drawer.
- Partial unique indexes prevent more than one open shift per drawer or terminal.
- Opening float is captured in both shift snapshot and append-only signed cash movement ledger.
- Cash-in, cash-out and safe-drop entries require a reason, actor and idempotency key.
- Cash movements are immutable after insert.
- Cash checkout now requires an open shift for the authenticated cashier and POS terminal whenever a cash tender is used; the tender records its shift.
- Cash refund intents require an open cash shift; confirmed cash refunds append a negative cash movement.
- Expected cash = signed cash movement ledger total (opening float, cash-in, cash-out, safe drops and confirmed cash refunds) + confirmed cash sales assigned to the shift.
- Shift close captures counted cash, expected cash and variance; non-zero variance requires the closing actor to hold `cash.variance.approve` and provide a reason.
- Shift report exposes cash sales, confirmed refunds and movement history.
- Tenant RLS is enabled and forced on all new cash tables.

## API
- `POST /api/cash/drawers` — create drawer; requires `cash.drawer.manage`.
- `GET /api/cash/drawers?storeId=...` — list store drawers; requires `cash.drawer.manage`.\n- `POST /api/cash/shifts/open` — open shift for current POS terminal; requires `cash.shift.open`.\n- `GET /api/cash/shifts/active` — restore current cashier/terminal open shift; requires `cash.shift.read`.
- `POST /api/cash/shifts/:shiftId/movements` — record `cash_in`, `cash_out` or `safe_drop`; requires `cash.movement.create`.
- `POST /api/cash/shifts/:shiftId/close` — close with counted cash; requires `cash.shift.close`. Variance additionally requires `cash.variance.approve`.\n- `POST /api/billing/refunds/cash-fail` — mark a pending cash refund failed with an audited reason; requires `billing.refund.confirm`.
- `GET /api/cash/shifts/:shiftId/report` — read shift reconciliation; requires `cash.shift.read`.

## POS renderer integration\n- POS renderer includes a cashier cash-management panel to open/restore a shift, record cash-in/out/safe drops, refresh the shift report and submit closing count/variance reason.\n- Drawer creation remains a store administration API operation; the drawer ID is assigned to the POS terminal at shift opening.\n\n## Billing integration
- Cash tender insertion is associated with the active shift matching tenant, store, terminal and cashier.
- Checkout rejects cash tender if there is no matching open shift (`OPEN_CASH_SHIFT_REQUIRED`).
- Cash refund intent creation accepts `cashShiftId`; cash refund confirmation appends a negative `cash_refund` movement on that shift.
- UPI/card/external tenders do not affect cash drawer expected balance.

## Permissions
`cash.drawer.manage`, `cash.shift.open`, `cash.movement.create`, `cash.shift.close`, `cash.variance.approve`, `cash.shift.read`.

## Limitations
- No denomination-level counting, blind close, drawer handover, safe custody ledger or bank deposit matching. Cash-out, safe-drop and cash-refund confirmations are blocked if they would take expected drawer cash below zero.
- No multi-currency drawer conversion.
- Existing cash tenders created before P17 have no shift assignment; they require migration/reconciliation policy before historic shift reporting.
- Refunds created before P17 may not have a cash shift association.
- Non-cash refunds and chargeback/reversal effects do not change drawer cash.
- No accounting journal posting, Z-report export or physical cash drawer/printer integration.
- PostgreSQL migration, full typecheck/build, API, RLS, concurrency and Electron runtime tests remain unexecuted.
