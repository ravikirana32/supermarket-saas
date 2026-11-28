BEGIN;
CREATE TABLE billing.exchange_bill_credits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 bill_id uuid NOT NULL,
 adjustment_id uuid NOT NULL,
 exchange_id uuid,
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 currency_code char(3) NOT NULL,
 idempotency_key varchar(140) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(adjustment_id,tenant_id) REFERENCES billing.bill_adjustments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(exchange_id,tenant_id) REFERENCES billing.exchanges(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,bill_id),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id)
);
CREATE INDEX ix_billing_exchange_bill_credits_adjustment ON billing.exchange_bill_credits(tenant_id,adjustment_id);
CREATE OR REPLACE FUNCTION billing.guard_exchange_bill_credit() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'exchange_bill_credit_is_append_only'; END IF;
 IF OLD.exchange_id IS NOT NULL OR NEW.exchange_id IS NULL OR
    (to_jsonb(NEW)-'exchange_id') IS DISTINCT FROM (to_jsonb(OLD)-'exchange_id') THEN
  RAISE EXCEPTION 'exchange_bill_credit_is_append_only';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER exchange_bill_credit_append_only BEFORE UPDATE OR DELETE ON billing.exchange_bill_credits
FOR EACH ROW EXECUTE FUNCTION billing.guard_exchange_bill_credit();
ALTER TABLE billing.exchange_bill_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.exchange_bill_credits FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_exchange_bill_credits_tenant_isolation ON billing.exchange_bill_credits
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMENT ON TABLE billing.exchange_bill_credits IS 'Immutable applied return value used as an internal tender credit on an exchange replacement bill; the residual is paid or refunded through ordinary tender workflows.';
COMMIT;
