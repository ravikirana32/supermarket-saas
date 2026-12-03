# P292 — Store Discovery and Engagement

## Delivered
- Added a Store Admin discovery profile workspace with load/save actions backed by the existing authenticated tenant/store-scoped discovery APIs.
- Store operators can control marketplace visibility, accepting-orders state, featured placement, discovery categories, service cities, service postal codes, delivery radius and customer-facing pickup/delivery instructions.
- Added field parsing and normalization for comma-separated category codes and line/comma-separated service areas; blank radius is persisted as null.
- The UI reiterates that discovery serviceability is informational and checkout remains authoritative for delivery zone, capacity, fee and slot decisions.
- Updated Section E roadmap, phase tracker and master gap register. GAP-169 is resolved at source level.

## Remaining boundaries
- GAP-173 remains open for a shared cross-tenant search projection/cache, ranking analytics and scale testing.
- GAP-174 remains open for local PostgreSQL/RLS, geo-distance, service-area and browser/mobile acceptance. These validations are deferred by user instruction.
