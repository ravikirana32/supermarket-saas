BEGIN;
ALTER TABLE marketplace.parent_payment_seller_reserves
 ADD COLUMN released_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(released_amount_minor>=0),
 ADD COLUMN pending_release_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK(pending_release_amount_minor>=0);
UPDATE marketplace.parent_payment_seller_reserves SET released_amount_minor=reserve_amount_minor WHERE status='released';
UPDATE marketplace.parent_payment_seller_reserves r SET pending_release_amount_minor=COALESCE((
 SELECT SUM(x.reserve_amount_minor) FROM marketplace.parent_payment_seller_reserve_releases x
 WHERE x.reserve_id=r.id AND x.status IN ('requested','approved','dispatching','outcome_unknown','pending','attention_required')
),0);
ALTER TABLE marketplace.parent_payment_seller_reserves
 ADD CONSTRAINT parent_payment_seller_reserve_release_balance_ck
 CHECK(released_amount_minor+pending_release_amount_minor<=reserve_amount_minor);
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 DROP CONSTRAINT parent_payment_seller_reserve_releases_reserve_id_key;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 ADD COLUMN cancelled_at TIMESTAMPTZ,
 ADD COLUMN cancelled_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 ADD COLUMN cancellation_reason VARCHAR(500);
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 DROP CONSTRAINT parent_payment_seller_reserve_releases_status_check;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 ADD CONSTRAINT parent_payment_seller_reserve_releases_status_check
 CHECK(status IN ('requested','approved','dispatching','outcome_unknown','pending','confirmed','failed','attention_required','cancelled')),
 ADD CONSTRAINT parent_payment_seller_reserve_release_cancelled_ck
 CHECK((status='cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND length(trim(cancellation_reason))>=5)
    OR (status<>'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL));
CREATE INDEX parent_payment_seller_reserve_releases_reserve_status_idx ON marketplace.parent_payment_seller_reserve_releases(reserve_id,status,created_at);
CREATE POLICY parent_payment_seller_reserves_platform_manage ON marketplace.parent_payment_seller_reserves FOR UPDATE
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'))
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));
CREATE POLICY parent_payment_seller_reserve_events_platform_insert ON marketplace.parent_payment_seller_reserve_events FOR INSERT
 WITH CHECK(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.manage'));

COMMIT;
