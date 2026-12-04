BEGIN;
ALTER TABLE commerce.order_exchange_inspection_lines
 ADD COLUMN warehouse_id UUID,
 ADD COLUMN location_id UUID,
 ADD COLUMN batch_id UUID,
 ADD CONSTRAINT order_exchange_inspection_warehouse_tenant_fk FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 ADD CONSTRAINT order_exchange_inspection_location_tenant_fk FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 ADD CONSTRAINT order_exchange_inspection_batch_tenant_fk FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 ADD CONSTRAINT order_exchange_inspection_disposition_location_check CHECK(
  (disposition='restock' AND ((warehouse_id IS NULL AND location_id IS NULL AND batch_id IS NULL) OR (warehouse_id IS NOT NULL AND location_id IS NOT NULL)))
  OR (disposition='dispose' AND warehouse_id IS NULL AND location_id IS NULL AND batch_id IS NULL)
 );
COMMIT;