BEGIN;
ALTER TABLE catalogue.products
 ADD COLUMN hsn_sac_code VARCHAR(8);
ALTER TABLE catalogue.products
 ADD CONSTRAINT products_hsn_sac_code_format
 CHECK(hsn_sac_code IS NULL OR hsn_sac_code ~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$');
ALTER TABLE billing.bill_lines
 ADD COLUMN hsn_sac_code VARCHAR(8);
ALTER TABLE billing.bill_lines
 ADD CONSTRAINT bill_lines_hsn_sac_code_format
 CHECK(hsn_sac_code IS NULL OR hsn_sac_code ~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$');
ALTER TABLE commerce.order_lines
 ADD COLUMN hsn_sac_code VARCHAR(8);
ALTER TABLE commerce.order_lines
 ADD CONSTRAINT order_lines_hsn_sac_code_format
 CHECK(hsn_sac_code IS NULL OR hsn_sac_code ~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$');
CREATE INDEX products_tenant_hsn_sac_idx ON catalogue.products(tenant_id,hsn_sac_code) WHERE hsn_sac_code IS NOT NULL;
COMMIT;
