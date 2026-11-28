BEGIN;
CREATE SCHEMA IF NOT EXISTS sync;

CREATE TABLE sync.terminal_event_inbox(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 terminal_id UUID NOT NULL,
 event_id UUID NOT NULL,
 terminal_sequence BIGINT NOT NULL CHECK(terminal_sequence > 0),
 event_type VARCHAR(80) NOT NULL,
 schema_version INTEGER NOT NULL CHECK(schema_version > 0),
 occurred_at TIMESTAMPTZ NOT NULL,
 received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 payload JSONB NOT NULL,
 payload_sha256 CHAR(64) NOT NULL,
 processing_status VARCHAR(20) NOT NULL DEFAULT 'received'
   CHECK(processing_status IN ('received','applied','rejected','conflict','review_required')),
 processing_code VARCHAR(80),
 processed_at TIMESTAMPTZ,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,terminal_id,event_id),
 UNIQUE(tenant_id,terminal_id,terminal_sequence)
);
CREATE INDEX terminal_event_inbox_pending_idx
 ON sync.terminal_event_inbox(tenant_id,store_id,terminal_id,received_at)
 WHERE processing_status IN ('received','review_required','conflict');

CREATE TABLE sync.terminal_cursors(
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 terminal_id UUID NOT NULL,
 last_received_sequence BIGINT NOT NULL DEFAULT 0 CHECK(last_received_sequence >= 0),
 last_pull_cursor BIGINT NOT NULL DEFAULT 0 CHECK(last_pull_cursor >= 0),
 last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,terminal_id),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(terminal_id,tenant_id) REFERENCES pos.terminals(id,tenant_id) ON DELETE RESTRICT
);

CREATE TABLE sync.terminal_conflicts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 terminal_id UUID NOT NULL,
 event_id UUID NOT NULL,
 conflict_code VARCHAR(80) NOT NULL,
 details JSONB NOT NULL DEFAULT '{}'::jsonb,
 resolution_status VARCHAR(16) NOT NULL DEFAULT 'open'
   CHECK(resolution_status IN ('open','resolved','dismissed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 resolved_at TIMESTAMPTZ,
 FOREIGN KEY(tenant_id,terminal_id,event_id)
   REFERENCES sync.terminal_event_inbox(tenant_id,terminal_id,event_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,terminal_id,event_id,conflict_code)
);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['terminal_event_inbox','terminal_cursors','terminal_conflicts'] LOOP
  EXECUTE format('ALTER TABLE sync.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE sync.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON sync.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
COMMIT;
