BEGIN;
CREATE OR REPLACE FUNCTION marketplace.platform_marketplace_ops_read()
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path=pg_catalog,platform,identity
AS $$
 SELECT EXISTS(SELECT 1 FROM platform.platform_roles pr
  JOIN identity.role_permissions rp ON rp.role_id=pr.role_id
  JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid
   AND p.code='platform.marketplace.route.read')
$$;
CREATE POLICY marketplace_parent_platform_read ON marketplace.parent_orders FOR SELECT USING(marketplace.platform_marketplace_ops_read());
CREATE POLICY marketplace_children_platform_read ON marketplace.parent_order_children FOR SELECT USING(marketplace.platform_marketplace_ops_read());
CREATE POLICY marketplace_events_platform_read ON marketplace.parent_order_events FOR SELECT USING(marketplace.platform_marketplace_ops_read());
CREATE POLICY marketplace_saga_context_platform_read ON marketplace.parent_order_saga_context FOR SELECT USING(marketplace.platform_marketplace_ops_read());
CREATE POLICY marketplace_saga_steps_platform_read ON marketplace.parent_order_saga_steps FOR SELECT USING(marketplace.platform_marketplace_ops_read());
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='platform_operations' AND p.code='platform.marketplace.route.read'
 ON CONFLICT(role_id,permission_id) DO NOTHING;
CREATE INDEX marketplace_parent_orders_ops_created_idx ON marketplace.parent_orders(created_at DESC,id);
CREATE INDEX marketplace_parent_orders_ops_status_idx ON marketplace.parent_orders(status,updated_at DESC);
CREATE INDEX marketplace_parent_children_ops_tenant_idx ON marketplace.parent_order_children(tenant_slug,store_name,parent_order_id);
CREATE INDEX marketplace_parent_events_ops_type_idx ON marketplace.parent_order_events(parent_order_id,event_type,occurred_at DESC);
COMMIT;
