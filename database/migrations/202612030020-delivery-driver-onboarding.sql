BEGIN;
CREATE TABLE delivery.driver_invitations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 invitee_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 token_hash CHAR(64) NOT NULL UNIQUE,status VARCHAR(16) NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','accepted','revoked','expired')),
 expires_at TIMESTAMPTZ NOT NULL,created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 accepted_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,accepted_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 CHECK((status='accepted' AND accepted_by IS NOT NULL AND accepted_at IS NOT NULL)
    OR status<>'accepted')
);
CREATE UNIQUE INDEX driver_invitation_one_pending_idx ON delivery.driver_invitations(tenant_id,store_id,invitee_user_id) WHERE status='pending';
CREATE INDEX driver_invitation_expiry_idx ON delivery.driver_invitations(status,expires_at);
CREATE TABLE delivery.driver_profiles(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,user_id UUID NOT NULL,
 onboarding_status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(onboarding_status IN ('active','suspended')),
 vehicle_type VARCHAR(40),vehicle_registration VARCHAR(40),
 accepted_invitation_id UUID REFERENCES delivery.driver_invitations(id) ON DELETE RESTRICT,
 activated_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,user_id) REFERENCES store.store_memberships(store_id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE,
 UNIQUE(tenant_id,store_id,user_id)
);
ALTER TABLE delivery.driver_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_invitations_tenant_isolation ON delivery.driver_invitations
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE delivery.driver_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.driver_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_profiles_tenant_isolation ON delivery.driver_profiles
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
