import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
const bounded=(v:string|undefined,d:number,min:number,max:number)=>{const n=Number(v??d);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):d;};
const pollMs=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_POLL_MS,60000,10000,300000);
const batchSize=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_BATCH_SIZE,50,1,200);
const maxBatchesPerTenant=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_MAX_BATCHES_PER_TENANT,5,1,20);
const maxBatchesPerPoll=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_MAX_BATCHES_PER_POLL,500,1,2000);
const tenantPageSize=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_TENANT_PAGE_SIZE,200,20,1000);
const staleMinutes=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_STALE_MINUTES,10,2,120);
const tenantFailureAlertThreshold=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_TENANT_FAILURE_ALERT_THRESHOLD,5,1,1000);
const checkpointLeaseSeconds=bounded(process.env.COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_LEASE_SECONDS,900,60,3600);
const once=process.argv.includes("--once");let running=true;
process.once("SIGINT",()=>{running=false;});process.once("SIGTERM",()=>{running=false;});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
let tenantCursor:string|null=null;
let cursorLoaded=false;
let completedCycles=0;
let leaseGeneration=0;
let leaseAcquired=false;
const checkpointKey="commerce-dispute-evidence-dispatch-recovery";
const workerInstanceId=String(process.pid)+":"+randomUUID();
function classifyWorkerFailure(error:unknown){
 const message=String(error instanceof Error?error.message:error).slice(0,160);
 const known=[
  ["COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_MISSING","checkpoint_missing","integrity",false,true],
  ["COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_UPDATE_FAILED","checkpoint_update_failed","integrity",true,true],
  ["COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_ACQUIRE_FAILED","lease_acquire_failed","coordination",true,false],
  ["COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_LOST","lease_lost","coordination",true,false]
 ] as const;
 const match=known.find(([code])=>message.includes(code));
 if(match)return {failureCode:match[0],failureClass:match[2],retryable:match[3],actionRequired:match[4],error:message};
 return {failureCode:"COMMERCE_DISPUTE_EVIDENCE_RECOVERY_UNEXPECTED_FAILURE",failureClass:"unexpected",retryable:true,actionRequired:false,error:message};
}
async function acquireOrRenewLease(){
 const rows=await sequelize.query("UPDATE commerce.commerce_worker_checkpoints SET lease_owner=:owner,lease_expires_at=now()+make_interval(secs => :leaseSeconds),updated_at=now(),lease_generation=lease_generation+CASE WHEN lease_owner IS DISTINCT FROM :owner THEN 1 ELSE 0 END WHERE worker_key=:workerKey AND (lease_owner IS NULL OR lease_expires_at<=now() OR lease_owner=:owner) RETURNING lease_generation",{replacements:{owner:workerInstanceId,leaseSeconds:checkpointLeaseSeconds,workerKey:checkpointKey},type:QueryTypes.SELECT});
 if(!rows.length){
  const checkpoint=await sequelize.query<{lease_owner:string|null;lease_expires_at:Date|string|null}>(`SELECT lease_owner,lease_expires_at FROM commerce.commerce_worker_checkpoints WHERE worker_key=:workerKey`,{replacements:{workerKey:checkpointKey},type:QueryTypes.SELECT});
  if(!checkpoint.length)throw new Error("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_MISSING");
  const activeOwner=checkpoint[0].lease_owner;
  const expiresAt=checkpoint[0].lease_expires_at?new Date(checkpoint[0].lease_expires_at).getTime():0;
  if(activeOwner&&activeOwner!==workerInstanceId&&expiresAt>Date.now())return false;
  throw new Error("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_ACQUIRE_FAILED");
 }
 leaseGeneration=Number(rows[0].lease_generation);leaseAcquired=true;return true;
}
async function releaseWorkerLease(){
 if(!leaseAcquired)return;
 await sequelize.query("UPDATE commerce.commerce_worker_checkpoints SET lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE worker_key=:workerKey AND lease_owner=:owner",{replacements:{workerKey:checkpointKey,owner:workerInstanceId}});
 leaseAcquired=false;
}
async function loadTenantCursor(){
 const rows=await sequelize.query<{last_tenant_id:string|null}>(`SELECT last_tenant_id::text AS last_tenant_id,completed_cycles::text AS completed_cycles FROM commerce.commerce_worker_checkpoints WHERE worker_key=:workerKey`,{replacements:{workerKey:checkpointKey},type:QueryTypes.SELECT});
 if(!rows.length)throw new Error("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_MISSING");
 tenantCursor=rows[0].last_tenant_id;completedCycles=Number(rows[0].completed_cycles??0);cursorLoaded=true;
}
async function saveTenantCursor(){
 const rows=await sequelize.query(`UPDATE commerce.commerce_worker_checkpoints SET last_tenant_id=CAST(:cursor AS uuid),completed_cycles=completed_cycles+CASE WHEN CAST(:cursor AS uuid) IS NULL THEN 1 ELSE 0 END,updated_at=now() WHERE worker_key=:workerKey AND lease_owner=:owner AND lease_generation=:generation AND lease_expires_at>now() RETURNING worker_key`,{replacements:{cursor:tenantCursor,workerKey:checkpointKey,owner:workerInstanceId,generation:leaseGeneration},type:QueryTypes.SELECT});
 if(!rows.length)throw new Error("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_UPDATE_FAILED");
}
async function runOnce(){
 const pollId=randomUUID();
 const ownsLease=await acquireOrRenewLease();
 if(!ownsLease){process.stdout.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",processedAt:new Date().toISOString(),leaseAcquired:false,leaseHeld:true,checkpointLeaseSeconds})+"\n");return;}
 if(!cursorLoaded)await loadTenantCursor();
 let tenantCount=0,tenantEnumerationError:string|null=null,globalBatchLimitReached=false;
 let scanned=0,batches=0,tenantErrors=0,actionRequiredTenantErrors=0,legacySnapshotCount=0,snapshotBackedCount=0;const tenantFailureCounts:Record<string,number>={};const actionRequiredFailureCounts:Record<string,number>={};
 while(!tenantEnumerationError&&!globalBatchLimitReached){
  let tenants:{id:string}[]=[];
  try{tenants=await sequelize.query<{id:string}>(`SELECT id FROM tenant.tenants WHERE status='active' AND (:tenantCursor IS NULL OR id>CAST(:tenantCursor AS uuid)) ORDER BY id LIMIT :tenantPageSize`,{replacements:{tenantCursor,tenantPageSize},type:QueryTypes.SELECT});}
  catch(error){tenantEnumerationError=String(error instanceof Error?error.message:error).slice(0,160);break;}
  if(!tenants.length){if(tenantCursor!==null){tenantCursor=null;await saveTenantCursor();}break;}
  tenantCount+=tenants.length;
  for(const tenant of tenants){const batchesBeforeTenant=batches;try{
  for(let batch=0;batch<maxBatchesPerTenant;batch++){
  if(!await acquireOrRenewLease())throw new Error("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_LOST");
  if(batches>=maxBatchesPerPoll){globalBatchLimitReached=true;break;}
  const count=await withTenantTransaction(tenant.id,async tx=>{
   const rows=await sequelize.query<any>(`WITH stale AS (
    SELECT id,request_snapshot_sha256 AS snapshot_hash FROM commerce.order_dispute_evidence_submissions
    WHERE tenant_id=:tenantId AND status='dispatching'
     AND updated_at < now()-(:staleMinutes * interval '1 minute')
    ORDER BY updated_at,id LIMIT :batchSize FOR UPDATE SKIP LOCKED
   ), changed AS (
    UPDATE commerce.order_dispute_evidence_submissions s
    SET status='unknown',reason='DISPATCH_LEASE_EXPIRED_MANUAL_PROVIDER_REVIEW_REQUIRED',updated_at=now()
    FROM stale WHERE s.tenant_id=:tenantId AND s.id=stale.id AND s.status='dispatching'
    RETURNING s.id
   ) SELECT changed.id,stale.snapshot_hash FROM changed JOIN stale ON stale.id=changed.id`,
   {replacements:{tenantId:tenant.id,staleMinutes,batchSize},type:QueryTypes.SELECT,transaction:tx});
   for(const row of rows)await sequelize.query(`INSERT INTO commerce.order_dispute_evidence_submission_events
    (tenant_id,submission_id,event_type,detail) VALUES(:tenantId,:id,'provider_unknown',:detail)`,
    {replacements:{tenantId:tenant.id,id:row.id,detail:`Dispatch lease expired before durable provider outcome; automatic resend disabled because adapter idempotency is not declared. Manual provider review required. Snapshot SHA-256: ${row.snapshot_hash??"unavailable (legacy row)"}.`},transaction:tx});
   return {count:rows.length,legacy:rows.filter((row:any)=>!row.snapshot_hash).length,snapshotBacked:rows.filter((row:any)=>Boolean(row.snapshot_hash)).length};
  });batches++;scanned+=count.count;legacySnapshotCount+=count.legacy;snapshotBackedCount+=count.snapshotBacked;
  if(count.count===0)break;
  }
 }catch(error){tenantErrors++;const failure=classifyWorkerFailure(error);tenantFailureCounts[failure.failureCode]=(tenantFailureCounts[failure.failureCode]??0)+1;if(failure.actionRequired){actionRequiredTenantErrors++;actionRequiredFailureCounts[failure.failureCode]=(actionRequiredFailureCounts[failure.failureCode]??0)+1;}process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",outcome:"tenant_failed",tenantId:tenant.id,...failure})+"\n");
  if(!(globalBatchLimitReached&&batches===batchesBeforeTenant)){tenantCursor=tenant.id;await saveTenantCursor();}
  if(globalBatchLimitReached)break;
 }
  if(globalBatchLimitReached)break;
  if(tenants.length<tenantPageSize){tenantCursor=null;await saveTenantCursor();break;}
 }
 const tenantEnumerationFailure=tenantEnumerationError?classifyWorkerFailure(new Error(tenantEnumerationError)):null;
 const pollFailureRows=Object.entries(tenantFailureCounts).map(([failureCode,occurrences])=>({failureScope:"tenant",failureCode,occurrences,actionRequired:(actionRequiredFailureCounts[failureCode]??0)>0,actionRequiredOccurrences:actionRequiredFailureCounts[failureCode]??0}));
 if(tenantEnumerationFailure)pollFailureRows.push({failureScope:"tenant_enumeration",failureCode:tenantEnumerationFailure.failureCode,occurrences:1,actionRequired:tenantEnumerationFailure.actionRequired,actionRequiredOccurrences:tenantEnumerationFailure.actionRequired?1:0});
 for(const failure of pollFailureRows){
  const classified=classifyWorkerFailure(new Error(failure.failureCode));
  try{await sequelize.query(`INSERT INTO commerce.commerce_worker_failure_events
   (poll_id,worker_key,failure_scope,failure_code,failure_class,severity,action_required,occurrences,error_summary,details)
   VALUES(CAST(:pollId AS uuid),:workerKey,:failureScope,:failureCode,:failureClass,:severity,:actionRequired,:occurrences,:errorSummary,CAST(:details AS jsonb))
   ON CONFLICT(poll_id,failure_scope,failure_code) DO NOTHING`,
   {replacements:{pollId,workerKey:checkpointKey,failureScope:failure.failureScope,failureCode:failure.failureCode,failureClass:classified.failureClass,severity:failure.actionRequired?"critical":tenantErrors>=tenantFailureAlertThreshold?"warning":"info",actionRequired:failure.actionRequired,occurrences:failure.occurrences,errorSummary:failure.failureScope==="tenant_enumeration"?tenantEnumerationError:"Tenant recovery processing failed; inspect structured worker logs for tenant-specific context.",details:JSON.stringify({actionRequiredOccurrences:failure.actionRequiredOccurrences,tenantFailureAlertThreshold,leaseGeneration})}});}
  catch(error){process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",outcome:"failure_history_persist_failed",pollId,failureCode:failure.failureCode,error:String(error instanceof Error?error.message:error).slice(0,160)})+"\\n");}

  try{await sequelize.query(`INSERT INTO commerce.commerce_worker_failure_incidents
   (worker_key,failure_scope,failure_code,failure_class,severity,action_required,status,first_seen_at,last_seen_at,occurrences,last_poll_id,last_error_summary)
   VALUES(:workerKey,:failureScope,:failureCode,:failureClass,:severity,:actionRequired,'open',now(),now(),:occurrences,CAST(:pollId AS uuid),:errorSummary)
   ON CONFLICT(worker_key,failure_scope,failure_code) DO UPDATE SET
    failure_class=EXCLUDED.failure_class,severity=EXCLUDED.severity,action_required=EXCLUDED.action_required,
    status=CASE WHEN commerce.commerce_worker_failure_incidents.status='resolved' THEN 'open' ELSE commerce.commerce_worker_failure_incidents.status END,
    first_seen_at=CASE WHEN commerce.commerce_worker_failure_incidents.status='resolved' THEN now() ELSE commerce.commerce_worker_failure_incidents.first_seen_at END,
    acknowledged_at=CASE WHEN commerce.commerce_worker_failure_incidents.status='resolved' THEN NULL ELSE commerce.commerce_worker_failure_incidents.acknowledged_at END,
    acknowledged_by=CASE WHEN commerce.commerce_worker_failure_incidents.status='resolved' THEN NULL ELSE commerce.commerce_worker_failure_incidents.acknowledged_by END,
    resolved_at=NULL,resolved_by=NULL,last_seen_at=now(),occurrences=commerce.commerce_worker_failure_incidents.occurrences+EXCLUDED.occurrences,
    last_poll_id=EXCLUDED.last_poll_id,last_error_summary=EXCLUDED.last_error_summary,updated_at=now()`,
   {replacements:{workerKey:checkpointKey,failureScope:failure.failureScope,failureCode:failure.failureCode,failureClass:classified.failureClass,severity:failure.actionRequired?"critical":tenantErrors>=tenantFailureAlertThreshold?"warning":"info",actionRequired:failure.actionRequired,occurrences:failure.occurrences,pollId,errorSummary:failure.failureScope==="tenant_enumeration"?tenantEnumerationError:"Tenant recovery processing failed; inspect structured worker logs for tenant-specific context."}});}
  catch(error){process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",outcome:"failure_incident_upsert_failed",pollId,failureCode:failure.failureCode,error:String(error instanceof Error?error.message:error).slice(0,160)})+"\\n");}
 }
 let slaBreachesMarked=0;
 try{
  const breached=await sequelize.query(`UPDATE commerce.commerce_worker_failure_incidents
   SET sla_breached_at=now(),updated_at=now()
   WHERE status IN ('open','acknowledged') AND sla_due_at IS NOT NULL AND sla_due_at<=now() AND sla_breached_at IS NULL
   RETURNING id`);
  slaBreachesMarked=Array.isArray(breached[0])?breached[0].length:0;
 }catch(error){
  process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",outcome:"sla_breach_sweep_failed",error:String(error instanceof Error?error.message:error).slice(0,160)})+"\\n");
 }
 const summary={processedAt:new Date().toISOString(),pollIntervalMs:pollMs,leaseAcquired:true,leaseHeld:false,checkpointLeaseSeconds,leaseGeneration,cursorPresent:tenantCursor!==null,completedCycles,tenantPageSize,maxBatchesPerTenant,maxBatchesPerPoll,batches,globalBatchLimitReached,tenantCount,tenantEnumerationFailed:Boolean(tenantEnumerationError),tenantEnumerationError,tenantEnumerationFailure,scanned,legacySnapshotCount,snapshotBackedCount,tenantErrors,tenantFailureCounts,actionRequiredFailureCounts,tenantFailureAlertThreshold,tenantFailureAlert:tenantErrors>=tenantFailureAlertThreshold||tenantEnumerationFailure?.actionRequired===true,actionRequiredTenantErrors,tenantFailureAlertSeverity:actionRequiredTenantErrors>0||tenantEnumerationFailure?.actionRequired?"critical":tenantErrors>=tenantFailureAlertThreshold?"warning":"healthy",slaBreachesMarked,slaNotificationsQueued,staleMinutes};
 let slaNotificationsQueued=0;
 try{
  const queued=await sequelize.query(`INSERT INTO commerce.commerce_worker_failure_notification_outbox
   (incident_id,event_type,severity,recipient_scope,payload,status,available_at)
   SELECT id,'sla_breached',severity,'platform_operations',
    jsonb_build_object('incidentId',id,'workerKey',worker_key,'failureScope',failure_scope,'failureCode',failure_code,'severity',severity,'slaDueAt',sla_due_at,'slaBreachedAt',sla_breached_at,'assignedTo',assigned_to),
    'pending',now()
   FROM commerce.commerce_worker_failure_incidents
   WHERE status IN ('open','acknowledged') AND sla_breached_at IS NOT NULL
   ON CONFLICT(incident_id,event_type) DO NOTHING
   RETURNING id`);
  slaNotificationsQueued=Array.isArray(queued[0])?queued[0].length:0;
 }catch(error){
  process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",outcome:"sla_notification_enqueue_failed",error:String(error instanceof Error?error.message:error).slice(0,160)})+"\\n");
 }
 process.stdout.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",...summary})+"\n");
}
try{do{try{await runOnce();}catch(error){process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-dispatch-recovery",processedAt:new Date().toISOString(),outcome:"failed",leaseAcquired,leaseGeneration,...classifyWorkerFailure(error)})+"\n");}if(!once&&running)await sleep(pollMs);}while(!once&&running);}finally{try{await releaseWorkerLease();}finally{await sequelize.close();}}
