BEGIN;
-- P274: platform-owned SaaS finance ledger, GST snapshots, refund settlement and IRP handoff.
CREATE TABLE platform.finance_settings (
  singleton_id SMALLINT PRIMARY KEY CHECK (singleton_id = 1),
  legal_name VARCHAR(200) NOT NULL,
  gstin VARCHAR(15),
  state_code CHAR(2) NOT NULL,
  is_gst_registered BOOLEAN NOT NULL DEFAULT false,
  currency_code CHAR(3) NOT NULL DEFAULT 'INR',
  sac_code VARCHAR(8) NOT NULL,
  updated_by UUID REFERENCES identity.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((is_gst_registered AND gstin IS NOT NULL) OR (NOT is_gst_registered AND gstin IS NULL)),
  CHECK (gstin IS NULL OR (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' AND left(gstin,2)=state_code)),
  CHECK (NOT is_gst_registered OR currency_code='INR')
);

CREATE TABLE platform.gst_rate_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sac_code VARCHAR(8) NOT NULL,
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  effective_from DATE NOT NULL,
  effective_to DATE,
  source_reference VARCHAR(500) NOT NULL,
  created_by UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sac_code,effective_from),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX gst_rate_rule_effective_idx ON platform.gst_rate_rules(sac_code,effective_from,effective_to);

CREATE TABLE platform.tenant_billing_profiles (
  tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  legal_name VARCHAR(200) NOT NULL,
  gstin VARCHAR(15),
  state_code CHAR(2) NOT NULL,
  billing_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES identity.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (gstin IS NULL OR (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' AND left(gstin,2)=state_code))
);

CREATE TABLE platform.ledger_accounts (
  account_code VARCHAR(40) PRIMARY KEY,
  account_name VARCHAR(120) NOT NULL,
  account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('asset','liability','equity','revenue','expense')),
  normal_balance CHAR(1) NOT NULL CHECK (normal_balance IN ('D','C')),
  is_control_account BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO platform.ledger_accounts(account_code,account_name,account_type,normal_balance,is_control_account) VALUES
 ('1010-PAYMENT-CLEARING','Subscription payment clearing','asset','D',true),
 ('1100-AR','Subscription accounts receivable','asset','D',true),
 ('2200-OUTPUT-CGST','Output CGST payable','liability','C',true),
 ('2210-OUTPUT-SGST','Output SGST payable','liability','C',true),
 ('2220-OUTPUT-IGST','Output IGST payable','liability','C',true),
 ('2300-CUSTOMER-REFUND-PAYABLE','Customer refund payable','liability','C',true),
 ('4100-SUBSCRIPTION-REVENUE','Subscription revenue','revenue','C',false),
 ('4190-SUBSCRIPTION-CREDITS','Subscription credits and contra revenue','revenue','D',false)
ON CONFLICT (account_code) DO NOTHING;

CREATE TABLE platform.ledger_journals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type VARCHAR(50) NOT NULL,
  source_id UUID NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  currency_code CHAR(3) NOT NULL,
  memo VARCHAR(500) NOT NULL,
  created_by UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_type,source_id)
);
CREATE INDEX platform_ledger_journal_date_idx ON platform.ledger_journals(created_at DESC);
CREATE INDEX platform_ledger_journal_tenant_idx ON platform.ledger_journals(tenant_id,created_at DESC);

CREATE TABLE platform.ledger_journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id UUID NOT NULL REFERENCES platform.ledger_journals(id) ON DELETE RESTRICT,
  line_number SMALLINT NOT NULL,
  account_code VARCHAR(40) NOT NULL REFERENCES platform.ledger_accounts(account_code) ON DELETE RESTRICT,
  debit_minor BIGINT NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
  credit_minor BIGINT NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
  UNIQUE (journal_id,line_number),
  CHECK (NOT (debit_minor > 0 AND credit_minor > 0)),
  CHECK (debit_minor > 0 OR credit_minor > 0)
);

CREATE OR REPLACE FUNCTION platform.assert_ledger_journal_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id UUID; debit_total NUMERIC; credit_total NUMERIC; line_count INTEGER;
BEGIN
  target_id := NEW.journal_id;
  SELECT count(*),COALESCE(sum(debit_minor),0),COALESCE(sum(credit_minor),0)
    INTO line_count,debit_total,credit_total
    FROM platform.ledger_journal_lines WHERE journal_id=target_id;
  IF line_count < 2 OR debit_total <> credit_total OR debit_total <= 0 THEN
    RAISE EXCEPTION 'PLATFORM_LEDGER_UNBALANCED';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER platform_ledger_balance_deferred
AFTER INSERT ON platform.ledger_journal_lines
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION platform.assert_ledger_journal_balanced();

CREATE TABLE platform.subscription_invoice_tax_snapshots (
  invoice_id UUID PRIMARY KEY REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  supplier_gstin VARCHAR(15),
  recipient_gstin VARCHAR(15),
  sac_code VARCHAR(8) NOT NULL,
  place_supply_state CHAR(2) NOT NULL,
  supply_type VARCHAR(20) NOT NULL CHECK (supply_type IN ('intra_state','inter_state')),
  taxable_minor BIGINT NOT NULL CHECK (taxable_minor >= 0),
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  cgst_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (cgst_rate_bps >= 0),
  sgst_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (sgst_rate_bps >= 0),
  igst_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (igst_rate_bps >= 0),
  cgst_minor BIGINT NOT NULL DEFAULT 0 CHECK (cgst_minor >= 0),
  sgst_minor BIGINT NOT NULL DEFAULT 0 CHECK (sgst_minor >= 0),
  igst_minor BIGINT NOT NULL DEFAULT 0 CHECK (igst_minor >= 0),
  tax_minor BIGINT NOT NULL CHECK (tax_minor >= 0),
  currency_code CHAR(3) NOT NULL,
  gst_rule_id UUID NOT NULL REFERENCES platform.gst_rate_rules(id) ON DELETE RESTRICT,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (tax_minor = cgst_minor + sgst_minor + igst_minor),
  CHECK (rate_bps = cgst_rate_bps + sgst_rate_bps + igst_rate_bps),
  CHECK ((supply_type='intra_state' AND igst_minor=0) OR
         (supply_type='inter_state' AND cgst_minor=0 AND sgst_minor=0))
);

ALTER TABLE platform.subscription_credit_notes ADD COLUMN idempotency_key VARCHAR(160);
CREATE UNIQUE INDEX subscription_credit_note_idempotency_idx
  ON platform.subscription_credit_notes(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE platform.credit_note_tax_snapshots (
  credit_note_id UUID PRIMARY KEY REFERENCES platform.subscription_credit_notes(id) ON DELETE RESTRICT,
  taxable_minor BIGINT NOT NULL CHECK (taxable_minor >= 0),
  cgst_minor BIGINT NOT NULL DEFAULT 0 CHECK (cgst_minor >= 0),
  sgst_minor BIGINT NOT NULL DEFAULT 0 CHECK (sgst_minor >= 0),
  igst_minor BIGINT NOT NULL DEFAULT 0 CHECK (igst_minor >= 0),
  tax_minor BIGINT NOT NULL CHECK (tax_minor >= 0),
  CHECK (tax_minor = cgst_minor + sgst_minor + igst_minor)
);

CREATE TABLE platform.subscription_refund_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_id UUID NOT NULL REFERENCES platform.subscription_credit_notes(id) ON DELETE RESTRICT,
  provider_code VARCHAR(60) NOT NULL,
  provider_reference VARCHAR(180),
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending','succeeded','failed')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency_code CHAR(3) NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ
);
CREATE INDEX subscription_refund_credit_note_idx ON platform.subscription_refund_attempts(credit_note_id,created_at);

CREATE TABLE platform.subscription_einvoice_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL UNIQUE REFERENCES platform.subscription_invoices(id) ON DELETE RESTRICT,
  provider_code VARCHAR(60) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','failed','cancelled')),
  request_payload JSONB NOT NULL,
  request_hash CHAR(64) NOT NULL,
  irn VARCHAR(64) UNIQUE,
  acknowledgement_number VARCHAR(40),
  acknowledgement_date TIMESTAMPTZ,
  signed_invoice JSONB,
  signed_qr TEXT,
  error_code VARCHAR(120),
  submitted_at TIMESTAMPTZ,
  created_by UUID REFERENCES identity.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (irn IS NULL OR irn ~ '^[A-Fa-f0-9]{64}$'),
  CHECK (status <> 'submitted' OR
    (irn IS NOT NULL AND acknowledgement_number IS NOT NULL AND acknowledgement_date IS NOT NULL
     AND signed_qr IS NOT NULL AND signed_invoice IS NOT NULL))
);
CREATE INDEX subscription_einvoice_queue_idx ON platform.subscription_einvoice_submissions(status,created_at);

CREATE OR REPLACE FUNCTION platform.reject_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'PLATFORM_LEDGER_IMMUTABLE';
END $$;
CREATE TRIGGER platform_ledger_journal_immutable BEFORE UPDATE OR DELETE ON platform.ledger_journals
FOR EACH ROW EXECUTE FUNCTION platform.reject_ledger_mutation();
CREATE TRIGGER platform_ledger_line_immutable BEFORE UPDATE OR DELETE ON platform.ledger_journal_lines
FOR EACH ROW EXECUTE FUNCTION platform.reject_ledger_mutation();
CREATE TRIGGER platform_invoice_tax_snapshot_immutable BEFORE UPDATE OR DELETE ON platform.subscription_invoice_tax_snapshots
FOR EACH ROW EXECUTE FUNCTION platform.reject_ledger_mutation();
CREATE TRIGGER platform_credit_tax_snapshot_immutable BEFORE UPDATE OR DELETE ON platform.credit_note_tax_snapshots
FOR EACH ROW EXECUTE FUNCTION platform.reject_ledger_mutation();

INSERT INTO identity.permissions(code,description) VALUES
 ('platform.finance.read','View platform finance ledger and GST reports'),
 ('platform.finance.manage','Manage platform finance configuration and tenant billing profiles')
ON CONFLICT (code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='platform.subscriptions.manage'
 JOIN identity.permissions p ON p.code='platform.finance.manage'
 ON CONFLICT (role_id,permission_id) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT rp.role_id,p.id FROM identity.role_permissions rp
 JOIN identity.permissions existing ON existing.id=rp.permission_id AND existing.code='platform.tenants.read'
 JOIN identity.permissions p ON p.code='platform.finance.read'
 ON CONFLICT (role_id,permission_id) DO NOTHING;
COMMIT;
