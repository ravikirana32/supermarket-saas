BEGIN;
CREATE OR REPLACE FUNCTION platform.reject_security_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'SECURITY_AUDIT_EVENTS_ARE_APPEND_ONLY';
END;
$$;
DROP TRIGGER IF EXISTS security_events_append_only ON platform.security_events;
CREATE TRIGGER security_events_append_only
BEFORE UPDATE OR DELETE ON platform.security_events
FOR EACH ROW EXECUTE FUNCTION platform.reject_security_event_mutation();
DROP TRIGGER IF EXISTS audit_events_append_only ON platform.audit_events;
CREATE TRIGGER audit_events_append_only
BEFORE UPDATE OR DELETE ON platform.audit_events
FOR EACH ROW EXECUTE FUNCTION platform.reject_security_event_mutation();
CREATE INDEX IF NOT EXISTS api_rate_limit_buckets_updated_idx ON platform.api_rate_limit_buckets(updated_at);
COMMIT;
