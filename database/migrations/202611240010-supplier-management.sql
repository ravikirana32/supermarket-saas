BEGIN;
CREATE SCHEMA IF NOT EXISTS procurement;
CREATE TABLE procurement.suppliers (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 supplier_code VARCHAR(40) NOT NULL, legal_name VARCHAR(180) NOT NULL,
 display_name VARCHAR(180), gstin VARCHAR(15), tax_number VARCHAR(60),
 email VARCHAR(254), phone VARCHAR(30), website VARCHAR(240),
 payment_terms_days INTEGER NOT NULL DEFAULT 0 CHECK(payment_terms_days BETWEEN 0 AND 365),
 currency_code CHAR(3) NOT NULL DEFAULT 'INR',
 status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','blocked')),
 notes VARCHAR(1000), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,supplier_code), UNIQUE(id,tenant_id)
);
CREATE TABLE procurement.supplier_addresses (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_id UUID NOT NULL,
 address_type VARCHAR(16) NOT NULL CHECK(address_type IN ('registered','billing','shipping','warehouse')),
 line1 VARCHAR(180) NOT NULL, line2 VARCHAR(180), city VARCHAR(100) NOT NULL,
 state_code VARCHAR(20), postal_code VARCHAR(20), country_code CHAR(2) NOT NULL DEFAULT 'IN',
 is_primary BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(id,tenant_id)
);
CREATE TABLE procurement.supplier_contacts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_id UUID NOT NULL,
 full_name VARCHAR(140) NOT NULL, role_title VARCHAR(100), email VARCHAR(254), phone VARCHAR(30),
 is_primary BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE CASCADE
);
CREATE TABLE procurement.supplier_products (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_id UUID NOT NULL,
 variant_id UUID NOT NULL, supplier_sku VARCHAR(100), supplier_product_name VARCHAR(180),
 purchase_uom VARCHAR(30) NOT NULL DEFAULT 'unit',
 pack_size NUMERIC(18,3) NOT NULL DEFAULT 1 CHECK(pack_size>0),
 lead_time_days INTEGER NOT NULL DEFAULT 0 CHECK(lead_time_days BETWEEN 0 AND 3650),
 minimum_order_quantity NUMERIC(18,3) NOT NULL DEFAULT 1 CHECK(minimum_order_quantity>0),
 preferred BOOLEAN NOT NULL DEFAULT false, status VARCHAR(12) NOT NULL DEFAULT 'active'
 CHECK(status IN ('active','inactive')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,supplier_id,variant_id), UNIQUE(id,tenant_id)
);
CREATE TABLE procurement.supplier_prices (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_product_id UUID NOT NULL,
 currency_code CHAR(3) NOT NULL DEFAULT 'INR', unit_price NUMERIC(18,4) NOT NULL CHECK(unit_price>=0),
 minimum_quantity NUMERIC(18,3) NOT NULL DEFAULT 1 CHECK(minimum_quantity>0),
 effective_from DATE NOT NULL DEFAULT CURRENT_DATE, effective_to DATE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_product_id,tenant_id) REFERENCES procurement.supplier_products(id,tenant_id) ON DELETE CASCADE,
 CHECK(effective_to IS NULL OR effective_to>=effective_from)
);
CREATE INDEX supplier_prices_effective_idx ON procurement.supplier_prices(tenant_id,supplier_product_id,effective_from DESC);

CREATE TABLE procurement.purchase_orders (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, po_number VARCHAR(60) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_approval','approved','submitted','partially_received','received','cancelled','closed')),
 order_date DATE NOT NULL DEFAULT CURRENT_DATE, expected_delivery_date DATE,
 currency_code CHAR(3) NOT NULL DEFAULT 'INR', notes VARCHAR(1000),
 subtotal NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(subtotal>=0),
 tax_total NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(tax_total>=0),
 total NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK(total>=0),
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 approved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL, approved_at TIMESTAMPTZ,
 submitted_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,po_number), UNIQUE(id,tenant_id)
);
CREATE TABLE procurement.purchase_order_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, purchase_order_id UUID NOT NULL,
 supplier_product_id UUID NOT NULL, variant_id UUID NOT NULL,
 ordered_quantity NUMERIC(18,3) NOT NULL CHECK(ordered_quantity>0),
 received_quantity NUMERIC(18,3) NOT NULL DEFAULT 0 CHECK(received_quantity>=0),
 unit_price NUMERIC(18,4) NOT NULL CHECK(unit_price>=0), tax_rate NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK(tax_rate BETWEEN 0 AND 100),
 line_total NUMERIC(18,4) NOT NULL CHECK(line_total>=0),
 status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK(status IN ('open','partial','received','cancelled')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(supplier_product_id,tenant_id) REFERENCES procurement.supplier_products(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id), CHECK(received_quantity<=ordered_quantity)
);
CREATE TABLE procurement.purchase_order_approvals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, purchase_order_id UUID NOT NULL,
 decision VARCHAR(12) NOT NULL CHECK(decision IN ('approved','rejected')),
 comments VARCHAR(500), decided_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 decided_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE CASCADE
);
CREATE TABLE procurement.supplier_returns (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, supplier_id UUID NOT NULL,
 warehouse_id UUID NOT NULL, location_id UUID NOT NULL, return_number VARCHAR(60) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','dispatched','received_by_supplier','cancelled')),
 reason VARCHAR(500), created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 dispatched_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,return_number), UNIQUE(id,tenant_id)
);
CREATE TABLE procurement.supplier_return_lines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, return_id UUID NOT NULL,
 variant_id UUID NOT NULL, batch_id UUID, quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 reason VARCHAR(300), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(return_id,tenant_id) REFERENCES procurement.supplier_returns(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE warehouse_ops.receipts ADD COLUMN purchase_order_id UUID;
ALTER TABLE warehouse_ops.receipts ADD CONSTRAINT receipts_po_fk
 FOREIGN KEY(purchase_order_id,tenant_id) REFERENCES procurement.purchase_orders(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE warehouse_ops.receipt_lines ADD COLUMN purchase_order_line_id UUID;
ALTER TABLE warehouse_ops.receipt_lines ADD CONSTRAINT receipt_lines_po_line_fk
 FOREIGN KEY(purchase_order_line_id,tenant_id) REFERENCES procurement.purchase_order_lines(id,tenant_id) ON DELETE RESTRICT;

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['suppliers','supplier_addresses','supplier_contacts','supplier_products','supplier_prices',
 'purchase_orders','purchase_order_lines','purchase_order_approvals','supplier_returns','supplier_return_lines']
 LOOP
  EXECUTE format('ALTER TABLE procurement.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE procurement.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON procurement.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('procurement.supplier.read','Read supplier records'),
 ('procurement.supplier.manage','Create and manage suppliers and supplier catalogue'),
 ('procurement.po.manage','Create and manage purchase orders'),
 ('procurement.po.approve','Approve or reject purchase orders'),
 ('procurement.return.manage','Manage supplier returns'),
 ('procurement.report.read','Read supplier performance reports')
ON CONFLICT(code) DO NOTHING;
COMMIT;
