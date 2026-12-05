BEGIN;
ALTER TABLE commerce.commerce_worker_failure_incidents
 ADD COLUMN sla_due_at TIMESTAMPTZ,
 ADD COLUMN sla_breached_at TIMESTAMPTZ;
CREATE OR REPLACE FUNCTION commerce.set_commerce_worker_failure_incident_sla()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.severity IS DISTINCT FROM OLD.severity OR NEW.sla_due_at IS NULL THEN
  NEW.sla_due_at:=now()+CASE NEW.severity WHEN 'critical' THEN interval '15 minutes' WHEN 'warning' THEN interval '60 minutes' ELSE interval '24 hours' END;
 END IF;
 IF NEW.status IN ('open','acknowledged') AND NEW.sla_due_at<=now() AND NEW.sla_breached_at IS NULL THEN
  NEW.sla_breached_at:=now();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER commerce_worker_failure_incident_sla_trigger
 BEFORE INSERT OR UPDATE ON commerce.commerce_worker_failure_incidents
 FOR EACH ROW EXECUTE FUNCTION commerce.set_commerce_worker_failure_incident_sla();
UPDATE commerce.commerce_worker_failure_incidents
 SET sla_due_at=created_at+CASE severity WHEN 'critical' THEN interval '15 minutes' WHEN 'warning' THEN interval '60 minutes' ELSE interval '24 hours' END
 WHERE sla_due_at IS NULL;
CREATE INDEX commerce_worker_failure_incidents_sla_active_idx
 ON commerce.commerce_worker_failure_incidents(sla_due_at,severity)
 WHERE status IN ('open','acknowledged');
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP TRIGGER IF EXISTS commerce_worker_failure_incident_sla_trigger ON commerce.commerce_worker_failure_incidents;
-- DROP FUNCTION IF EXISTS commerce.set_commerce_worker_failure_incident_sla();
-- DROP INDEX IF EXISTS commerce.commerce_worker_failure_incidents_sla_active_idx;
-- ALTER TABLE commerce.commerce_worker_failure_incidents DROP COLUMN IF EXISTS sla_breached_at,DROP COLUMN IF EXISTS sla_due_at;
-- COMMIT;
