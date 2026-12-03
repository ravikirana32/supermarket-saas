BEGIN;
CREATE TABLE finance.chargeback_posting_outbox(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,dispute_id UUID NOT NULL,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('reserve','won_release','lost_writeoff')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),currency_code CHAR(3) NOT NULL CHECK(currency_code ~ '^[A-Z]{3}$'),
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','posted')),attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 last_error VARCHAR(240),journal_entry_id UUID,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),posted_at TIMESTAMPTZ,
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES commerce.order_disputes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,dispute_id,event_type),UNIQUE(id,tenant_id));
CREATE INDEX chargeback_posting_outbox_pending_idx ON finance.chargeback_posting_outbox(tenant_id,created_at,id) WHERE status='pending';
ALTER TABLE finance.chargeback_posting_outbox ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.chargeback_posting_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY chargeback_posting_outbox_tenant_policy ON finance.chargeback_posting_outbox USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE TABLE finance.chargeback_ledger(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,outbox_id UUID NOT NULL,dispute_id UUID NOT NULL,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('reserve','won_release','lost_writeoff')),amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL CHECK(currency_code ~ '^[A-Z]{3}$'),debit_account_code VARCHAR(24) NOT NULL,credit_account_code VARCHAR(24) NOT NULL,
 journal_entry_id UUID NOT NULL,posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(outbox_id,tenant_id) REFERENCES finance.chargeback_posting_outbox(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES commerce.order_disputes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,outbox_id),UNIQUE(id,tenant_id));
CREATE INDEX chargeback_ledger_dispute_idx ON finance.chargeback_ledger(tenant_id,dispute_id,posted_at,id);
CREATE OR REPLACE FUNCTION finance.reject_chargeback_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'CHARGEBACK_LEDGER_IS_APPEND_ONLY'; END $$;
CREATE TRIGGER chargeback_ledger_append_only BEFORE UPDATE OR DELETE ON finance.chargeback_ledger FOR EACH ROW EXECUTE FUNCTION finance.reject_chargeback_ledger_mutation();
ALTER TABLE finance.chargeback_ledger ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.chargeback_ledger FORCE ROW LEVEL SECURITY;
CREATE POLICY chargeback_ledger_tenant_policy ON finance.chargeback_ledger USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO finance.chargeback_posting_outbox(tenant_id,dispute_id,event_type,amount_minor,currency_code)
 SELECT tenant_id,id,'reserve',amount_minor,currency_code FROM commerce.order_disputes
 ON CONFLICT(tenant_id,dispute_id,event_type) DO NOTHING;
INSERT INTO finance.chargeback_posting_outbox(tenant_id,dispute_id,event_type,amount_minor,currency_code)
 SELECT tenant_id,id,'won_release',amount_minor,currency_code FROM commerce.order_disputes WHERE status='won'
 ON CONFLICT(tenant_id,dispute_id,event_type) DO NOTHING;
INSERT INTO finance.chargeback_posting_outbox(tenant_id,dispute_id,event_type,amount_minor,currency_code)
 SELECT tenant_id,id,'lost_writeoff',amount_minor,currency_code FROM commerce.order_disputes WHERE status='lost'
 ON CONFLICT(tenant_id,dispute_id,event_type) DO NOTHING;
ALTER TABLE billing.refund_dispute_evidence_files ADD CONSTRAINT refund_dispute_evidence_files_id_tenant_unique UNIQUE(id,tenant_id);
CREATE TABLE billing.refund_dispute_evidence_retention_policies(tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE CASCADE,retention_days INTEGER NOT NULL CHECK(retention_days BETWEEN 30 AND 3650),updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE billing.refund_dispute_evidence_retention(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,dispute_id UUID NOT NULL,evidence_file_id UUID NOT NULL,
 retention_until TIMESTAMPTZ,status VARCHAR(20) NOT NULL DEFAULT 'retained' CHECK(status IN ('retained','delete_pending','delete_failed','deleted')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),last_error VARCHAR(240),deleted_at TIMESTAMPTZ,updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(evidence_file_id,tenant_id) REFERENCES billing.refund_dispute_evidence_files(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,evidence_file_id),UNIQUE(id,tenant_id));
CREATE INDEX refund_dispute_evidence_retention_due_idx ON billing.refund_dispute_evidence_retention(tenant_id,retention_until,id) WHERE status IN ('retained','delete_failed') AND retention_until IS NOT NULL;
CREATE TABLE billing.refund_dispute_evidence_legal_holds(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,dispute_id UUID NOT NULL,reason VARCHAR(500) NOT NULL,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 released_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,released_at TIMESTAMPTZ,release_note VARCHAR(500),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,UNIQUE(id,tenant_id));
CREATE UNIQUE INDEX refund_dispute_evidence_one_active_hold_idx ON billing.refund_dispute_evidence_legal_holds(tenant_id,dispute_id) WHERE released_at IS NULL;
CREATE TABLE billing.refund_dispute_evidence_lifecycle_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,dispute_id UUID NOT NULL,evidence_file_id UUID,
 actor_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 event_type VARCHAR(32) NOT NULL CHECK(event_type IN ('retention_policy_updated','legal_hold_placed','legal_hold_released','deletion_started','deletion_completed','deletion_failed')),
 note VARCHAR(500) NOT NULL,occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(evidence_file_id,tenant_id) REFERENCES billing.refund_dispute_evidence_files(id,tenant_id) ON DELETE RESTRICT);
CREATE INDEX refund_dispute_evidence_lifecycle_events_idx ON billing.refund_dispute_evidence_lifecycle_events(tenant_id,dispute_id,occurred_at,id);
CREATE OR REPLACE FUNCTION billing.reject_refund_dispute_evidence_lifecycle_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'REFUND_DISPUTE_EVIDENCE_LIFECYCLE_EVENTS_ARE_APPEND_ONLY'; END $$;
CREATE TRIGGER refund_dispute_evidence_lifecycle_events_append_only BEFORE UPDATE OR DELETE ON billing.refund_dispute_evidence_lifecycle_events FOR EACH ROW EXECUTE FUNCTION billing.reject_refund_dispute_evidence_lifecycle_event_mutation();
INSERT INTO billing.refund_dispute_evidence_retention(tenant_id,dispute_id,evidence_file_id,retention_until)
 SELECT f.tenant_id,f.dispute_id,f.id,f.created_at+make_interval(days=>p.retention_days) FROM billing.refund_dispute_evidence_files f
 LEFT JOIN billing.refund_dispute_evidence_retention_policies p ON p.tenant_id=f.tenant_id ON CONFLICT(tenant_id,evidence_file_id) DO NOTHING;
CREATE OR REPLACE FUNCTION billing.create_refund_dispute_evidence_retention_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE days INTEGER;
BEGIN
 SELECT retention_days INTO days FROM billing.refund_dispute_evidence_retention_policies WHERE tenant_id=NEW.tenant_id;
 INSERT INTO billing.refund_dispute_evidence_retention(tenant_id,dispute_id,evidence_file_id,retention_until)
 VALUES(NEW.tenant_id,NEW.dispute_id,NEW.id,CASE WHEN days IS NULL THEN NULL ELSE NEW.created_at+(days||' days')::interval END)
 ON CONFLICT(tenant_id,evidence_file_id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER refund_dispute_evidence_retention_insert AFTER INSERT ON billing.refund_dispute_evidence_files FOR EACH ROW EXECUTE FUNCTION billing.create_refund_dispute_evidence_retention_record();
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['refund_dispute_evidence_retention_policies','refund_dispute_evidence_retention','refund_dispute_evidence_legal_holds','refund_dispute_evidence_lifecycle_events'] LOOP EXECUTE format('ALTER TABLE billing.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE billing.%I FORCE ROW LEVEL SECURITY',t);EXECUTE format('CREATE POLICY %I ON billing.%I USING(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);END LOOP;END $$;
INSERT INTO identity.permissions(code,description) VALUES('billing.refund.dispute.evidence.retention.manage','Configure evidence retention, legal holds and evidence lifecycle processing') ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p WHERE r.code='tenant-owner' AND p.code='billing.refund.dispute.evidence.retention.manage' ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;