BEGIN;
CREATE TABLE billing.refund_dispute_deadline_alerts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 dispute_id UUID NOT NULL,
 alert_type VARCHAR(16) NOT NULL CHECK(alert_type IN ('due_72h','due_24h','overdue')),
 evidence_due_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','acknowledged')),
 acknowledged_by UUID,
 acknowledged_at TIMESTAMPTZ,
 acknowledgement_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,dispute_id,alert_type),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES billing.refund_disputes(id,tenant_id) ON DELETE RESTRICT,
 CHECK((status='open' AND acknowledged_by IS NULL AND acknowledged_at IS NULL)
    OR (status='acknowledged' AND acknowledged_by IS NOT NULL AND acknowledged_at IS NOT NULL
        AND acknowledgement_note IS NOT NULL))
);
CREATE INDEX refund_dispute_deadline_alert_queue_idx
 ON billing.refund_dispute_deadline_alerts(tenant_id,status,evidence_due_at,created_at);
ALTER TABLE billing.refund_dispute_deadline_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_dispute_deadline_alerts FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_dispute_deadline_alerts_tenant_isolation
 ON billing.refund_dispute_deadline_alerts
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.refund.dispute.deadline.read','View provider dispute evidence deadline alerts'),
 ('billing.refund.dispute.deadline.acknowledge','Acknowledge provider dispute evidence deadline alerts')
ON CONFLICT(code) DO NOTHING;
COMMIT;
