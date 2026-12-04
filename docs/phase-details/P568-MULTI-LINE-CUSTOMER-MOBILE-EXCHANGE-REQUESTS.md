# P568 — Multi-line customer mobile exchange requests

## Delivered
- Extended the Customer Mobile exchange request builder from one return line/replacement variant to multiple selections.
- Customers can add/remove multiple original order lines and replacement variants.
- Each selected return and replacement line has an editable quantity.
- Request submits all selected lines together with reason and idempotency key through existing authenticated/guest APIs.
- Server-side bounds, duplicate-line checks, eligibility, reservation locking and immutable quote snapshots remain authoritative.

## Validation
- Focused source contract authored, not executed.
- TypeScript/build, authenticated/guest API, multi-line quantity/reservation concurrency and mobile device acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
