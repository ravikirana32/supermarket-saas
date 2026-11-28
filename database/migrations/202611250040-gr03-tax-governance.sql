BEGIN;
ALTER TABLE pricing.tax_codes
  ADD COLUMN IF NOT EXISTS tax_treatment VARCHAR(16) NOT NULL DEFAULT 'taxable',
  ADD COLUMN IF NOT EXISTS reverse_charge BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD CONSTRAINT tax_codes_treatment_check CHECK (tax_treatment IN ('taxable','nil_rated','exempt','non_gst'));

ALTER TABLE pricing.tax_rates
  ADD COLUMN IF NOT EXISTS rate_label VARCHAR(80),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS tax_codes_active_idx ON pricing.tax_codes(tenant_id,is_active,is_archived,code);
CREATE INDEX IF NOT EXISTS tax_rates_effective_idx ON pricing.tax_rates(tenant_id,tax_code_id,state_code,effective_from,effective_to) WHERE is_active=true;

CREATE OR REPLACE FUNCTION pricing.validate_tax_rate_version() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE conflicting_id UUID; treatment VARCHAR(16);
BEGIN
  SELECT tax_treatment INTO treatment FROM pricing.tax_codes WHERE id=NEW.tax_code_id AND tenant_id=NEW.tenant_id;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text || ':' || NEW.tax_code_id::text || ':' || NEW.state_code, 0));
  IF NEW.cgst_bps > 0 OR NEW.sgst_bps > 0 THEN
    IF NEW.cgst_bps <> NEW.sgst_bps OR NEW.igst_bps <> 0 THEN
      RAISE EXCEPTION 'invalid_intrastate_tax_components' USING ERRCODE='23514';
    END IF;
  ELSIF NEW.igst_bps = 0 AND NEW.cess_bps = 0 AND treatment='taxable' THEN
    RAISE EXCEPTION 'tax_rate_components_required' USING ERRCODE='23514';
  END IF;
  SELECT r.id INTO conflicting_id
    FROM pricing.tax_rates r
   WHERE r.tenant_id=NEW.tenant_id AND r.tax_code_id=NEW.tax_code_id
     AND r.state_code=NEW.state_code AND r.is_active=true
     AND r.id IS DISTINCT FROM NEW.id
     AND daterange(r.effective_from,COALESCE(r.effective_to + 1,'infinity'::date),'[)')
         && daterange(NEW.effective_from,COALESCE(NEW.effective_to + 1,'infinity'::date),'[)')
   LIMIT 1;
  IF conflicting_id IS NOT NULL AND NEW.is_active THEN
    RAISE EXCEPTION 'tax_rate_effective_period_overlap' USING ERRCODE='23P01', DETAIL=conflicting_id::text;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tax_rate_version_validate ON pricing.tax_rates;
CREATE TRIGGER tax_rate_version_validate BEFORE INSERT OR UPDATE ON pricing.tax_rates
FOR EACH ROW EXECUTE FUNCTION pricing.validate_tax_rate_version();

CREATE OR REPLACE FUNCTION pricing.reject_tax_history_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'tax_rate_history_is_versioned_not_overwritten'; END $$;
-- Tax rates are versioned records: updates may only deactivate or annotate; rate/date changes require a new version.
CREATE OR REPLACE FUNCTION pricing.protect_tax_rate_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.tenant_id,OLD.tax_code_id,OLD.state_code,OLD.cgst_bps,OLD.sgst_bps,OLD.igst_bps,OLD.cess_bps,OLD.effective_from,OLD.effective_to)
     IS DISTINCT FROM
     (NEW.tenant_id,NEW.tax_code_id,NEW.state_code,NEW.cgst_bps,NEW.sgst_bps,NEW.igst_bps,NEW.cess_bps,NEW.effective_from,NEW.effective_to) THEN
    RAISE EXCEPTION 'tax_rate_versions_are_immutable_create_a_new_version';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tax_rate_version_immutable ON pricing.tax_rates;
CREATE TRIGGER tax_rate_version_immutable BEFORE UPDATE ON pricing.tax_rates
FOR EACH ROW EXECUTE FUNCTION pricing.protect_tax_rate_version();

COMMIT;
