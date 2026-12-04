BEGIN;
ALTER TABLE commerce.order_exchange_quotes DROP CONSTRAINT order_exchange_quotes_status_check;
ALTER TABLE commerce.order_exchange_quotes ADD CONSTRAINT order_exchange_quotes_status_check
 CHECK(status IN ('quoted','accepted','inspection_complete','expired','cancelled','rejected','fulfilled'));
CREATE TABLE commerce.order_exchange_inspection_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,quote_id UUID NOT NULL,order_line_id UUID NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),disposition VARCHAR(12) NOT NULL CHECK(disposition IN ('restock','dispose')),
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,note VARCHAR(500) NOT NULL,
 inspected_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key));
CREATE INDEX order_exchange_inspection_lines_quote_idx ON commerce.order_exchange_inspection_lines(tenant_id,quote_id,order_line_id,created_at);
CREATE TABLE commerce.order_exchange_inspection_completions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,quote_id UUID NOT NULL,note VARCHAR(500) NOT NULL,
 attestation_hash CHAR(64) NOT NULL,completed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,quote_id));
CREATE INDEX order_exchange_inspection_completions_idx ON commerce.order_exchange_inspection_completions(tenant_id,quote_id,completed_at);
ALTER TABLE commerce.order_exchange_inspection_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_inspection_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_inspection_lines_tenant_policy ON commerce.order_exchange_inspection_lines
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_inspection_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_inspection_completions FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_inspection_completions_tenant_policy ON commerce.order_exchange_inspection_completions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_order_exchange_inspection_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ORDER_EXCHANGE_INSPECTION_EVIDENCE_IMMUTABLE'; END; $$;
CREATE TRIGGER order_exchange_inspection_lines_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_inspection_lines
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_exchange_inspection_mutation();
CREATE TRIGGER order_exchange_inspection_completions_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_inspection_completions
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_exchange_inspection_mutation();
COMMIT;
