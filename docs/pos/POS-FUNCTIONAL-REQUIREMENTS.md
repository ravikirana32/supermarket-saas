# POS Functional Requirements

## Checkout
Barcode scan, product search, PLU, weighted goods, unit conversion, quantity changes, price and tax snapshots, line/bill discounts, coupons, split tender, cash change, customer association, held bills, recall, void, returns, exchanges, reprints and receipt templates.

## Cash and cashier
Cashier sessions, opening float, cash in/out, cash drops, drawer opening authorization, expected vs actual cash, shift close, discrepancy approval and audit.

## Hardware
USB HID/Bluetooth/serial scanners; ESC/POS receipt printers; printer-triggered cash drawer; supported weighing scales; customer displays; label printers; provider-specific payment terminals.

## Retail-specific
Batch/expiry, FEFO, weighted produce, variable-weight labels, multiple barcodes, packs/cases, damaged stock, wastage, loyalty and manager overrides.

## Offline requirements
Durable SQLite transaction, local sequence, globally unique event ID, outbox, signed cached config, reconnect recovery, idempotent sync and explicit conflict handling.

## Payment safety
A bill is not evidence of payment. Card/UPI success requires provider/terminal confirmation. Cash can be accepted offline. Provider-supported offline authorization is separately configured and reconciled.
