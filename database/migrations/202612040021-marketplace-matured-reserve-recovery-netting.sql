BEGIN;
CREATE POLICY parent_order_dispute_recoveries_platform_manage ON marketplace.parent_order_dispute_recoveries FOR UPDATE
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'))
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE POLICY parent_order_dispute_recovery_events_platform_insert ON marketplace.parent_order_dispute_recovery_events FOR INSERT
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 ADD COLUMN reserve_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(reserve_amount_minor>=0),
 ADD COLUMN recovery_offset_minor BIGINT NOT NULL DEFAULT 0 CHECK(recovery_offset_minor>=0),
 ADD COLUMN recovery_allocations JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(recovery_allocations)='array');
UPDATE marketplace.parent_payment_seller_reserve_releases
 SET reserve_amount_minor=amount_minor,recovery_offset_minor=0,recovery_allocations='[]'::jsonb;
DO $$
DECLARE c RECORD;
BEGIN
 FOR c IN SELECT conname FROM pg_constraint
  WHERE conrelid='marketplace.parent_payment_seller_reserve_releases'::regclass AND contype='c'
   AND (pg_get_constraintdef(oid) LIKE '%amount_minor > 0%' OR pg_get_constraintdef(oid) LIKE '%provider_transfer_id IS NOT NULL%')
 LOOP
  EXECUTE format('ALTER TABLE marketplace.parent_payment_seller_reserve_releases DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 ADD CONSTRAINT parent_payment_seller_reserve_release_cash_amount_ck CHECK(amount_minor>=0),
 ADD CONSTRAINT parent_payment_seller_reserve_release_allocation_ck CHECK(amount_minor+recovery_offset_minor=reserve_amount_minor),
 ADD CONSTRAINT parent_payment_seller_reserve_release_confirmation_ck
 CHECK((status='confirmed' AND confirmed_at IS NOT NULL AND
   ((amount_minor=0 AND recovery_offset_minor>0 AND provider_transfer_id IS NULL) OR
    (amount_minor>0 AND provider_transfer_id IS NOT NULL)))
  OR (status<>'confirmed' AND confirmed_at IS NULL));
COMMIT;
