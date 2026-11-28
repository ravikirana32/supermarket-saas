BEGIN;
CREATE TABLE billing.refund_dispute_evidence_files (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 dispute_id UUID NOT NULL,
 uploaded_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 object_key VARCHAR(500) NOT NULL,
 file_name VARCHAR(120) NOT NULL,
 content_type VARCHAR(80) NOT NULL CHECK(content_type IN ('application/pdf','image/jpeg','image/png')),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 655360),
 sha256 CHAR(64) NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 note VARCHAR(500) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,dispute_id,sha256),
 UNIQUE(tenant_id,object_key)
);
CREATE INDEX refund_dispute_evidence_files_timeline_idx
 ON billing.refund_dispute_evidence_files(tenant_id,dispute_id,created_at,id);
CREATE OR REPLACE FUNCTION billing.reject_refund_dispute_evidence_file_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refund_dispute_evidence_files_are_append_only'; END $$;
CREATE TRIGGER refund_dispute_evidence_files_append_only
 BEFORE UPDATE OR DELETE ON billing.refund_dispute_evidence_files
 FOR EACH ROW EXECUTE FUNCTION billing.reject_refund_dispute_evidence_file_mutation();
ALTER TABLE billing.refund_dispute_evidence_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_dispute_evidence_files FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_dispute_evidence_files_tenant_isolation
 ON billing.refund_dispute_evidence_files
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.refund.dispute.evidence.upload','Upload secure binary evidence for provider refund disputes')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code='billing.refund.dispute.evidence.upload'
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
