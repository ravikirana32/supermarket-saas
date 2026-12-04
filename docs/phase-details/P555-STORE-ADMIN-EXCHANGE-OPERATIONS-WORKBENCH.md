# P555 — Store Admin exchange operations workbench

## Delivered
- Added a dedicated Exchanges tab to Store Admin.
- Lists accepted and inspection-complete exchange quotes for the selected store.
- Displays returned lines and requested/inspected/remaining quantities.
- Supports line-level restock or disposal inspection; restock requires warehouse and location IDs.
- Supports inspection completion, replacement fulfilment creation, inventory issue, carrier shipment booking and manual tracking assignment.
- Displays fulfilment status, carrier code, tracking code and replacement line issue state.
- Expanded the fulfilment response with carrier/tracking/dispatched metadata.
- Corrected a malformed Store Admin payment-history state declaration encountered while extending the app.

## Validation
- UI/API source contract authored, not executed.
- Store Admin TypeScript/build, browser, PostgreSQL/RLS, inventory and carrier sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
