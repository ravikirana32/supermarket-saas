BEGIN;
CREATE TABLE marketplace.parent_order_dispute_recovery_reservations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),recovery_id UUID NOT NULL,parent_payment_attempt_id UUID NOT NULL,
 parent_order_id UUID NOT NULL,user_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),status VARCHAR(12) NOT NULL DEFAULT 'reserved'
  CHECK(status IN ('reserved','applied','released')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(recovery_id) REFERENCES marketplace.parent_order_dispute_recoveries(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_payment_attempt_id) REFERENCES marketplace.parent_payment_attempts(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(recovery_id,parent_payment_attempt_id)
);
CREATE INDEX parent_dispute_recovery_reservations_attempt_idx ON marketplace.parent_order_dispute_recovery_reservations(user_id,parent_payment_attempt_id,status);
INSERT INTO marketplace.parent_order_dispute_recovery_reservations
 (recovery_id,parent_payment_attempt_id,parent_order_id,user_id,tenant_id,store_id,amount_minor,status)
SELECT r.id,a.id,a.parent_order_id,a.user_id,r.tenant_id,r.store_id,(allocation->>'amount')::bigint,
 CASE WHEN a.status='captured' THEN 'applied' ELSE 'reserved' END
FROM marketplace.parent_payment_attempts a
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(a.allocation_snapshot,'[]'::jsonb)) item
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(item->'recoveryAllocations','[]'::jsonb)) allocation
JOIN marketplace.parent_order_dispute_recoveries r ON r.id=(allocation->>'recoveryId')::uuid
WHERE (allocation->>'amount') ~ '^[1-9][0-9]*$'
ON CONFLICT(recovery_id,parent_payment_attempt_id) DO NOTHING;
ALTER TABLE marketplace.parent_order_dispute_recovery_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_dispute_recovery_reservations FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_order_dispute_recovery_reservations_user_policy ON marketplace.parent_order_dispute_recovery_reservations
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY parent_order_dispute_recovery_reservations_platform_read ON marketplace.parent_order_dispute_recovery_reservations FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
DROP POLICY IF EXISTS parent_order_dispute_recoveries_platform_read ON marketplace.parent_order_dispute_recoveries;
CREATE POLICY parent_order_dispute_recoveries_platform_read ON marketplace.parent_order_dispute_recoveries FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
DROP POLICY IF EXISTS parent_order_dispute_recovery_events_platform_read ON marketplace.parent_order_dispute_recovery_events;
CREATE POLICY parent_order_dispute_recovery_events_platform_read ON marketplace.parent_order_dispute_recovery_events FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
DROP POLICY IF EXISTS parent_order_disputes_platform_read ON marketplace.parent_order_disputes;
CREATE POLICY parent_order_disputes_platform_read ON marketplace.parent_order_disputes FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
DROP POLICY IF EXISTS parent_payment_attempts_platform_read ON marketplace.parent_payment_attempts;
CREATE POLICY parent_payment_attempts_platform_read ON marketplace.parent_payment_attempts FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
DROP POLICY IF EXISTS parent_order_children_platform_read ON marketplace.parent_order_children;
DROP POLICY IF EXISTS parent_order_children_platform_read ON marketplace.parent_order_children;
CREATE POLICY parent_order_children_platform_read ON marketplace.parent_order_children FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
COMMIT;
