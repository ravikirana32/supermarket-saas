# P529 Delivery Report

Added explicit warehouse/location/batch provenance to exchange return inspection records. New restock inspections require warehouse and location; disposal records forbid stock destinations. Idempotency binds the destination, and tenant-correlated foreign keys enforce ownership. Legacy rows remain readable.

Regression contract authored, not executed. Migration/rollback, database, build and store acceptance remain owner-deferred. Actual stock movement and disposal accounting are not claimed. GAP-211 remains PARTIAL.
