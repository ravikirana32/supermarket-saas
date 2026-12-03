# P338 — Supplier debit-note claim database invariants

- Enforces legal claim settlement-state/amount combinations.
- Protects immutable claim identity and permits only issued→acknowledged/rejected and acknowledged→partial→settled transitions.
- Adds a row-locking database guard against concurrent settlements exceeding the outstanding claim balance.
- Makes settlement records append-only, matching the existing claim-line and event evidence protections.
