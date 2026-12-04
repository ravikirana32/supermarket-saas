BEGIN;
CREATE TABLE commerce.order_exchange_replacement_proof_challenges(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,fulfilment_id UUID NOT NULL,
 code_hash CHAR(64) NOT NULL,status VARCHAR(12) NOT NULL CHECK(status IN ('sending','sent','failed','expired','locked','consumed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),expires_at TIMESTAMPTZ NOT NULL,
 sent_at TIMESTAMPTZ,consumed_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(fulfilment_id,tenant_id) REFERENCES commerce.order_exchange_replacement_fulfilments(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX order_exchange_replacement_proof_challenges_rate_idx ON commerce.order_exchange_replacement_proof_challenges(tenant_id,fulfilment_id,created_at);
CREATE TABLE commerce.order_exchange_replacement_delivery_proofs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,fulfilment_id UUID NOT NULL,challenge_id UUID NOT NULL,
 recipient_name VARCHAR(180) NOT NULL,signature_text VARCHAR(500) NOT NULL,verified_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(tenant_id,fulfilment_id),
 FOREIGN KEY(fulfilment_id,tenant_id) REFERENCES commerce.order_exchange_replacement_fulfilments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(challenge_id,tenant_id) REFERENCES commerce.order_exchange_replacement_proof_challenges(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_replacement_proof_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_proof_challenges FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_proof_challenges_tenant_policy ON commerce.order_exchange_replacement_proof_challenges
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_replacement_delivery_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_delivery_proofs FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_delivery_proofs_tenant_policy ON commerce.order_exchange_replacement_delivery_proofs
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_exchange_replacement_delivery_proof_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EXCHANGE_REPLACEMENT_DELIVERY_PROOF_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_replacement_delivery_proofs_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_replacement_delivery_proofs
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_replacement_delivery_proof_mutation();
COMMIT;