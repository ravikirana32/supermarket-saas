import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { createReplenishmentRun } from "./service.js";
import { createTransferOrder } from "../warehouse-ops/service.js";

export async function refreshSalesDemand(tenantId:string,warehouseId:string,lookbackDays=90) {
 return withTenantTransaction(tenantId,async transaction=>{
  await sequelize.query(`DELETE FROM replenishment.demand_daily WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId
    AND source IN ('pos','commerce') AND demand_date>=CURRENT_DATE-:lookbackDays::integer`,
   {replacements:{tenantId,warehouseId,lookbackDays},transaction});
  const pos=await sequelize.query<any>(
   `INSERT INTO replenishment.demand_daily(tenant_id,warehouse_id,variant_id,demand_date,source,quantity,revenue_minor)
    SELECT :tenantId,b.warehouse_id,bl.variant_id,b.posted_at::date,'pos',sum(bl.quantity),sum(bl.total_minor)
    FROM billing.bills b JOIN billing.bill_lines bl ON bl.bill_id=b.id AND bl.tenant_id=b.tenant_id
    WHERE b.tenant_id=:tenantId AND b.warehouse_id=:warehouseId AND b.status IN ('posted','partially_refunded')
      AND b.posted_at>=now()-(:lookbackDays||' days')::interval
    GROUP BY b.warehouse_id,bl.variant_id,b.posted_at::date
    ON CONFLICT(tenant_id,warehouse_id,variant_id,demand_date,source) DO UPDATE
      SET quantity=EXCLUDED.quantity,revenue_minor=EXCLUDED.revenue_minor RETURNING variant_id`,
   {replacements:{tenantId,warehouseId,lookbackDays},type:QueryTypes.SELECT,transaction});
  const commerce=await sequelize.query<any>(
   `INSERT INTO replenishment.demand_daily(tenant_id,warehouse_id,variant_id,demand_date,source,quantity,revenue_minor)
    SELECT :tenantId,o.warehouse_id,ol.variant_id,o.placed_at::date,'commerce',sum(ol.quantity),sum(ol.total_minor)
    FROM commerce.orders o JOIN commerce.order_lines ol ON ol.order_id=o.id AND ol.tenant_id=o.tenant_id
    WHERE o.tenant_id=:tenantId AND o.warehouse_id=:warehouseId
      AND o.status IN ('confirmed','processing','ready_for_pickup','out_for_delivery','completed')
      AND o.payment_status IN ('paid','pending_cod') AND o.placed_at>=now()-(:lookbackDays||' days')::interval
    GROUP BY o.warehouse_id,ol.variant_id,o.placed_at::date
    ON CONFLICT(tenant_id,warehouse_id,variant_id,demand_date,source) DO UPDATE
      SET quantity=EXCLUDED.quantity,revenue_minor=EXCLUDED.revenue_minor RETURNING variant_id`,
   {replacements:{tenantId,warehouseId,lookbackDays},type:QueryTypes.SELECT,transaction});
  const totals=await sequelize.query<any>(`SELECT count(*)::int AS observations,COALESCE(sum(quantity),0)::text AS units
   FROM replenishment.demand_daily WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND demand_date>=CURRENT_DATE-:lookbackDays::integer`,
   {replacements:{tenantId,warehouseId,lookbackDays},type:QueryTypes.SELECT,transaction});
  return {posRows:pos.length,commerceRows:commerce.length,...totals[0]};
 });
}

export async function createReplenishmentSchedule(tenantId:string,input:{warehouseId:string;scheduleCode:string;intervalHours:number;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`INSERT INTO replenishment.schedules(tenant_id,warehouse_id,schedule_code,interval_hours,created_by)
   SELECT :tenantId,w.id,:scheduleCode,:intervalHours,:actorUserId FROM store.warehouses w
   WHERE w.id=:warehouseId AND w.tenant_id=:tenantId AND w.status='active'
   ON CONFLICT(tenant_id,schedule_code) DO UPDATE SET warehouse_id=EXCLUDED.warehouse_id,interval_hours=EXCLUDED.interval_hours,enabled=true,updated_at=now()
   RETURNING id,warehouse_id,schedule_code,interval_hours,enabled,next_run_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length) throw Object.assign(new Error("ACTIVE_WAREHOUSE_NOT_FOUND"),{statusCode:404});return rows[0];
 });
}
export async function listReplenishmentSchedules(tenantId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT id,warehouse_id,schedule_code,enabled,interval_hours,next_run_at,last_run_at
  FROM replenishment.schedules WHERE tenant_id=:tenantId ORDER BY schedule_code`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction}));
}
export async function runDueSchedule(tenantId:string,scheduleId:string) {
 const claim=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM replenishment.schedules s WHERE s.id=:scheduleId AND s.tenant_id=:tenantId
    AND s.enabled=true AND (s.next_run_at<=now() OR EXISTS(SELECT 1 FROM replenishment.worker_runs wr
      WHERE wr.schedule_id=s.id AND wr.tenant_id=s.tenant_id AND wr.status='processing' AND wr.lease_expires_at<now()))
    FOR UPDATE SKIP LOCKED`,{replacements:{tenantId,scheduleId},type:QueryTypes.SELECT,transaction});
  if(!rows.length)return null;
  const s=rows[0];
  if(!s.created_by){const actors=await sequelize.query<any>(`SELECT user_id FROM tenant.tenant_memberships WHERE tenant_id=:tenantId AND status='active' ORDER BY created_at LIMIT 1`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction});s.created_by=actors[0]?.user_id??null;}
  if(!s.created_by)throw Object.assign(new Error("SCHEDULE_REQUIRES_ACTIVE_TENANT_MEMBER"),{statusCode:409});
  const stale=await sequelize.query<any>(`SELECT id,idempotency_key FROM replenishment.worker_runs
   WHERE tenant_id=:tenantId AND schedule_id=:scheduleId AND status='processing' AND lease_expires_at<now()
   ORDER BY started_at LIMIT 1 FOR UPDATE SKIP LOCKED`,{replacements:{tenantId,scheduleId},type:QueryTypes.SELECT,transaction});
  if(stale.length){
   await sequelize.query(`UPDATE replenishment.worker_runs SET started_at=now(),completed_at=NULL,error_code=NULL,
    lease_expires_at=now()+interval '15 minutes' WHERE id=:jobId AND tenant_id=:tenantId`,
    {replacements:{tenantId,jobId:stale[0].id},transaction});
   await sequelize.query(`UPDATE replenishment.schedules SET last_run_at=now(),next_run_at=now()+(interval_hours||' hours')::interval,updated_at=now()
    WHERE id=:scheduleId AND tenant_id=:tenantId`,{replacements:{tenantId,scheduleId},transaction});
   return {schedule:s,jobId:stale[0].id,key:stale[0].idempotency_key};
  }
  const failed=await sequelize.query<any>(`SELECT id,idempotency_key FROM replenishment.worker_runs
   WHERE tenant_id=:tenantId AND schedule_id=:scheduleId AND status='failed' ORDER BY completed_at DESC LIMIT 1 FOR UPDATE SKIP LOCKED`,
   {replacements:{tenantId,scheduleId},type:QueryTypes.SELECT,transaction});
  if(failed.length){
   await sequelize.query(`UPDATE replenishment.worker_runs SET status='processing',started_at=now(),completed_at=NULL,error_code=NULL,
    lease_expires_at=now()+interval '15 minutes' WHERE id=:jobId AND tenant_id=:tenantId`,
    {replacements:{tenantId,jobId:failed[0].id},transaction});
   await sequelize.query(`UPDATE replenishment.schedules SET last_run_at=now(),next_run_at=now()+(interval_hours||' hours')::interval,updated_at=now()
    WHERE id=:scheduleId AND tenant_id=:tenantId`,{replacements:{tenantId,scheduleId},transaction});
   return {schedule:s,jobId:failed[0].id,key:failed[0].idempotency_key};
  }
  const key=`schedule:${s.id}:${new Date(s.next_run_at).toISOString()}`;
  const prior=await sequelize.query<any>(`SELECT id FROM replenishment.worker_runs WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key},type:QueryTypes.SELECT,transaction});
  if(prior.length)return null;
  const job=await sequelize.query<any>(`INSERT INTO replenishment.worker_runs(tenant_id,schedule_id,idempotency_key,status,lease_expires_at)
    VALUES(:tenantId,:scheduleId,:key,'processing',now()+interval '15 minutes') RETURNING id`,
   {replacements:{tenantId,scheduleId,key},type:QueryTypes.SELECT,transaction});
  await sequelize.query(`UPDATE replenishment.schedules SET last_run_at=now(),next_run_at=now()+(interval_hours||' hours')::interval,updated_at=now()
    WHERE id=:scheduleId AND tenant_id=:tenantId`,{replacements:{tenantId,scheduleId},transaction});
  return {schedule:s,jobId:job[0].id,key};
 });
 if(!claim)return {skipped:true};
 const heartbeat=setInterval(()=>{void withTenantTransaction(tenantId,transaction=>sequelize.query(`UPDATE replenishment.worker_runs
   SET lease_expires_at=now()+interval '15 minutes' WHERE id=:jobId AND tenant_id=:tenantId AND status='processing'`,
   {replacements:{tenantId,jobId:claim.jobId},transaction})).catch(()=>undefined);},5*60*1000);
 (heartbeat as unknown as {unref?:()=>void}).unref?.();
 try{
  await refreshSalesDemand(tenantId,claim.schedule.warehouse_id,90);
  const run=await createReplenishmentRun(tenantId,{warehouseId:claim.schedule.warehouse_id,
   runNumber:`SCH-${String(claim.schedule.id).slice(0,8)}-${Math.floor(Date.now()/1000)}`,source:"scheduled",
   actorUserId:claim.schedule.created_by,scheduleKey:claim.key});
  await evaluateReplenishmentExceptions(tenantId,run.id);
  await withTenantTransaction(tenantId,transaction=>sequelize.query(`INSERT INTO identity.notification_outbox
    (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
    SELECT :tenantId,u.id,'email','replenishment.run.completed',u.email,
      jsonb_build_object('runId',:runId,'runNumber',:runNumber,'warehouseId',:warehouseId),
      'replenishment-run:'||:runId||':'||u.id::text
    FROM tenant.tenant_memberships tm JOIN identity.users u ON u.id=tm.user_id
    WHERE tm.tenant_id=:tenantId AND tm.status='active' AND u.status='active' AND u.email IS NOT NULL
    ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
    {replacements:{tenantId,runId:run.id,runNumber:run.run_number,warehouseId:claim.schedule.warehouse_id},transaction}));
  await withTenantTransaction(tenantId,transaction=>sequelize.query(`UPDATE replenishment.worker_runs SET run_id=:runId,status='completed',completed_at=now(),lease_expires_at=NULL
   WHERE id=:jobId AND tenant_id=:tenantId`,{replacements:{tenantId,jobId:claim.jobId,runId:run.id},transaction}));
  return {skipped:false,runId:run.id,runNumber:run.run_number};
 }catch(error){
  const code=error instanceof Error?error.message.slice(0,80):"SCHEDULED_RUN_FAILED";
  await withTenantTransaction(tenantId,async transaction=>{
   await sequelize.query(`UPDATE replenishment.worker_runs SET status='failed',error_code=:code,completed_at=now(),lease_expires_at=NULL
    WHERE id=:jobId AND tenant_id=:tenantId`,{replacements:{tenantId,jobId:claim.jobId,code},transaction});
   await sequelize.query(`UPDATE replenishment.schedules SET next_run_at=now()+interval '5 minutes',updated_at=now() WHERE id=:scheduleId AND tenant_id=:tenantId`,
    {replacements:{tenantId,scheduleId},transaction});
  });
  throw error;
 } finally { clearInterval(heartbeat); }
}

export async function proposeInterWarehouseTransfers(tenantId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(
   `WITH stock AS (
     SELECT p.tenant_id,p.warehouse_id,p.variant_id,p.maximum_stock,p.reorder_point,COALESCE(bp.batch_tracking,false) AS batch_tracking,
      COALESCE(sum(b.on_hand-b.reserved-b.damaged-b.quarantined),0)::numeric AS available
     FROM replenishment.policies p LEFT JOIN inventory.stock_balances b
      ON b.tenant_id=p.tenant_id AND b.warehouse_id=p.warehouse_id AND b.variant_id=p.variant_id
     LEFT JOIN inventory.variant_batch_policies bp ON bp.tenant_id=p.tenant_id AND bp.variant_id=p.variant_id
     WHERE p.tenant_id=:tenantId AND p.enabled=true GROUP BY p.tenant_id,p.warehouse_id,p.variant_id,p.maximum_stock,p.reorder_point,bp.batch_tracking
    ), donors AS (SELECT *,GREATEST(0,available-maximum_stock) AS surplus FROM stock),
    receivers AS (SELECT *,GREATEST(0,reorder_point-available) AS shortage FROM stock)
    INSERT INTO replenishment.transfer_proposals(tenant_id,from_warehouse_id,to_warehouse_id,variant_id,available_surplus,shortage_quantity,proposed_quantity,batch_id)
    SELECT :tenantId,d.warehouse_id,r.warehouse_id,d.variant_id,d.surplus,r.shortage,LEAST(d.surplus,r.shortage),bc.batch_id
    FROM donors d JOIN receivers r ON r.tenant_id=d.tenant_id AND r.variant_id=d.variant_id AND r.warehouse_id<>d.warehouse_id
    LEFT JOIN LATERAL(SELECT bsb.batch_id FROM inventory.batch_stock_balances bsb JOIN inventory.batches bt
      ON bt.id=bsb.batch_id AND bt.tenant_id=bsb.tenant_id
     WHERE d.batch_tracking=true AND bsb.tenant_id=:tenantId AND bsb.warehouse_id=d.warehouse_id AND bsb.variant_id=d.variant_id
       AND bsb.on_hand-bsb.reserved-bsb.damaged-bsb.quarantined>=LEAST(d.surplus,r.shortage)
       AND bt.status='active' AND (bt.expiry_date IS NULL OR bt.expiry_date>=CURRENT_DATE)
     ORDER BY bt.expiry_date NULLS LAST,bt.received_date,bt.batch_code LIMIT 1) bc ON true
    WHERE d.surplus>0 AND r.shortage>0 AND (NOT d.batch_tracking OR bc.batch_id IS NOT NULL)
    ON CONFLICT(tenant_id,from_warehouse_id,to_warehouse_id,variant_id) WHERE status IN ('proposed','approved') DO NOTHING
    RETURNING id,from_warehouse_id,to_warehouse_id,variant_id,available_surplus::text,shortage_quantity::text,proposed_quantity::text,batch_id,status`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction});
  return rows;
 });
}
export async function listTransferProposals(tenantId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT * FROM replenishment.transfer_proposals WHERE tenant_id=:tenantId ORDER BY created_at DESC LIMIT 500`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction}));
}
export async function reviewReplenishmentTransfer(tenantId:string,input:{proposalId:string;decision:"approved"|"rejected";actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`UPDATE replenishment.transfer_proposals SET status=:decision,approved_by=:actorUserId
   WHERE id=:proposalId AND tenant_id=:tenantId AND status='proposed' RETURNING id,status,from_warehouse_id,to_warehouse_id,variant_id,proposed_quantity::text`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("TRANSFER_PROPOSAL_NOT_REVIEWABLE"),{statusCode:409});return rows[0];
 });
}
export async function evaluateReplenishmentExceptions(tenantId:string,runId:string) {
 return withTenantTransaction(tenantId,async transaction=>{
  await sequelize.query(`INSERT INTO replenishment.exceptions(tenant_id,run_id,run_line_id,exception_code,severity,details)
   SELECT rl.tenant_id,rl.run_id,rl.id,
    CASE WHEN rl.status='skipped' THEN 'SUPPLIER_OR_PRICE_UNAVAILABLE' ELSE 'MOQ_OR_PACK_OVERSTOCK' END,
    CASE WHEN rl.status='skipped' THEN 'critical' ELSE 'warning' END,
    jsonb_build_object('status',rl.status,'suggestedQuantity',rl.suggested_quantity,'availableStock',rl.available_stock,'targetStock',rl.target_stock)
   FROM replenishment.run_lines rl JOIN replenishment.policies p ON p.id=rl.policy_id AND p.tenant_id=rl.tenant_id
   WHERE rl.tenant_id=:tenantId AND rl.run_id=:runId AND
    (rl.status='skipped' OR (p.max_order_quantity IS NOT NULL AND rl.suggested_quantity>p.max_order_quantity))
   ON CONFLICT(tenant_id,run_id,run_line_id,exception_code) WHERE run_line_id IS NOT NULL DO NOTHING`,{replacements:{tenantId,runId},transaction});
  await sequelize.query(`INSERT INTO replenishment.exceptions(tenant_id,run_id,exception_code,severity,details)
   SELECT :tenantId,:runId,'EXPIRING_STOCK', 'warning',jsonb_build_object('batchId',b.id,'batchCode',b.batch_code,'expiryDate',b.expiry_date,'quantity',bs.on_hand-bs.reserved-bs.damaged-bs.quarantined)
   FROM inventory.batches b JOIN inventory.batch_stock_balances bs ON bs.batch_id=b.id AND bs.tenant_id=b.tenant_id
   JOIN replenishment.runs r ON r.id=:runId AND r.tenant_id=:tenantId AND r.warehouse_id=bs.warehouse_id
   JOIN replenishment.policies p ON p.tenant_id=:tenantId AND p.warehouse_id=r.warehouse_id AND p.variant_id=b.variant_id AND p.enabled=true
   WHERE b.tenant_id=:tenantId AND b.status='active' AND b.expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE+p.avoid_expiring_batches_days
     AND bs.on_hand-bs.reserved-bs.damaged-bs.quarantined>0 ON CONFLICT DO NOTHING`,{replacements:{tenantId,runId},transaction});
  return sequelize.query<any>(`SELECT id,exception_code,severity,status,details FROM replenishment.exceptions WHERE tenant_id=:tenantId AND run_id=:runId ORDER BY severity DESC,created_at`,
   {replacements:{tenantId,runId},type:QueryTypes.SELECT,transaction});
 });
}
export async function listReplenishmentExceptions(tenantId:string,runId:string) {
 return withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT id,run_id,run_line_id,exception_code,severity,details,status,review_note,reviewed_by,reviewed_at,created_at
  FROM replenishment.exceptions WHERE tenant_id=:tenantId AND run_id=:runId ORDER BY severity DESC,created_at`,
  {replacements:{tenantId,runId},type:QueryTypes.SELECT,transaction}));
}
export async function reviewReplenishmentException(tenantId:string,input:{exceptionId:string;status:"reviewed"|"resolved"|"dismissed";note:string;actorUserId:string}) {
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`UPDATE replenishment.exceptions SET status=:status,review_note=:note,reviewed_by=:actorUserId,reviewed_at=now()
   WHERE id=:exceptionId AND tenant_id=:tenantId AND status IN ('open','reviewed') RETURNING id,exception_code,status,review_note,reviewed_at`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("REPLENISHMENT_EXCEPTION_NOT_REVIEWABLE"),{statusCode:409});return rows[0];
 });
}

export async function convertReplenishmentTransfer(tenantId:string,input:{proposalId:string;transferNumber:string;actorUserId:string}) {
 const proposal=await withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM replenishment.transfer_proposals WHERE id=:proposalId AND tenant_id=:tenantId AND status IN ('approved','converted') FOR UPDATE`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("APPROVED_TRANSFER_PROPOSAL_NOT_FOUND"),{statusCode:409});
  const p=rows[0];
  const existing=await sequelize.query<any>(`SELECT id,transfer_number,status FROM warehouse_ops.transfer_orders WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:`replenishment-transfer:${input.proposalId}`},type:QueryTypes.SELECT,transaction});
  if(existing.length)return {p,existingTransfer:existing[0]};
  if(p.status==='converted')throw Object.assign(new Error("TRANSFER_PROPOSAL_ALREADY_CONVERTED_WITHOUT_TRANSFER"),{statusCode:409});
  const from=p.batch_id
   ? await sequelize.query<any>(`SELECT sl.id FROM inventory.stock_locations sl JOIN inventory.batch_stock_balances b
      ON b.location_id=sl.id AND b.tenant_id=sl.tenant_id AND b.variant_id=:variantId AND b.warehouse_id=:warehouseId AND b.batch_id=:batchId
      WHERE sl.tenant_id=:tenantId AND sl.warehouse_id=:warehouseId AND sl.status='active' AND sl.location_type IN ('storage','dispatch')
       AND b.on_hand-b.reserved-b.damaged-b.quarantined>=:quantity::numeric ORDER BY b.on_hand DESC LIMIT 1`,
      {replacements:{tenantId,variantId:p.variant_id,warehouseId:p.from_warehouse_id,batchId:p.batch_id,quantity:p.proposed_quantity},type:QueryTypes.SELECT,transaction})
   : await sequelize.query<any>(`SELECT sl.id FROM inventory.stock_locations sl JOIN inventory.stock_balances b
      ON b.location_id=sl.id AND b.tenant_id=sl.tenant_id AND b.variant_id=:variantId AND b.warehouse_id=:warehouseId
      WHERE sl.tenant_id=:tenantId AND sl.warehouse_id=:warehouseId AND sl.status='active' AND sl.location_type IN ('storage','dispatch')
       AND b.on_hand-b.reserved-b.damaged-b.quarantined>=:quantity::numeric ORDER BY b.on_hand DESC LIMIT 1`,
      {replacements:{tenantId,variantId:p.variant_id,warehouseId:p.from_warehouse_id,quantity:p.proposed_quantity},type:QueryTypes.SELECT,transaction});
  const to=await sequelize.query<any>(`SELECT id FROM inventory.stock_locations WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId AND status='active' AND location_type IN ('storage','receiving') ORDER BY created_at LIMIT 1`,
   {replacements:{tenantId,warehouseId:p.to_warehouse_id},type:QueryTypes.SELECT,transaction});
  if(!from.length||!to.length)throw Object.assign(new Error("TRANSFER_PROPOSAL_LOCATION_OR_STOCK_UNAVAILABLE"),{statusCode:409});
  return {p,fromLocationId:from[0].id,toLocationId:to[0].id,existingTransfer:null};
 });
 let transfer=proposal.existingTransfer;
 if(!transfer){
  try{transfer=await createTransferOrder(tenantId,{transferNumber:input.transferNumber,fromWarehouseId:proposal.p.from_warehouse_id,
   fromLocationId:proposal.fromLocationId,toWarehouseId:proposal.p.to_warehouse_id,toLocationId:proposal.toLocationId,
   variantId:proposal.p.variant_id,quantity:String(proposal.p.proposed_quantity),idempotencyKey:`replenishment-transfer:${input.proposalId}`,
   actorUserId:input.actorUserId,batchId:proposal.p.batch_id??null});}
  catch(error){
   const existing=await withTenantTransaction(tenantId,transaction=>sequelize.query<any>(`SELECT id,transfer_number,status FROM warehouse_ops.transfer_orders
    WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:`replenishment-transfer:${input.proposalId}`},type:QueryTypes.SELECT,transaction}));
   if(!existing.length)throw error;transfer=existing[0];
  }
 }
 if(proposal.p.status==='approved')await withTenantTransaction(tenantId,async transaction=>{
  const changed=await sequelize.query<any>(`UPDATE replenishment.transfer_proposals SET status='converted'
   WHERE id=:proposalId AND tenant_id=:tenantId AND status='approved' RETURNING id`,
   {replacements:{tenantId,proposalId:input.proposalId},type:QueryTypes.SELECT,transaction});
  if(!changed.length)throw Object.assign(new Error("TRANSFER_PROPOSAL_STATE_CHANGED"),{statusCode:409});
 });
 return {proposalId:input.proposalId,transfer};
}
