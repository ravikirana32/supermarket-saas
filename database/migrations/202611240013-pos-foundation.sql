BEGIN;
CREATE SCHEMA IF NOT EXISTS pos;

CREATE TABLE pos.terminals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 terminal_code VARCHAR(60) NOT NULL,
 display_name VARCHAR(120) NOT NULL,
 device_fingerprint_hash CHAR(64) NOT NULL,
 secret_hash CHAR(64) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'active'
   CHECK(status IN ('active','revoked','suspended')),
 registered_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 last_seen_at TIMESTAMPTZ,
 revoked_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,terminal_code),
 UNIQUE(id,tenant_id)
);
CREATE UNIQUE INDEX pos_active_device_fingerprint_uq ON pos.terminals(tenant_id,device_fingerprint_hash) WHERE status IN ('active','suspended');
CREATE INDEX pos_terminals_store_status_idx ON pos.terminals(tenant_id,store_id,status);

CREATE TABLE pos.terminal_audit_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 terminal_id UUID NOT NULL,
 event_type VARCHAR(32) NOT NULL
   CHECK(event_type IN ('registered','authenticated','revoked','suspended','resumed')),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX pos_terminal_audit_idx ON pos.terminal_audit_events(tenant_id,terminal_id,occurred_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['terminals','terminal_audit_events']
 LOOP
  EXECUTE format('ALTER TABLE pos.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE pos.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON pos.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;

INSERT INTO identity.permissions(code,description) VALUES
 ('pos.terminal.manage','Register, suspend and revoke POS terminals'),
 ('pos.terminal.use','Authenticate and use a registered POS terminal'),
 ('pos.catalogue.read','Search products and variants from a POS terminal'),
 ('pos.pricing.quote','Request shared pricing and tax quotes from POS')
ON CONFLICT(code) DO NOTHING;
COMMIT;
