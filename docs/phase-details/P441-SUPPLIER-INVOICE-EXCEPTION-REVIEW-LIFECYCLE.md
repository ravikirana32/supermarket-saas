# P441 — Supplier invoice exception re-review lifecycle

## Delivered
- Supplier invoice match exceptions can progress through multiple independent finance reviews after rejected, disputed or credit-note-required decisions.
- The original exception opener cannot review; the previous reviewer cannot perform the next decision. A new finance reviewer must use MFA.
- Accepted is terminal and remains the only decision that clears the payment gate.
- Store Admin exposes review actions for every non-accepted exception; every decision is retained in the append-only event stream.
- Corrected the GAP-204 register wording to avoid duplicating delivered foreign tax identity and document upload features as outstanding.

## Validation
- Source changes and roadmap/register updates are committed; local typecheck, database and browser acceptance remain owner-deferred.
