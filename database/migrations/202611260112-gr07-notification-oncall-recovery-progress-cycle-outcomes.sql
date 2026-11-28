BEGIN;

-- P141: durable outcome ledger for each recovery-progress cycle.
CREATE TABLE IF NOT EXISTS identity.notification_oncall_recovery_progress_cycles (
  cycle_id UUID PRIMARY KEY,
  finding_id UUID NOT NULL REFERENCES identity.notification_oncall_worker_health_findings(id) ON DELETE RESTRICT,
  severity TEXT NOT NULL CHECK (severity IN ('warning','critical')),
  outcome TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (outcome IN ('in_progress','recovered','verified','exhausted','reopened')),
  started_at TIMESTAMPTZ NOT NULL,
  last_event_at TIMESTAMPTZ NOT NULL,
  recovered_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  exhausted_at TIMESTAMPTZ,
  reopened_at TIMESTAMPTZ,
  event_count INTEGER NOT NULL DEFAULT 0 CHECK (event_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Include recovery completion in the immutable progress-cycle event vocabulary.
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_progress_event_cycle_required_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_progress_event_cycle_required_check CHECK (
    event_type NOT IN (
      'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
      'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
      'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
      'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned',
      'recovery_closure_verified','recovery_completed'
    ) OR recovery_progress_cycle_id IS NOT NULL
  ) NOT VALID;

CREATE OR REPLACE FUNCTION identity.assign_recovery_progress_event_cycle_id()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.recovery_progress_cycle_id IS NULL AND NEW.event_type IN (
    'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
    'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
    'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned',
    'recovery_closure_verified','recovery_completed'
  ) THEN
    SELECT recovery_progress_cycle_id INTO NEW.recovery_progress_cycle_id
    FROM identity.notification_oncall_worker_health_findings WHERE id=NEW.finding_id;
    IF NEW.recovery_progress_cycle_id IS NULL THEN
      UPDATE identity.notification_oncall_worker_health_findings
      SET recovery_progress_cycle_id=gen_random_uuid()
      WHERE id=NEW.finding_id AND recovery_progress_cycle_id IS NULL
      RETURNING recovery_progress_cycle_id INTO NEW.recovery_progress_cycle_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- P140 did not attach cycle IDs to recovery_completed events. Reconstruct their
-- cycle from the latest preceding progress lifecycle event, falling back to the
-- finding's current cycle for older findings without a complete event trail.
UPDATE identity.notification_oncall_worker_health_incident_events e
SET recovery_progress_cycle_id=COALESCE(
  (SELECT p.recovery_progress_cycle_id
   FROM identity.notification_oncall_worker_health_incident_events p
   WHERE p.finding_id=e.finding_id AND p.recovery_progress_cycle_id IS NOT NULL
     AND p.event_type IN ('recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
       'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
       'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
       'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned')
     AND (p.occurred_at,p.id)<=(e.occurred_at,e.id)
   ORDER BY p.occurred_at DESC,p.id DESC LIMIT 1),
  (SELECT f.recovery_progress_cycle_id FROM identity.notification_oncall_worker_health_findings f WHERE f.id=e.finding_id),
  gen_random_uuid())
WHERE e.event_type='recovery_completed' AND e.recovery_progress_cycle_id IS NULL;

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  VALIDATE CONSTRAINT notification_oncall_progress_event_cycle_required_check;

-- The AFTER trigger only runs for rows actually inserted; ON CONFLICT DO NOTHING
-- therefore cannot inflate counts on idempotent retries.
CREATE OR REPLACE FUNCTION identity.upsert_recovery_progress_cycle_outcome()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_severity TEXT;
BEGIN
  IF NEW.recovery_progress_cycle_id IS NULL OR NEW.event_type NOT IN (
    'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
    'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
    'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned',
    'recovery_closure_verified','recovery_completed'
  ) THEN
    RETURN NEW;
  END IF;

  SELECT severity INTO v_severity
  FROM identity.notification_oncall_worker_health_findings WHERE id=NEW.finding_id;
  IF v_severity IS NULL THEN RETURN NEW; END IF;

  INSERT INTO identity.notification_oncall_recovery_progress_cycles
    (cycle_id,finding_id,severity,outcome,started_at,last_event_at,event_count,
     recovered_at,verified_at,exhausted_at)
  VALUES (
    NEW.recovery_progress_cycle_id,NEW.finding_id,v_severity,
    CASE WHEN NEW.event_type='recovery_completed' THEN 'recovered'
         WHEN NEW.event_type='recovery_closure_verified' THEN 'verified'
         WHEN NEW.event_type='recovery_progress_escalation_exhausted' THEN 'exhausted'
         ELSE 'in_progress' END,
    NEW.occurred_at,NEW.occurred_at,1,
    CASE WHEN NEW.event_type='recovery_completed' THEN NEW.occurred_at END,
    CASE WHEN NEW.event_type='recovery_closure_verified' THEN NEW.occurred_at END,
    CASE WHEN NEW.event_type='recovery_progress_escalation_exhausted' THEN NEW.occurred_at END
  )
  ON CONFLICT(cycle_id) DO UPDATE SET
    last_event_at=GREATEST(identity.notification_oncall_recovery_progress_cycles.last_event_at,EXCLUDED.last_event_at),
    event_count=identity.notification_oncall_recovery_progress_cycles.event_count+1,
    outcome=CASE
      WHEN EXCLUDED.outcome='verified' THEN 'verified'
      WHEN EXCLUDED.outcome='recovered' AND identity.notification_oncall_recovery_progress_cycles.outcome<>'verified' THEN 'recovered'
      WHEN EXCLUDED.outcome='exhausted' AND identity.notification_oncall_recovery_progress_cycles.outcome='in_progress' THEN 'exhausted'
      ELSE identity.notification_oncall_recovery_progress_cycles.outcome END,
    recovered_at=COALESCE(identity.notification_oncall_recovery_progress_cycles.recovered_at,EXCLUDED.recovered_at),
    verified_at=COALESCE(identity.notification_oncall_recovery_progress_cycles.verified_at,EXCLUDED.verified_at),
    exhausted_at=COALESCE(identity.notification_oncall_recovery_progress_cycles.exhausted_at,EXCLUDED.exhausted_at),
    updated_at=now();

  -- A new progress cycle after a completed-but-unverified cycle means the prior
  -- remediation attempt was reopened. Verified cycles remain terminal.
  IF NEW.event_type='recovery_progress_updated' THEN
    UPDATE identity.notification_oncall_recovery_progress_cycles
    SET outcome='reopened',reopened_at=NEW.occurred_at,updated_at=now()
    WHERE finding_id=NEW.finding_id AND cycle_id<>NEW.recovery_progress_cycle_id
      AND outcome='recovered' AND verified_at IS NULL
      AND cycle_id=(SELECT cycle_id FROM identity.notification_oncall_recovery_progress_cycles
        WHERE finding_id=NEW.finding_id AND cycle_id<>NEW.recovery_progress_cycle_id
          AND outcome='recovered' AND verified_at IS NULL
        ORDER BY started_at DESC,cycle_id DESC LIMIT 1);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notification_oncall_recovery_progress_cycle_outcome_trg
  ON identity.notification_oncall_worker_health_incident_events;
CREATE TRIGGER notification_oncall_recovery_progress_cycle_outcome_trg
AFTER INSERT ON identity.notification_oncall_worker_health_incident_events
FOR EACH ROW EXECUTE FUNCTION identity.upsert_recovery_progress_cycle_outcome();

-- Backfill one row per durable cycle ID, including completion events which P140
-- originally did not require to carry a cycle identity.
WITH cycle_events AS (
  SELECT e.recovery_progress_cycle_id AS cycle_id,e.finding_id,
    MIN(e.occurred_at) AS started_at,MAX(e.occurred_at) AS last_event_at,
    COUNT(*)::int AS event_count,
    MIN(e.occurred_at) FILTER(WHERE e.event_type='recovery_completed') AS recovered_at,
    MIN(e.occurred_at) FILTER(WHERE e.event_type='recovery_closure_verified') AS verified_at,
    MIN(e.occurred_at) FILTER(WHERE e.event_type='recovery_progress_escalation_exhausted') AS exhausted_at
  FROM identity.notification_oncall_worker_health_incident_events e
  WHERE e.recovery_progress_cycle_id IS NOT NULL
    AND e.event_type IN (
      'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
      'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
      'recovery_progress_ack_overdue','recovery_progress_escalation_ack_overdue',
      'recovery_progress_escalation_unassigned','recovery_progress_escalation_exhausted',
      'recovery_progress_owner_reassigned','recovery_closure_verified','recovery_completed'
    )
  GROUP BY e.recovery_progress_cycle_id,e.finding_id
)
INSERT INTO identity.notification_oncall_recovery_progress_cycles
  (cycle_id,finding_id,severity,outcome,started_at,last_event_at,recovered_at,verified_at,exhausted_at,event_count)
SELECT c.cycle_id,c.finding_id,f.severity,
  CASE WHEN c.verified_at IS NOT NULL THEN 'verified'
       WHEN c.recovered_at IS NOT NULL THEN 'recovered'
       WHEN c.exhausted_at IS NOT NULL THEN 'exhausted'
       ELSE 'in_progress' END,
  c.started_at,c.last_event_at,c.recovered_at,c.verified_at,c.exhausted_at,c.event_count
FROM cycle_events c JOIN identity.notification_oncall_worker_health_findings f ON f.id=c.finding_id
ON CONFLICT(cycle_id) DO UPDATE SET
  last_event_at=GREATEST(identity.notification_oncall_recovery_progress_cycles.last_event_at,EXCLUDED.last_event_at),
  event_count=GREATEST(identity.notification_oncall_recovery_progress_cycles.event_count,EXCLUDED.event_count),
  recovered_at=COALESCE(identity.notification_oncall_recovery_progress_cycles.recovered_at,EXCLUDED.recovered_at),
  verified_at=COALESCE(identity.notification_oncall_recovery_progress_cycles.verified_at,EXCLUDED.verified_at),
  exhausted_at=COALESCE(identity.notification_oncall_recovery_progress_cycles.exhausted_at,EXCLUDED.exhausted_at),
  outcome=CASE WHEN EXCLUDED.verified_at IS NOT NULL THEN 'verified'
               WHEN EXCLUDED.recovered_at IS NOT NULL AND identity.notification_oncall_recovery_progress_cycles.outcome<>'verified' THEN 'recovered'
               WHEN EXCLUDED.exhausted_at IS NOT NULL AND identity.notification_oncall_recovery_progress_cycles.outcome='in_progress' THEN 'exhausted'
               ELSE identity.notification_oncall_recovery_progress_cycles.outcome END,
  updated_at=now();

-- Mark earlier completed-but-unverified cycles as reopened when a later cycle exists.
WITH reopened AS (
  SELECT old.cycle_id,MIN(new.started_at) AS reopened_at
  FROM identity.notification_oncall_recovery_progress_cycles old
  JOIN identity.notification_oncall_recovery_progress_cycles new
    ON new.finding_id=old.finding_id AND new.started_at>old.started_at
  WHERE old.outcome='recovered' AND old.verified_at IS NULL
  GROUP BY old.cycle_id
)
UPDATE identity.notification_oncall_recovery_progress_cycles c
SET outcome='reopened',reopened_at=r.reopened_at,updated_at=now()
FROM reopened r WHERE c.cycle_id=r.cycle_id;

CREATE INDEX IF NOT EXISTS notification_oncall_recovery_cycle_outcome_started_idx
  ON identity.notification_oncall_recovery_progress_cycles(outcome,started_at DESC,severity);
CREATE INDEX IF NOT EXISTS notification_oncall_recovery_cycle_finding_started_idx
  ON identity.notification_oncall_recovery_progress_cycles(finding_id,started_at DESC);

COMMENT ON TABLE identity.notification_oncall_recovery_progress_cycles IS
  'P141 cycle-level outcome ledger; completion, verified closure, exhaustion and reopened remediation attempts are tracked independently.';

COMMIT;
