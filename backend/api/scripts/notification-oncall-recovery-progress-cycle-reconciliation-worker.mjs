import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { compareRecoveryProgressCycleProjection, classifyRecoveryProgressCycleIntegrity, summarizeRecoveryProgressCycleReconciliation } from '../src/notifications/notification-oncall-recovery-progress-cycle-reconciliation-contract.mjs';
import { fingerprintCycleReconciliationFindings, cycleReconciliationExpectedRepairCount } from '../src/notifications/notification-oncall-cycle-reconciliation-operations-contract.mjs';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const apply = process.argv.includes('--apply');
const limit = Math.max(1, Math.min(200, Number(process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_BATCH_SIZE) || 50));
const runId = randomUUID();
const afterFindingId = process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_AFTER_FINDING_ID || null;
const expectedFingerprint = process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_EXPECTED_FINGERPRINT || null;
const approvalRequestId = process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_APPROVAL_REQUEST_ID || null;
if (apply && (process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY !== 'true' || !expectedFingerprint || !approvalRequestId)) throw new Error('APPLY_REQUIRES_APPROVED_RECONCILIATION_REQUEST_AND_ENVIRONMENT_GATE');
if (afterFindingId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(afterFindingId)) throw new Error('ONCALL_RECOVERY_CYCLE_RECONCILE_AFTER_FINDING_ID must be a UUID');
const eventTypes = ['recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated','recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected','recovery_progress_ack_overdue','recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned','recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned','recovery_closure_verified','recovery_completed'];
const placeholders = eventTypes.map((_,i)=>`$${i+1}`).join(',');
const metrics = { runId, mode: apply ? 'apply' : 'dry-run', checked: 0, consistent: 0, detected: 0, missing: 0, drifted: 0, repaired: 0, orphaned: 0, identityCollisions: 0, skippedLocked: 0, nextFindingId: null };
try {
 const client = await pool.connect();
 try {
  await client.query('BEGIN');
  let approvedApply = null;
  if (apply) {
   const approval = await client.query(`SELECT a.request_id,a.status,a.findings_fingerprint,a.expected_repair_count,a.policy_version,a.requested_by,a.approved_by,a.expires_at>clock_timestamp() AS not_expired,p.policy_version AS current_policy_version,p.approved_apply_request_id,p.mode,p.apply_enabled,p.require_two_person_approval,p.enabled FROM identity.notification_oncall_cycle_reconciliation_apply_approvals a CROSS JOIN identity.notification_oncall_cycle_reconciliation_policy p WHERE a.request_id=$1 AND p.singleton=true FOR SHARE OF a,p`, [approvalRequestId]);
   approvedApply = approval.rows[0];
   if (!approvedApply || approvedApply.status !== 'approved' || !approvedApply.not_expired || approvedApply.approved_apply_request_id !== approvalRequestId || approvedApply.mode !== 'apply' || !approvedApply.apply_enabled || !approvedApply.enabled || Number(approvedApply.policy_version) !== Number(approvedApply.current_policy_version) || (approvedApply.require_two_person_approval && approvedApply.requested_by === approvedApply.approved_by) || approvedApply.findings_fingerprint !== expectedFingerprint) throw new Error('APPLY_APPROVAL_NOT_CURRENT_OR_VALID');
  }
  const candidates = await client.query(`SELECT finding_id FROM (SELECT DISTINCT finding_id FROM identity.notification_oncall_worker_health_incident_events WHERE recovery_progress_cycle_id IS NOT NULL AND event_type IN (${placeholders}) UNION SELECT DISTINCT finding_id FROM identity.notification_oncall_recovery_progress_cycles) candidates WHERE ($${eventTypes.length+1}::uuid IS NULL OR finding_id>$${eventTypes.length+1}::uuid) ORDER BY finding_id LIMIT $${eventTypes.length+2}`,[...eventTypes,afterFindingId,limit]);
  metrics.nextFindingId = candidates.rows.length === limit ? candidates.rows[candidates.rows.length-1].finding_id : null;
  const locked = [];
  for (const row of candidates.rows) {
   const result = await client.query('SELECT pg_try_advisory_xact_lock(hashtext($1::text),142) AS locked',[row.finding_id]);
   if (result.rows[0]?.locked) locked.push(row.finding_id); else metrics.skippedLocked++;
  }
  if (locked.length) {
   const sources = await client.query(`WITH source_events AS (
      SELECT e.cycle_id,e.finding_id,e.event_type,e.occurred_at
      FROM (SELECT recovery_progress_cycle_id AS cycle_id,finding_id,event_type,occurred_at FROM identity.notification_oncall_worker_health_incident_events
        WHERE recovery_progress_cycle_id IS NOT NULL AND event_type IN (${placeholders}) AND finding_id=ANY($${eventTypes.length+1}::uuid[])) e
    ), aggregated AS (
      SELECT cycle_id,finding_id,MIN(occurred_at) AS started_at,MAX(occurred_at) AS last_event_at,COUNT(*)::int AS event_count,
        MIN(occurred_at) FILTER(WHERE event_type='recovery_completed') AS recovered_at,
        MIN(occurred_at) FILTER(WHERE event_type='recovery_closure_verified') AS verified_at,
        MIN(occurred_at) FILTER(WHERE event_type='recovery_progress_escalation_exhausted') AS exhausted_at
      FROM source_events GROUP BY cycle_id,finding_id
    ), expected AS (
      SELECT a.*,
        (SELECT MIN(n.occurred_at) FROM source_events n WHERE n.finding_id=a.finding_id AND n.cycle_id<>a.cycle_id
          AND n.event_type='recovery_progress_updated' AND a.recovered_at IS NOT NULL AND a.verified_at IS NULL AND n.occurred_at>a.recovered_at) AS reopened_at,
        f.severity
      FROM aggregated a JOIN identity.notification_oncall_worker_health_findings f ON f.id=a.finding_id
    ), collisions AS (
      SELECT cycle_id,COUNT(DISTINCT finding_id)>1 AS collision FROM source_events GROUP BY cycle_id
    )
    SELECT x.*,COALESCE(k.collision,false) AS identity_collision,
      c.finding_id AS actual_finding_id,c.started_at AS actual_started_at,c.last_event_at AS actual_last_event_at,
      c.recovered_at AS actual_recovered_at,c.verified_at AS actual_verified_at,c.exhausted_at AS actual_exhausted_at,
      c.reopened_at AS actual_reopened_at,c.event_count AS actual_event_count,c.outcome AS actual_outcome,
      (c.cycle_id IS NULL OR c.finding_id IS DISTINCT FROM x.finding_id OR c.started_at IS DISTINCT FROM x.started_at OR
       c.last_event_at IS DISTINCT FROM x.last_event_at OR c.recovered_at IS DISTINCT FROM x.recovered_at OR
       c.verified_at IS DISTINCT FROM x.verified_at OR c.exhausted_at IS DISTINCT FROM x.exhausted_at OR
       c.reopened_at IS DISTINCT FROM x.reopened_at OR c.event_count IS DISTINCT FROM x.event_count OR
       c.outcome IS DISTINCT FROM CASE WHEN x.verified_at IS NOT NULL THEN 'verified'
         WHEN (SELECT MIN(n.occurred_at) FROM source_events n WHERE n.finding_id=x.finding_id AND n.cycle_id<>x.cycle_id
           AND n.event_type='recovery_progress_updated' AND x.recovered_at IS NOT NULL AND x.verified_at IS NULL AND n.occurred_at>x.recovered_at) IS NOT NULL THEN 'reopened'
         WHEN x.recovered_at IS NOT NULL THEN 'recovered'
         WHEN x.exhausted_at IS NOT NULL THEN 'exhausted' ELSE 'in_progress' END) AS has_drift
    FROM expected x LEFT JOIN identity.notification_oncall_recovery_progress_cycles c ON c.cycle_id=x.cycle_id
      LEFT JOIN collisions k ON k.cycle_id=x.cycle_id
    ORDER BY x.finding_id,x.started_at,x.cycle_id`,[...eventTypes,locked]);
   for (const row of sources.rows) {
    metrics.checked++;
    const expected = {findingId:row.finding_id,startedAt:row.started_at,lastEventAt:row.last_event_at,recoveredAt:row.recovered_at,verifiedAt:row.verified_at,exhaustedAt:row.exhausted_at,reopenedAt:row.reopened_at,eventCount:row.event_count,outcome:row.verified_at?'verified':row.reopened_at?'reopened':row.recovered_at?'recovered':row.exhausted_at?'exhausted':'in_progress'};
    const actual = row.actual_finding_id == null ? null : {findingId:row.actual_finding_id,startedAt:row.actual_started_at,lastEventAt:row.actual_last_event_at,recoveredAt:row.actual_recovered_at,verifiedAt:row.actual_verified_at,exhaustedAt:row.actual_exhausted_at,reopenedAt:row.actual_reopened_at,eventCount:row.actual_event_count,outcome:row.actual_outcome};
    const comparison = compareRecoveryProgressCycleProjection(expected,actual);
    const status = classifyRecoveryProgressCycleIntegrity({projection:comparison,sourceEventCount:Number(row.event_count),identityCollision:row.identity_collision});
    if (status==='consistent') {metrics.consistent++;continue;}
    if (status==='identity_collision') {
      metrics.identityCollisions++;
      await client.query(`INSERT INTO identity.notification_oncall_recovery_progress_cycle_reconciliation_audit(run_id,cycle_id,finding_id,action,mismatch,expected_snapshot,before_snapshot)
       VALUES($1,$2,$3,'identity_collision',$4::jsonb,$5::jsonb,$6::jsonb) ON CONFLICT(run_id,cycle_id,action) DO NOTHING`,[runId,row.cycle_id,row.finding_id,JSON.stringify({findingIds:'multiple source finding IDs share one cycle UUID'}),JSON.stringify(expected),actual?JSON.stringify(actual):null]);
      continue;
    }
    metrics.detected++;
    if (status==='missing_projection') metrics.missing++; else metrics.drifted++;
    const mismatch = comparison.differences;
    await client.query(`INSERT INTO identity.notification_oncall_recovery_progress_cycle_reconciliation_audit(run_id,cycle_id,finding_id,action,mismatch,before_snapshot,expected_snapshot)
      VALUES($1,$2,$3,'detected',$4::jsonb,$5::jsonb,$6::jsonb) ON CONFLICT(run_id,cycle_id,action) DO NOTHING`,[runId,row.cycle_id,row.finding_id,JSON.stringify(mismatch),actual?JSON.stringify(actual):null,JSON.stringify(expected)]);
    if (apply) {
      await client.query(`INSERT INTO identity.notification_oncall_recovery_progress_cycles
        (cycle_id,finding_id,severity,outcome,started_at,last_event_at,recovered_at,verified_at,exhausted_at,reopened_at,event_count,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
        ON CONFLICT(cycle_id) DO UPDATE SET finding_id=EXCLUDED.finding_id,outcome=EXCLUDED.outcome,started_at=EXCLUDED.started_at,
          last_event_at=EXCLUDED.last_event_at,recovered_at=EXCLUDED.recovered_at,verified_at=EXCLUDED.verified_at,
          exhausted_at=EXCLUDED.exhausted_at,reopened_at=EXCLUDED.reopened_at,event_count=EXCLUDED.event_count,updated_at=now()`,
        [row.cycle_id,row.finding_id,row.severity,expected.outcome,row.started_at,row.last_event_at,row.recovered_at,row.verified_at,row.exhausted_at,row.reopened_at,row.event_count]);
      await client.query(`INSERT INTO identity.notification_oncall_recovery_progress_cycle_reconciliation_audit(run_id,cycle_id,finding_id,action,mismatch,before_snapshot,expected_snapshot)
        VALUES($1,$2,$3,'repaired',$4::jsonb,$5::jsonb,$6::jsonb) ON CONFLICT(run_id,cycle_id,action) DO NOTHING`,[runId,row.cycle_id,row.finding_id,JSON.stringify(mismatch),actual?JSON.stringify(actual):null,JSON.stringify(expected)]);
      metrics.repaired++;
    }
   }
   const orphanPlaceholders = eventTypes.map((_,i)=>`$${i+2}`).join(',');
   const orphans = await client.query(`SELECT c.cycle_id,c.finding_id,c.outcome,c.event_count FROM identity.notification_oncall_recovery_progress_cycles c
     WHERE c.finding_id=ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM identity.notification_oncall_worker_health_incident_events e
       WHERE e.finding_id=c.finding_id AND e.recovery_progress_cycle_id=c.cycle_id AND e.event_type IN (${orphanPlaceholders}))`,[locked,...eventTypes]);
   for (const row of orphans.rows) {
    metrics.orphaned++;
    await client.query(`INSERT INTO identity.notification_oncall_recovery_progress_cycle_reconciliation_audit(run_id,cycle_id,finding_id,action,mismatch,before_snapshot)
      VALUES($1,$2,$3,'orphan_projection',$4::jsonb,$5::jsonb) ON CONFLICT(run_id,cycle_id,action) DO NOTHING`,[runId,row.cycle_id,row.finding_id,JSON.stringify({reason:'projection has no matching immutable source events',outcome:row.outcome,eventCount:row.event_count}),JSON.stringify(row)]);
   }
  }
  const summary=summarizeRecoveryProgressCycleReconciliation([
   ...Array(metrics.consistent).fill({status:'consistent'}),...Array(metrics.missing).fill({status:'missing_projection'}),
   ...Array(metrics.drifted).fill({status:'projection_drift'}),...Array(metrics.orphaned).fill({status:'orphan_projection'}),
   ...Array(metrics.identityCollisions).fill({status:'identity_collision'})]);
  metrics.summary=summary;
  if(apply){
   const actualFingerprint=fingerprintCycleReconciliationFindings(metrics);
   const actualRepairCount=cycleReconciliationExpectedRepairCount(metrics);
   if(actualFingerprint!==expectedFingerprint||actualRepairCount!==Number(approvedApply.expected_repair_count))throw new Error('APPROVED_RECONCILIATION_FINDINGS_CHANGED');
   const stillValid=await client.query(`SELECT a.status='approved' AND a.expires_at>clock_timestamp() AND a.findings_fingerprint=$2 AND a.expected_repair_count=$3 AND p.approved_apply_request_id=a.request_id AND p.policy_version=a.policy_version AND p.mode='apply' AND p.apply_enabled AND p.enabled AS valid FROM identity.notification_oncall_cycle_reconciliation_apply_approvals a CROSS JOIN identity.notification_oncall_cycle_reconciliation_policy p WHERE a.request_id=$1 AND p.singleton=true`,[approvalRequestId,expectedFingerprint,actualRepairCount]);
   if(stillValid.rows[0]?.valid!==true)throw new Error('APPLY_APPROVAL_EXPIRED_OR_INVALIDATED_BEFORE_COMMIT');
  }
  await client.query('COMMIT');
 } catch(error) { try { await client.query('ROLLBACK'); } catch {} throw error; }
 finally { client.release(); }
 process.stdout.write(JSON.stringify({event:'oncall_recovery_progress_cycle_reconciliation',...metrics,mutated:apply,customerNotifications:0})+'\n');
} finally { await pool.end(); }
