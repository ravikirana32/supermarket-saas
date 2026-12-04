# P573 — Reconcile restored exchange drafts with live returnable quantities

## Delivered
- Customer Mobile treats the server returnable-lines response as authoritative when restoring a saved exchange draft.
- Exhausted or no-longer-returnable lines are removed from the restored draft.
- Quantities exceeding the latest remaining amount are clamped to the server-provided remaining quantity and displayed for customer review.
- If no eligible return lines remain, the stale draft and idempotency key are cleared with an explanatory notice.
- A failed returnable-lines request is distinguished from an authoritative empty result; the saved draft is retained rather than incorrectly discarded.
- If a quote already exists for the saved draft, P572's duplicate suppression takes precedence.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, device SecureStore, concurrent returns/exchanges and authenticated/guest API acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
