# Table Dictionary – Authoring Standard

For every table, document:
1. Schema and table name.
2. Business purpose and owning domain.
3. Primary key.
4. Tenant/store scope.
5. Columns, types, precision, nullability and defaults.
6. Foreign keys and delete/update behavior.
7. Unique and check constraints.
8. Indexes and query patterns.
9. Data classification and retention.
10. Immutability and audit requirements.
11. Migration and rollback considerations.

Money uses NUMERIC with an explicit currency and rounding policy. Quantity uses NUMERIC with unit-specific precision. Never use binary floating-point for money or inventory quantities.
