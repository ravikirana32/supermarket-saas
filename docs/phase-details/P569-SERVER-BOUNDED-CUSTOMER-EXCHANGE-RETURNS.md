# P569 — Server-bounded customer exchange return quantities

## Delivered
- Customer Mobile now loads the existing authenticated or guest returnable-lines endpoint when opening an order.
- Exchange request selection is based only on server-computed remaining quantities after prior returns and accepted/active exchange reservations.
- Already exhausted lines are hidden from selection.
- Selected return quantity defaults to the remaining quantity and is editable; the app rejects invalid/non-positive quantities and quantities exceeding the server-provided remaining amount before submission.
- Multi-line and replacement selection from P568 remains supported.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, authenticated/guest API, concurrent return/exchange reservation and mobile device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
