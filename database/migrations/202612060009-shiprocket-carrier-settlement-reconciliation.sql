BEGIN;
CREATE TABLE delivery.carrier_settlement_statement_batches(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,provider_code VARCHAR(40) NOT NULL CHECK(provider_code='shiprocket'),
 from_date DATE NOT NULL,to_date DATE NOT NULL,page INTEGER NOT NULL CHECK(page>0),per_page INTEGER NOT NULL CHECK(per_page BETWEEN 1 AND 100),fingerprint CHAR(64) NOT NULL,entry_count INTEGER NOT NULL DEFAULT 0 CHECK(entry_count>=0),imported_by UUID NOT NULL REFERENCES identity.users(id),imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),result_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),CHECK(from_date<=to_date),FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,UNIQUE(tenant_id,store_id,fingerprint),UNIQUE(id,tenant_id,store_id)
);
CREATE INDEX carrier_settlement_batches_period_idx ON delivery.carrier_settlement_statement_batches(tenant_id,store_id,from_date,to_date,imported_at DESC);
CREATE TABLE delivery.carrier_settlement_statement_entries(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,batch_id UUID NOT NULL,line_number INTEGER NOT NULL CHECK(line_number>0),
 provider_transaction_id VARCHAR(180) NOT NULL,provider_order_id VARCHAR(80),channel_order_id VARCHAR(50),awb_code VARCHAR(80),action VARCHAR(120),description VARCHAR(500),
 direction VARCHAR(8) NOT NULL CHECK(direction IN ('debit','credit','none')),debit_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(debit_minor>=0),credit_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(credit_minor>=0),amount_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(amount_minor>=0),balance_minor NUMERIC(20,0) NOT NULL DEFAULT 0,charge_minor NUMERIC(20,0) NOT NULL DEFAULT 0,entered_weight VARCHAR(40),applied_weight VARCHAR(40),charged_weight VARCHAR(40),billed_weight VARCHAR(40),volumetric_weight VARCHAR(40),balance_weight INTEGER,can_ship BOOLEAN,currency_code CHAR(3) NOT NULL DEFAULT 'INR',occurred_at TIMESTAMPTZ,
 match_status VARCHAR(20) NOT NULL CHECK(match_status IN ('matched','unmatched','ambiguous','account_level','manual_resolved')),carrier_shipment_id UUID REFERENCES delivery.carrier_shipments(id) ON DELETE RESTRICT,payload_hash CHAR(64) NOT NULL,journal_entry_id UUID REFERENCES finance.journal_entries(id) ON DELETE RESTRICT,posted_by UUID REFERENCES identity.users(id),posted_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,FOREIGN KEY(batch_id,tenant_id,store_id) REFERENCES delivery.carrier_settlement_statement_batches(id,tenant_id,store_id) ON DELETE RESTRICT,UNIQUE(tenant_id,batch_id,line_number),UNIQUE(id,tenant_id,store_id)
);
CREATE UNIQUE INDEX carrier_settlement_entries_provider_transaction_uidx ON delivery.carrier_settlement_statement_entries(tenant_id,store_id,provider_transaction_id);
CREATE INDEX carrier_settlement_entries_shipment_idx ON delivery.carrier_settlement_statement_entries(tenant_id,store_id,carrier_shipment_id,occurred_at DESC);
CREATE INDEX carrier_settlement_entries_match_idx ON delivery.carrier_settlement_statement_entries(tenant_id,store_id,match_status,created_at DESC);
CREATE TABLE delivery.carrier_settlement_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,batch_id UUID,entry_id UUID,event_type VARCHAR(40) NOT NULL CHECK(event_type IN ('statement_imported','entry_manually_linked','journal_posted')),actor_id UUID NOT NULL REFERENCES identity.users(id),note VARCHAR(500) NOT NULL,evidence_reference VARCHAR(180),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,FOREIGN KEY(batch_id,tenant_id,store_id) REFERENCES delivery.carrier_settlement_statement_batches(id,tenant_id,store_id) ON DELETE RESTRICT,FOREIGN KEY(entry_id,tenant_id,store_id) REFERENCES delivery.carrier_settlement_statement_entries(id,tenant_id,store_id) ON DELETE RESTRICT
);
CREATE INDEX carrier_settlement_events_entry_idx ON delivery.carrier_settlement_events(tenant_id,store_id,entry_id,created_at DESC);
ALTER TABLE delivery.carrier_settlement_statement_batches ENABLE ROW LEVEL SECURITY;ALTER TABLE delivery.carrier_settlement_statement_batches FORCE ROW LEVEL SECURITY;
ALTER TABLE delivery.carrier_settlement_statement_entries ENABLE ROW LEVEL SECURITY;ALTER TABLE delivery.carrier_settlement_statement_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE delivery.carrier_settlement_events ENABLE ROW LEVEL SECURITY;ALTER TABLE delivery.carrier_settlement_events FORCE ROW LEVEL SECURITY;
CREATE POLICY carrier_settlement_batches_tenant_isolation ON delivery.carrier_settlement_statement_batches USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE POLICY carrier_settlement_entries_tenant_isolation ON delivery.carrier_settlement_statement_entries USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE POLICY carrier_settlement_events_tenant_isolation ON delivery.carrier_settlement_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
