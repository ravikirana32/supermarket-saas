# P576 — Per-order customer exchange draft storage

## Delivered
- Customer Mobile exchange drafts now use separate SecureStore keys scoped to tenant, store, order and guest/authenticated mode.
- A draft for one order no longer overwrites a different order's pending draft.
- Submit, restore and cleanup all use the same scoped key.
- Existing single-key drafts created by earlier app versions are migrated to the scoped key when their saved draft context matches.
- The original idempotency key and full draft are preserved during migration.

## Validation
- Focused source contract authored, not executed.
- Expo/React Native build, SecureStore key lifecycle/device behavior and multi-order authenticated/guest recovery acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
