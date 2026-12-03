# P325 — Supplier payment TDS withholding

## Delivered
- Supplier payment API supports TDS base amount, statutory section code, rate in basis points, liability account and optional certificate reference.
- Server calculates withheld TDS using integer minor-unit arithmetic; caller cannot supply a free-form TDS amount.
- Requires an active liability account for withholding and rejects TDS without complete section/rate/base configuration.
- Journal settles gross AP carrying value while splitting the credit between net bank payment and TDS payable; realized FX gain/loss remains calculated on the gross settlement.
- Supplier payment evidence stores TDS base, rate, section, amount, functional amount, liability account and certificate reference.
- Idempotency key is now bound to a request fingerprint to reject changed payment payload replays.

## Acceptance
TDS statutory threshold/rate configuration and legal applicability remain tenant/accountant controlled; local migration, database, builds, tests and tax compliance acceptance are deferred.
