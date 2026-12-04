BEGIN;
ALTER TABLE finance.supplier_tds_certificates ADD COLUMN document_required BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE finance.supplier_tds_certificate_documents(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,certificate_id UUID NOT NULL,supplier_id UUID NOT NULL,
 original_filename VARCHAR(120) NOT NULL,mime_type VARCHAR(40) NOT NULL CHECK(mime_type IN ('application/pdf','image/png','image/jpeg')),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 8 AND 2097152),sha256 CHAR(64) NOT NULL,encrypted_content BYTEA NOT NULL,
 content_iv BYTEA NOT NULL CHECK(octet_length(content_iv)=12),content_auth_tag BYTEA NOT NULL CHECK(octet_length(content_auth_tag)=16),
 status VARCHAR(20) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','accepted','rejected')),
 uploaded_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,certificate_id,sha256),
 FOREIGN KEY(certificate_id,tenant_id) REFERENCES finance.supplier_tds_certificates(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('accepted','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE TABLE finance.supplier_tds_certificate_document_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,certificate_id UUID NOT NULL,document_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('uploaded','accepted','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(certificate_id,tenant_id) REFERENCES finance.supplier_tds_certificates(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(document_id,tenant_id) REFERENCES finance.supplier_tds_certificate_documents(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX supplier_tds_certificate_documents_status_idx ON finance.supplier_tds_certificate_documents(tenant_id,certificate_id,status,uploaded_at DESC);
CREATE INDEX supplier_tds_certificate_document_events_idx ON finance.supplier_tds_certificate_document_events(tenant_id,document_id,created_at DESC);
ALTER TABLE finance.supplier_tds_certificate_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_tds_certificate_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_certificate_documents_tenant ON finance.supplier_tds_certificate_documents USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_tds_certificate_document_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_tds_certificate_document_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_certificate_document_events_tenant ON finance.supplier_tds_certificate_document_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_supplier_tds_certificate_document_content_p438() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.certificate_id,NEW.supplier_id,NEW.original_filename,NEW.mime_type,NEW.size_bytes,NEW.sha256,NEW.encrypted_content,NEW.content_iv,NEW.content_auth_tag,NEW.uploaded_by,NEW.uploaded_at)
 IS DISTINCT FROM ROW(OLD.tenant_id,OLD.certificate_id,OLD.supplier_id,OLD.original_filename,OLD.mime_type,OLD.size_bytes,OLD.sha256,OLD.encrypted_content,OLD.content_iv,OLD.content_auth_tag,OLD.uploaded_by,OLD.uploaded_at)
 THEN RAISE EXCEPTION 'SUPPLIER_TDS_CERTIFICATE_DOCUMENT_CONTENT_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supplier_tds_certificate_document_content_immutable BEFORE UPDATE ON finance.supplier_tds_certificate_documents FOR EACH ROW EXECUTE FUNCTION finance.guard_supplier_tds_certificate_document_content_p438();
CREATE FUNCTION finance.reject_supplier_tds_certificate_document_event_mutation_p438() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_TDS_CERTIFICATE_DOCUMENT_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_tds_certificate_document_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_tds_certificate_document_events FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_tds_certificate_document_event_mutation_p438();
COMMIT;
