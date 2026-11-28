import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { classifyCycleReconciliationHealth, normalizeCycleReconciliationOperationsPolicy, selectCycleReconciliationMode, shouldRunCycleReconciliation, fingerprintCycleReconciliationFindings, cycleReconciliationExpectedRepairCount, classifyCycleReconciliationRepairOutcome } from '../src/notifications/notification-oncall-cycle-reconciliation-operations-contract.mjs';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const runId = randomUUID();
const workerPath = new URL('./notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs', import.meta.url);
const execute = (mode, expectedFingerprint = null, approvalRequestId = null) => {
 const args = [workerPath.pathname]; if (mode === 'apply') args.push('--apply');
 const workerEnv = { ...process.env }; if (mode === 'apply' && expectedFingerprint) workerEnv.ONCALL_RECOVERY_CYCLE_RECONCILE_EXPECTED_FINGERPRINT = expectedFingerprint; if (mode === 'apply' && approvalRequestId) workerEnv.ONCALL_RECOVERY_CYCLE_RECONCILE_APPROVAL_REQUEST_ID = approvalRequestId;
 const child = spawnSync(process.execPath, args, { encoding: 'utf8', env: workerEnv, timeout: Number(process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_TIMEOUT_MS) || 300000, maxBuffer: 8 * 1024 * 1024 });
 const output = String(child.stdout ?? '').trim().split('\n').filter(Boolean).at(-1) ?? '';
 let metrics = {}; try { metrics = JSON.parse(output); } catch { metrics = { outputTail: output.slice(-2000) }; }
 const failed = child.error || child.status !== 0 || metrics.event !== 'oncall_recovery_progress_cycle_reconciliation';
 return { child, metrics, failed };
};
let client;
try {
 client = await pool.connect();
 await client.query('SELECT pg_advisory_lock(hashtext($1::text),143)', ['oncall-cycle-reconciliation-scheduler']);
 await client.query('SELECT pg_advisory_lock(hashtext($1::text),144)', ['oncall-cycle-reconciliation-policy']);
 const policyResult = await client.query(`SELECT enabled,interval_minutes AS "intervalMinutes",mode,apply_enabled AS "applyEnabled",stale_run_minutes AS "staleRunMinutes",warning_issue_threshold AS "warningIssueThreshold",critical_issue_threshold AS "criticalIssueThreshold",manual_requested_at AS "manualRequestedAt",manual_requested_by AS "manualRequestedBy",policy_version AS "policyVersion",require_two_person_approval AS "requireTwoPersonApproval",approved_apply_request_id AS "approvedApplyRequestId" FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true`);
 const policy = normalizeCycleReconciliationOperationsPolicy(policyResult.rows[0] ?? {});
 const nowResult = await client.query('SELECT now() AS now'); const now = nowResult.rows[0].now;
 const expiredApprovals = await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_apply_approvals SET status='expired' WHERE status IN ('pending','approved') AND expires_at<=now() RETURNING request_id`);
 for (const row of expiredApprovals.rows) await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET approved_apply_request_id=NULL,updated_at=now() WHERE singleton=true AND approved_apply_request_id=$1`, [row.request_id]);
 const stale = await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_runs SET status='stale',health_status='stale',finished_at=now(),duration_ms=GREATEST(0,(EXTRACT(EPOCH FROM (now()-started_at))*1000)::bigint),error_code='STALE_RUN_TIMEOUT',error_class='SchedulerRecovery' WHERE status='running' AND started_at < now()-($1::int * INTERVAL '1 minute') RETURNING run_id`, [policy.staleRunMinutes]);
 for (const row of stale.rows) await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'run_marked_stale',$2::jsonb)`, [row.run_id, JSON.stringify({ staleRunMinutes: policy.staleRunMinutes })]);
 const interruptedAttempts = await client.query(`UPDATE identity.notification_oncall_reconciliation_verification_attempts a
  SET status='interrupted',completed_at=now(),error_code='VERIFICATION_SCHEDULER_RUN_INTERRUPTED'
  FROM identity.notification_oncall_cycle_reconciliation_runs r
  WHERE a.scheduler_run_id=r.run_id AND a.status='running' AND r.status='stale'
  RETURNING a.id,a.apply_run_id AS "applyRunId",a.scheduler_run_id AS "schedulerRunId"`);
 for (const attempt of interruptedAttempts.rows) {
  await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,apply_run_id,event_type,details) VALUES($1,$2,'interrupted',$3::jsonb)`, [attempt.id,attempt.applyRunId,JSON.stringify({schedulerRunId:attempt.schedulerRunId,reason:'scheduler_run_stale'})]);
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'verification_attempt_interrupted',$2::jsonb)`, [attempt.applyRunId,JSON.stringify({attemptId:attempt.id,schedulerRunId:attempt.schedulerRunId})]);
 }
 const recoveredFollowups = await client.query(`UPDATE identity.notification_oncall_reconciliation_followup_queue q
  SET status=CASE WHEN r.status='succeeded' THEN 'completed' ELSE 'failed' END,
      completed_at=COALESCE(r.finished_at,now()),
      error_code=CASE WHEN r.status='succeeded' THEN NULL ELSE COALESCE(r.error_code,'FOLLOWUP_SCHEDULER_RUN_STALE') END,
      updated_at=now()
  FROM identity.notification_oncall_cycle_reconciliation_runs r
  WHERE q.scheduler_run_id=r.run_id AND q.status='processing' AND r.status IN ('succeeded','failed','stale')
  RETURNING q.id,q.apply_run_id AS "applyRunId",q.scheduler_run_id AS "schedulerRunId",q.status,q.error_code AS "errorCode"`);
 for (const row of recoveredFollowups.rows) {
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,$2,$3::jsonb)`,
   [row.applyRunId, row.status === 'completed' ? 'followup_completed' : 'followup_failed', JSON.stringify({ queueId: row.id, schedulerRunId: row.schedulerRunId, recoveredAfterRestart: true, errorCode: row.errorCode })]);
 }
 const verificationRetryResult = await client.query(`SELECT a.id,a.apply_run_id AS "applyRunId",a.approval_request_id AS "approvalRequestId",
   a.approved_findings_fingerprint AS "approvedFindingsFingerprint",a.apply_metrics AS "applyMetrics",a.attempt_number AS "attemptNumber"
  FROM identity.notification_oncall_reconciliation_verification_attempts a
  WHERE a.status IN ('failed','interrupted') AND a.retry_requested_at IS NOT NULL
  ORDER BY a.retry_requested_at,a.created_at FOR UPDATE SKIP LOCKED LIMIT 1`);
 const verificationRetryItem = verificationRetryResult.rows[0] ?? null;
 const last = await client.query(`SELECT started_at FROM identity.notification_oncall_cycle_reconciliation_runs WHERE status IN ('running','succeeded','failed','stale') ORDER BY started_at DESC LIMIT 1`);
 const manualRequestedAt = policyResult.rows[0]?.manualRequestedAt ?? null;
 const followupQueueResult = await client.query(`SELECT id,apply_run_id AS "applyRunId",review_id AS "reviewId" FROM identity.notification_oncall_reconciliation_followup_queue WHERE status='queued' ORDER BY queued_at,id FOR UPDATE SKIP LOCKED LIMIT 1`);
 const followupQueueItem = followupQueueResult.rows[0] ?? null;
 const approvalResult = policyResult.rows[0]?.approvedApplyRequestId ? await client.query(`SELECT request_id AS "requestId",dry_run_run_id AS "dryRunRunId",findings_fingerprint AS fingerprint,expected_repair_count AS "expectedRepairCount",requested_by AS "requestedBy",approved_by AS "approvedBy",policy_version AS "policyVersion",status,expires_at AS "expiresAt" FROM identity.notification_oncall_cycle_reconciliation_apply_approvals WHERE request_id=$1 AND status='approved' AND expires_at>now() AND approved_by IS NOT NULL AND (NOT $2::boolean OR approved_by<>requested_by)`, [policyResult.rows[0].approvedApplyRequestId, policy.requireTwoPersonApproval]) : { rows: [] };
 const approved = approvalResult.rows[0] ?? null;
 const due = approved ? { run: policy.enabled, reason: policy.enabled ? 'approved_apply_request' : 'disabled' } : verificationRetryItem ? { run: policy.enabled, reason: policy.enabled ? 'verification_retry' : 'disabled' } : (followupQueueItem || manualRequestedAt) ? { run: policy.enabled, reason: policy.enabled ? (followupQueueItem ? 'repair_outcome_followup' : 'manual_request') : 'disabled' } : shouldRunCycleReconciliation({ enabled: policy.enabled, lastStartedAt: last.rows[0]?.started_at ?? null, now, intervalMinutes: policy.intervalMinutes });
 if (!due.run) {
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_runs(run_id,status,mode,trigger_source,finished_at,duration_ms,health_status,metrics) VALUES($1,'skipped','dry_run','scheduler',now(),0,$2,$3::jsonb)`, [runId, policy.enabled ? 'healthy' : 'disabled', JSON.stringify({ reason: due.reason, intervalMinutes: policy.intervalMinutes })]);
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'run_skipped',$2::jsonb)`, [runId, JSON.stringify({ reason: due.reason })]);
  process.stdout.write(JSON.stringify({ event: 'oncall_cycle_reconciliation_scheduler', runId, status: 'skipped', reason: due.reason, nextIntervalMinutes: policy.intervalMinutes }) + '\n');
 } else {
  const environmentAllowsApply = process.env.ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY === 'true';
  const configuredMode = selectCycleReconciliationMode(policy, environmentAllowsApply);
  let mode = configuredMode === 'apply' && approved ? 'apply' : 'dry_run';
  if (policy.mode === 'apply' && policy.applyEnabled && mode === 'dry_run') await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'policy_blocked_apply',$2::jsonb)`, [runId, JSON.stringify({ reason: !environmentAllowsApply ? 'environment apply gate is closed' : 'two-person dry-run-bound approval is required' })]);
  let preflightMetrics = null; let preflightExecution = null;
  if (mode === 'apply') {
   const preflight = execute('dry_run');
   preflightExecution = preflight; preflightMetrics = preflight.metrics;
   const actualFingerprint = fingerprintCycleReconciliationFindings(preflight.metrics);
   const actualRepairCount = cycleReconciliationExpectedRepairCount(preflight.metrics);
   const matches = !preflight.failed && actualFingerprint === approved.fingerprint && actualRepairCount === Number(approved.expectedRepairCount) && Number(approved.policyVersion) === Number(policyResult.rows[0].policyVersion);
   if (!matches) {
    mode = 'dry_run';
    await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_apply_approvals SET status='stale' WHERE request_id=$1 AND status='approved'`, [approved.requestId]);
    await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET approved_apply_request_id=NULL,updated_at=now() WHERE singleton=true AND approved_apply_request_id=$1`, [approved.requestId]);
    await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'apply_blocked_stale_findings',$2::jsonb)`, [runId, JSON.stringify({ requestId: approved.requestId, expectedRepairCount: Number(approved.expectedRepairCount), actualRepairCount, expectedFingerprint: approved.fingerprint, actualFingerprint, preflightFailed: preflight.failed })]);
   }
  }
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_runs(run_id,status,mode,trigger_source,health_status,metrics) VALUES($1,'running',$2,$4,'unknown',$3::jsonb)`, [runId, mode, JSON.stringify({ intervalMinutes: policy.intervalMinutes, triggerReason: due.reason, requestedBy: policyResult.rows[0]?.manualRequestedBy ?? null, approvalRequestId: mode === 'apply' ? approved?.requestId ?? null : null }), approved && mode === 'apply' ? 'manual' : manualRequestedAt ? 'manual' : 'scheduler']);
  if (manualRequestedAt) await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET manual_requested_at=NULL,manual_requested_by=NULL WHERE singleton=true AND manual_requested_at=$1`, [manualRequestedAt]);
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'run_started',$2::jsonb)`, [runId, JSON.stringify({ mode, intervalMinutes: policy.intervalMinutes, approvalRequestId: mode === 'apply' ? approved?.requestId ?? null : null })]);
  if (followupQueueItem && due.reason === 'repair_outcome_followup') {
   await client.query(`UPDATE identity.notification_oncall_reconciliation_followup_queue SET status='processing',started_at=now(),scheduler_run_id=$2,updated_at=now() WHERE id=$1 AND status='queued'`, [followupQueueItem.id, runId]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'followup_started',$2::jsonb)`, [followupQueueItem.applyRunId, JSON.stringify({ queueId: followupQueueItem.id, schedulerRunId: runId, reviewId: followupQueueItem.reviewId })]);
  }
  let execution;
  if (preflightExecution && mode === 'dry_run') execution = preflightExecution;
  else execution = execute(mode, mode === 'apply' ? approved?.fingerprint ?? null : null, mode === 'apply' ? approved?.requestId ?? null : null);
  const { child, metrics } = execution;
  const failed = execution.failed;
  let postApplyVerification = null;
  let health = failed ? 'failed' : classifyCycleReconciliationHealth(metrics, policy);
  const status = failed ? 'failed' : 'succeeded';
  let errorCode = child.error ? 'WORKER_SPAWN_FAILED' : failed ? `WORKER_EXIT_${child.status ?? 'UNKNOWN'}` : null;
  if (mode === 'apply' && !failed && approved) {
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'post_apply_verification_started',$2::jsonb)`, [runId, JSON.stringify({ approvalRequestId: approved.requestId, approvedRepairCount: Number(approved.expectedRepairCount) })]);
   const verificationStartedAt = new Date();
   const verificationStartedMs = Date.now();
   const attemptRows = await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempts
    (apply_run_id,approval_request_id,scheduler_run_id,attempt_number,approved_findings_fingerprint,apply_metrics)
    VALUES($1,$2,$3,(SELECT COALESCE(MAX(attempt_number),0)+1 FROM identity.notification_oncall_reconciliation_verification_attempts WHERE apply_run_id=$1),$4,$5::jsonb)
    RETURNING id,attempt_number AS "attemptNumber"`, [runId,approved.requestId,runId,approved.fingerprint,JSON.stringify(metrics)]);
   const verificationAttempt = attemptRows.rows[0];
   await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,apply_run_id,event_type,details) VALUES($1,$2,'started',$3::jsonb)`, [verificationAttempt.id,runId,JSON.stringify({ attemptNumber:verificationAttempt.attemptNumber,schedulerRunId:runId })]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'verification_attempt_started',$2::jsonb)`, [runId,JSON.stringify({ attemptId:verificationAttempt.id,attemptNumber:verificationAttempt.attemptNumber })]);
   const verification = execute('dry_run');
   const verificationMetrics = verification.metrics ?? {};
   let normalizedVerificationMetrics = null; let evidenceSha256 = null; let metricValidationError = null;
   try { normalizedVerificationMetrics = normalizeVerificationMetrics(verificationMetrics); evidenceSha256 = stableVerificationEvidence(verificationMetrics).sha256; }
   catch (error) { metricValidationError = error.message; }
   const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   const verificationRunId = uuidPattern.test(String(verificationMetrics.runId ?? '')) ? verificationMetrics.runId : randomUUID();
   const verificationFailed = verification.failed || verificationMetrics.event !== 'oncall_recovery_progress_cycle_reconciliation' || Boolean(metricValidationError);
   const verificationError = verificationFailed ? (metricValidationError ? 'POST_VERIFY_METRICS_INVALID' : verification.child.error ? 'POST_VERIFY_WORKER_SPAWN_FAILED' : `POST_VERIFY_WORKER_EXIT_${verification.child.status ?? 'UNKNOWN'}`) : null;
   const residualMissing = normalizedVerificationMetrics?.missing ?? 0;
   const residualDrifted = normalizedVerificationMetrics?.drifted ?? 0;
   const residualOrphaned = normalizedVerificationMetrics?.orphaned ?? 0;
   const residualCollisions = normalizedVerificationMetrics?.identityCollisions ?? 0;
   const classification = classifyCycleReconciliationRepairOutcome({
    approvedRepairCount: Number(approved.expectedRepairCount), repairedCount: Number(metrics.repaired ?? 0),
    postVerificationSucceeded: !verificationFailed, residualMissingCount: residualMissing,
    residualDriftedCount: residualDrifted, residualOrphanCount: residualOrphaned,
    residualIdentityCollisionCount: residualCollisions,
   });
   const postFingerprint = fingerprintCycleReconciliationFindings(verificationMetrics);
   const verificationHealth = verificationFailed ? 'failed' : classifyCycleReconciliationHealth(verificationMetrics, policy);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_runs(run_id,status,mode,trigger_source,started_at,finished_at,duration_ms,health_status,metrics,error_code,error_class)
    VALUES($1,$2,'dry_run','scheduler',$7,now(),$8,$3,$4::jsonb,$5,$6)
    ON CONFLICT(run_id) DO NOTHING`, [verificationRunId, verificationFailed ? 'failed' : 'succeeded', verificationHealth, JSON.stringify({ ...verificationMetrics, verificationForApplyRunId: runId }), verificationError, verificationFailed ? (verification.child.error?.name ?? 'PostApplyVerificationFailure') : null, verificationStartedAt, Math.max(0, Date.now() - verificationStartedMs)]);
   await client.query(`UPDATE identity.notification_oncall_reconciliation_verification_attempts
    SET verification_run_id=$2,status=$3,verification_findings_fingerprint=$4,evidence_sha256=$5,
        verification_metrics=$6::jsonb,error_code=$7,completed_at=now()
    WHERE id=$1 AND status='running'`, [verificationAttempt.id,verificationRunId,verificationFailed?'failed':'succeeded',postFingerprint,evidenceSha256,JSON.stringify(verificationMetrics),verificationError]);
   await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,apply_run_id,event_type,details) VALUES($1,$2,$3,$4::jsonb)`, [verificationAttempt.id,runId,verificationFailed?'failed':'succeeded',JSON.stringify({ verificationRunId,evidenceSha256,verificationError,metricValidationError })]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,$2,$3::jsonb)`, [runId,verificationFailed?'verification_attempt_failed':'verification_attempt_completed',JSON.stringify({ attemptId:verificationAttempt.id,verificationRunId,evidenceSha256,verificationError })]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_repair_outcomes
    (apply_run_id,approval_request_id,verification_run_id,outcome,approved_repair_count,repaired_count,residual_missing_count,residual_drifted_count,residual_orphan_count,residual_identity_collision_count,approved_findings_fingerprint,post_verification_fingerprint,apply_metrics,verification_metrics,error_code)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15)
    ON CONFLICT(apply_run_id) DO NOTHING`, [runId, approved.requestId, verificationRunId, classification.outcome, Number(approved.expectedRepairCount), Number(metrics.repaired ?? 0), residualMissing, residualDrifted, residualOrphaned, residualCollisions, approved.fingerprint, postFingerprint, JSON.stringify(metrics), JSON.stringify(verificationMetrics), verificationError]);
   const discrepancyCounts = [['missing', residualMissing], ['drifted', residualDrifted], ['orphaned', residualOrphaned], ['identity_collision', residualCollisions]];
   for (const [discrepancyType, detectedCount] of discrepancyCounts) {
    if (detectedCount > 0) await client.query(`INSERT INTO identity.notification_oncall_reconciliation_discrepancy_cases(apply_run_id,verification_run_id,discrepancy_type,detected_count) VALUES($1,$2,$3,$4) ON CONFLICT(apply_run_id,discrepancy_type) DO NOTHING`, [runId, verificationRunId, discrepancyType, detectedCount]);
   }
   postApplyVerification = { outcome: classification.outcome, reason: classification.reason, verificationRunId, approvedRepairCount: Number(approved.expectedRepairCount), repairedCount: Number(metrics.repaired ?? 0), residualMissing, residualDrifted, residualOrphaned, residualCollisions, errorCode: verificationError };
   if (classification.outcome === 'verified') {
    await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'post_apply_verification_completed',$2::jsonb)`, [runId, JSON.stringify(postApplyVerification)]);
   } else {
    health = 'critical';
    errorCode = verificationFailed ? 'POST_APPLY_VERIFICATION_FAILED' : 'POST_APPLY_REPAIR_PARTIAL';
    await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'post_apply_verification_failed',$2::jsonb)`, [runId, JSON.stringify(postApplyVerification)]);
   }
  }
  if (mode === 'apply' && failed && String(child.stderr ?? '').includes('APPROVED_RECONCILIATION_FINDINGS_CHANGED') && approved) {
   await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_apply_approvals SET status='stale' WHERE request_id=$1 AND status='approved'`, [approved.requestId]);
   await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET approved_apply_request_id=NULL,updated_at=now() WHERE singleton=true AND approved_apply_request_id=$1`, [approved.requestId]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'apply_blocked_stale_findings',$2::jsonb)`, [runId, JSON.stringify({ requestId: approved.requestId, reason: 'apply worker transaction rejected a changed findings fingerprint' })]);
  }
  await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_runs SET status=$2,finished_at=now(),duration_ms=GREATEST(0,(EXTRACT(EPOCH FROM (now()-started_at))*1000)::bigint),health_status=$3,metrics=$4::jsonb,error_code=$5,error_class=$6 WHERE run_id=$1`, [runId, status, health, JSON.stringify({ ...metrics, approvalPreflight: Boolean(preflightMetrics), approvalRequestId: mode === 'apply' ? approved?.requestId ?? null : null, postApplyVerification }), errorCode, failed ? child.error?.name ?? 'ReconciliationWorkerFailure' : null]);
  if (followupQueueItem && due.reason === 'repair_outcome_followup') {
   await client.query(`UPDATE identity.notification_oncall_reconciliation_followup_queue SET status=$2,completed_at=now(),error_code=$3,updated_at=now() WHERE id=$1 AND status='processing'`, [followupQueueItem.id, failed ? 'failed' : 'completed', errorCode]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,$2,$3::jsonb)`, [followupQueueItem.applyRunId, failed ? 'followup_failed' : 'followup_completed', JSON.stringify({ queueId: followupQueueItem.id, schedulerRunId: runId, followupStatus: failed ? 'failed' : 'completed', errorCode })]);
  }
  if (verificationRetryItem && due.reason === 'verification_retry') {
   const approvalRows = await client.query(`SELECT expected_repair_count AS "expectedRepairCount" FROM identity.notification_oncall_cycle_reconciliation_apply_approvals WHERE request_id=$1`, [verificationRetryItem.approvalRequestId]);
   const expectedRepairCount = Number(approvalRows.rows[0]?.expectedRepairCount ?? 0);
   const nextAttemptRows = await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempts
    (apply_run_id,approval_request_id,scheduler_run_id,attempt_number,approved_findings_fingerprint,apply_metrics)
    VALUES($1,$2,$3,(SELECT COALESCE(MAX(attempt_number),0)+1 FROM identity.notification_oncall_reconciliation_verification_attempts WHERE apply_run_id=$1),$4,$5::jsonb)
    RETURNING id,attempt_number AS "attemptNumber"`,
    [verificationRetryItem.applyRunId,verificationRetryItem.approvalRequestId,runId,verificationRetryItem.approvedFindingsFingerprint,JSON.stringify(verificationRetryItem.applyMetrics)]);
   const retryAttempt = nextAttemptRows.rows[0];
   await client.query(`UPDATE identity.notification_oncall_reconciliation_verification_attempts SET retry_requested_at=NULL,retry_requested_by=NULL WHERE id=$1`,[verificationRetryItem.id]);
   await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,apply_run_id,event_type,details) VALUES($1,$2,'started',$3::jsonb)`,
    [retryAttempt.id,verificationRetryItem.applyRunId,JSON.stringify({ retryOfAttemptId:verificationRetryItem.id,attemptNumber:retryAttempt.attemptNumber,schedulerRunId:runId })]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,'verification_attempt_started',$2::jsonb)`,
    [verificationRetryItem.applyRunId,JSON.stringify({ attemptId:retryAttempt.id,retryOfAttemptId:verificationRetryItem.id,attemptNumber:retryAttempt.attemptNumber })]);
   const retryStartedAt=new Date(); const retryStartedMs=Date.now();
   const retryExecution=execute('dry_run'); const retryMetrics=retryExecution.metrics??{};
   let retryEvidence=null; let retryNormalized=null; let retryValidationError=null;
   try { retryNormalized=normalizeVerificationMetrics(retryMetrics); retryEvidence=stableVerificationEvidence(retryMetrics); } catch(error) { retryValidationError=error.message; }
   const retryFailed=retryExecution.failed||retryMetrics.event!=='oncall_recovery_progress_cycle_reconciliation'||Boolean(retryValidationError);
   const retryRunId=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(retryMetrics.runId??''))?retryMetrics.runId:randomUUID();
   const retryError=retryFailed?(retryValidationError?'POST_VERIFY_METRICS_INVALID':retryExecution.child.error?'POST_VERIFY_WORKER_SPAWN_FAILED':`POST_VERIFY_WORKER_EXIT_${retryExecution.child.status??'UNKNOWN'}`):null;
   const retryFingerprint=fingerprintCycleReconciliationFindings(retryMetrics);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_runs(run_id,status,mode,trigger_source,started_at,finished_at,duration_ms,health_status,metrics,error_code,error_class)
    VALUES($1,$2,'dry_run','scheduler',$7,now(),$8,$3,$4::jsonb,$5,$6) ON CONFLICT(run_id) DO NOTHING`,
    [retryRunId,retryFailed?'failed':'succeeded',retryFailed?'failed':classifyCycleReconciliationHealth(retryMetrics,policy),JSON.stringify({...retryMetrics,verificationForApplyRunId:verificationRetryItem.applyRunId,retryOfAttemptId:verificationRetryItem.id}),retryError,retryFailed?'PostApplyVerificationRetryFailure':null,retryStartedAt,Math.max(0,Date.now()-retryStartedMs)]);
   await client.query(`UPDATE identity.notification_oncall_reconciliation_verification_attempts SET verification_run_id=$2,status=$3,verification_findings_fingerprint=$4,evidence_sha256=$5,verification_metrics=$6::jsonb,error_code=$7,completed_at=now() WHERE id=$1 AND status='running'`,
    [retryAttempt.id,retryRunId,retryFailed?'failed':'succeeded',retryFingerprint,retryEvidence?.sha256??null,JSON.stringify(retryMetrics),retryError]);
   await client.query(`INSERT INTO identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,apply_run_id,event_type,details) VALUES($1,$2,$3,$4::jsonb)`,
    [retryAttempt.id,verificationRetryItem.applyRunId,retryFailed?'retry_failed':'retry_completed',JSON.stringify({retryRunId,evidenceSha256:retryEvidence?.sha256??null,errorCode:retryError})]);
   await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,$2,$3::jsonb)`,
    [verificationRetryItem.applyRunId,retryFailed?'verification_retry_failed':'verification_retry_completed',JSON.stringify({attemptId:retryAttempt.id,retryOfAttemptId:verificationRetryItem.id,retryRunId,evidenceSha256:retryEvidence?.sha256??null,errorCode:retryError})]);
   if (!retryFailed) {
    const residual=retryNormalized;
    const classification=classifyCycleReconciliationRepairOutcome({approvedRepairCount:expectedRepairCount,repairedCount:Number(verificationRetryItem.applyMetrics?.repaired??0),postVerificationSucceeded:true,residualMissingCount:residual.missing,residualDriftedCount:residual.drifted,residualOrphanCount:residual.orphaned,residualIdentityCollisionCount:residual.identityCollisions});
    await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_repair_outcomes
     (apply_run_id,approval_request_id,verification_run_id,outcome,approved_repair_count,repaired_count,residual_missing_count,residual_drifted_count,residual_orphan_count,residual_identity_collision_count,approved_findings_fingerprint,post_verification_fingerprint,apply_metrics,verification_metrics,error_code)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,NULL) ON CONFLICT(apply_run_id) DO NOTHING`,
     [verificationRetryItem.applyRunId,verificationRetryItem.approvalRequestId,retryRunId,classification.outcome,expectedRepairCount,Number(verificationRetryItem.applyMetrics?.repaired??0),residual.missing,residual.drifted,residual.orphaned,residual.identityCollisions,verificationRetryItem.approvedFindingsFingerprint,retryFingerprint,JSON.stringify(verificationRetryItem.applyMetrics),JSON.stringify(retryMetrics)]);
    const discrepancyCounts=[['missing',residual.missing],['drifted',residual.drifted],['orphaned',residual.orphaned],['identity_collision',residual.identityCollisions]];
    for(const [discrepancyType,detectedCount] of discrepancyCounts) if(detectedCount>0) await client.query(`INSERT INTO identity.notification_oncall_reconciliation_discrepancy_cases(apply_run_id,verification_run_id,discrepancy_type,detected_count) VALUES($1,$2,$3,$4) ON CONFLICT(apply_run_id,discrepancy_type) DO NOTHING`,[verificationRetryItem.applyRunId,retryRunId,discrepancyType,detectedCount]);
   }
  }
  const eventType = failed ? 'run_failed' : 'run_succeeded';
  await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,$2,$3::jsonb)`, [runId, eventType, JSON.stringify({ healthStatus: health, mode, metrics, errorCode, approvalRequestId: mode === 'apply' ? approved?.requestId ?? null : null })]);
  if (mode === 'apply' && !failed && approved) {
   await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_apply_approvals SET status='consumed',consumed_at=now() WHERE request_id=$1 AND status='approved'`, [approved.requestId]);
   await client.query(`UPDATE identity.notification_oncall_cycle_reconciliation_policy SET approved_apply_request_id=NULL,updated_at=now() WHERE singleton=true AND approved_apply_request_id=$1`, [approved.requestId]);
  }
  if (health === 'warning' || health === 'critical') await client.query(`INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details) VALUES($1,$2,$3::jsonb)`, [runId, health === 'critical' ? 'health_critical' : 'health_warning', JSON.stringify({ metrics })]);
  process.stdout.write(JSON.stringify({ event: 'oncall_cycle_reconciliation_scheduler', runId, status, mode, healthStatus: health, metrics, postApplyVerification, approvalRequestId: mode === 'apply' ? approved?.requestId ?? null : null, errorCode, stderrTail: String(child.stderr ?? '').slice(-2000) }) + '\n');
  if (failed) process.exitCode = 1;
 }
} finally {
 if (client) { try { await client.query('SELECT pg_advisory_unlock(hashtext($1::text),144)', ['oncall-cycle-reconciliation-policy']); } catch {} try { await client.query('SELECT pg_advisory_unlock(hashtext($1::text),143)', ['oncall-cycle-reconciliation-scheduler']); } catch {} client.release(); }
 await pool.end();
}
