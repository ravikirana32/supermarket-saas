import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
async function withParentUser<T>(parentUserId:string,work:(tx:any)=>Promise<T>){
 return sequelize.transaction(async tx=>{
  await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:parentUserId},transaction:tx});
  return work(tx);
 });
}
async function proveNoActiveProviderRun(parentUserId:string,parentOrderId:string,tx:any){
 const runs=await sequelize.query<any>(`SELECT id,status,provider_run_id AS "providerRunId",tracking_code AS "trackingCode"
  FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:parentUserId FOR UPDATE`,
  {replacements:{parentOrderId,parentUserId},type:QueryTypes.SELECT,transaction:tx});
 if(!runs.length)throw fail("MARKETPLACE_DELIVERY_RUN_NOT_FOUND",404);
 const run=runs[0];
 if(run.status!=="ready_for_dispatch"||run.providerRunId||run.trackingCode)throw fail("ACTIVE_OR_AMBIGUOUS_PROVIDER_RUN_CANNOT_BE_MANUALLY_RELEASED");
 const legs=await sequelize.query<any>(`SELECT id,tenant_id AS "tenantId",store_id AS "storeId",delivery_id AS "deliveryId",child_order_id AS "childOrderId",sequence_number AS "sequenceNumber"
  FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:parentUserId ORDER BY sequence_number FOR UPDATE`,
  {replacements:{runId:run.id,parentUserId},type:QueryTypes.SELECT,transaction:tx});
 if(legs.length<2||legs.length>10)throw fail("MARKETPLACE_DELIVERY_RUN_LEGS_INVALID");
 const proofLegs:any[]=[];
 for(const leg of legs){
  await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:leg.tenantId},transaction:tx});
  const deliveries=await sequelize.query<any>(`SELECT id,status,assigned_driver_user_id AS "driverId",external_carrier_run_id AS "externalRunId",external_carrier_status AS "externalStatus"
   FROM delivery.deliveries WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:deliveryId FOR UPDATE`,
   {replacements:{tenantId:leg.tenantId,storeId:leg.storeId,deliveryId:leg.deliveryId},type:QueryTypes.SELECT,transaction:tx});
  if(!deliveries.length)throw fail("MARKETPLACE_CHILD_DELIVERY_NOT_FOUND");
  const delivery=deliveries[0];
  if(delivery.status!=="queued"||delivery.driverId||delivery.externalRunId||delivery.externalStatus)throw fail("CHILD_DELIVERY_HAS_ACTIVE_OR_ASSIGNED_FULFILMENT");
  const shipments=await sequelize.query<any>(`SELECT id,status,provider_shipment_id AS "providerShipmentId",provider_order_id AS "providerOrderId"
   FROM delivery.carrier_shipments WHERE tenant_id=:tenantId AND store_id=:storeId AND delivery_id=:deliveryId
   AND status NOT IN ('cancelled','failed','returned','delivered') FOR UPDATE`,
   {replacements:{tenantId:leg.tenantId,storeId:leg.storeId,deliveryId:leg.deliveryId},type:QueryTypes.SELECT,transaction:tx});
  if(shipments.length)throw fail("CHILD_DELIVERY_HAS_ACTIVE_CARRIER_SHIPMENT");
  proofLegs.push({legId:leg.id,tenantId:leg.tenantId,storeId:leg.storeId,deliveryId:leg.deliveryId,childOrderId:leg.childOrderId,sequenceNumber:leg.sequenceNumber,deliveryStatus:delivery.status});
 }
 await sequelize.query("SELECT set_config('app.tenant_id','',true)",{transaction:tx});
 const proof={runId:run.id,parentOrderId,status:run.status,providerRunId:null,trackingCode:null,legCount:proofLegs.length,legs:proofLegs};
 return {run,proof,proofHash:createHash("sha256").update(JSON.stringify(proof)).digest("hex")};
}
export async function requestMarketplaceDeliveryManualRelease(input:{parentUserId:string;parentOrderId:string;actorUserId:string;reason:string}){
 return withParentUser(input.parentUserId,async tx=>{
  const verified=await proveNoActiveProviderRun(input.parentUserId,input.parentOrderId,tx);
  const existing=await sequelize.query<any>("SELECT id,status,proof_hash AS \"proofHash\" FROM platform.marketplace_delivery_manual_release_requests WHERE run_id=:runId AND status='pending' FOR UPDATE",
   {replacements:{runId:verified.run.id},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length)throw fail("MANUAL_RELEASE_REQUEST_ALREADY_PENDING");
  const rows=await sequelize.query<any>(`INSERT INTO platform.marketplace_delivery_manual_release_requests(run_id,parent_order_id,parent_user_id,requested_by,reason,proof,proof_hash)
   VALUES(:runId,:parentOrderId,:parentUserId,:actorUserId,:reason,CAST(:proof AS jsonb),:proofHash)
   RETURNING id,status,requested_at AS "requestedAt",proof_hash AS "proofHash"`,
   {replacements:{runId:verified.run.id,parentOrderId:input.parentOrderId,parentUserId:input.parentUserId,actorUserId:input.actorUserId,reason:input.reason,proof:JSON.stringify(verified.proof),proofHash:verified.proofHash},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO platform.marketplace_delivery_manual_release_events(request_id,actor_user_id,event_type,metadata) VALUES(:id,:actor,'requested',CAST(:metadata AS jsonb))",
   {replacements:{id:rows[0].id,actor:input.actorUserId,metadata:JSON.stringify({reason:input.reason,proofHash:verified.proofHash,legCount:verified.proof.legCount})},transaction:tx});
  return {...rows[0],runId:verified.run.id,proof:verified.proof};
 });
}
export async function approveMarketplaceDeliveryManualRelease(input:{requestId:string;actorUserId:string;approvalNote:string}){
 const request=await sequelize.query<any>("SELECT parent_user_id AS \"parentUserId\" FROM platform.marketplace_delivery_manual_release_requests WHERE id=:id",{replacements:{id:input.requestId},type:QueryTypes.SELECT});
 if(!request.length)throw fail("MANUAL_RELEASE_REQUEST_NOT_FOUND",404);
 return withParentUser(request[0].parentUserId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,run_id AS "runId",parent_order_id AS "parentOrderId",parent_user_id AS "parentUserId",requested_by AS "requestedBy",status,proof_hash AS "proofHash"
   FROM platform.marketplace_delivery_manual_release_requests WHERE id=:id FOR UPDATE`,
   {replacements:{id:input.requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MANUAL_RELEASE_REQUEST_NOT_FOUND",404);
  const item=rows[0];
  if(item.status!=="pending")throw fail("MANUAL_RELEASE_REQUEST_NOT_PENDING");
  if(item.requestedBy===input.actorUserId)throw fail("MANUAL_RELEASE_REQUIRES_TWO_DISTINCT_OPERATORS");
  const verified=await proveNoActiveProviderRun(item.parentUserId,item.parentOrderId,tx);
  if(verified.run.id!==item.runId||verified.proofHash!==item.proofHash)throw fail("MANUAL_RELEASE_PROOF_CHANGED_REQUIRES_NEW_REQUEST");
  const changed=await sequelize.query<any>("UPDATE platform.marketplace_delivery_manual_release_requests SET status='approved',approved_by=:actor,approval_note=:note,approved_at=now() WHERE id=:id AND status='pending' RETURNING id",
   {replacements:{actor:input.actorUserId,note:input.approvalNote,id:input.requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!changed.length)throw fail("MANUAL_RELEASE_REQUEST_CONCURRENTLY_CHANGED");
  const released=await sequelize.query<any>("UPDATE marketplace.parent_order_delivery_runs SET status='cancelled',last_error='Manually released after two-person no-active-provider proof',updated_at=now() WHERE id=:runId AND user_id=:parentUserId AND status='ready_for_dispatch' AND provider_run_id IS NULL AND tracking_code IS NULL RETURNING id",
   {replacements:{runId:item.runId,parentUserId:item.parentUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!released.length)throw fail("MARKETPLACE_DELIVERY_RUN_CHANGED_DURING_RELEASE");
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:parentUserId,'manual_release_approved',CAST(:metadata AS jsonb))",
   {replacements:{runId:item.runId,parentOrderId:item.parentOrderId,parentUserId:item.parentUserId,metadata:JSON.stringify({requestId:item.id,requestedBy:item.requestedBy,approvedBy:input.actorUserId,proofHash:item.proofHash,approvalNote:input.approvalNote})},transaction:tx});
  await sequelize.query("INSERT INTO platform.marketplace_delivery_manual_release_events(request_id,actor_user_id,event_type,metadata) VALUES(:id,:actor,'approved',CAST(:metadata AS jsonb))",
   {replacements:{id:item.id,actor:input.actorUserId,metadata:JSON.stringify({proofHash:item.proofHash,runId:item.runId})},transaction:tx});
  return {requestId:item.id,runId:item.runId,status:"approved",released:true,proofHash:item.proofHash};
 });
}
export async function listMarketplaceDeliveryManualReleaseRequests(status="pending"){
 const rows=await sequelize.query<any>(`SELECT r.id,r.run_id AS "runId",r.parent_order_id AS "parentOrderId",r.parent_user_id AS "parentUserId",r.requested_by AS "requestedBy",r.reason,r.proof_hash AS "proofHash",r.proof,r.status,r.requested_at AS "requestedAt"
  FROM platform.marketplace_delivery_manual_release_requests r WHERE (:status='all' OR r.status=:status) ORDER BY r.requested_at DESC LIMIT 100`,
  {replacements:{status},type:QueryTypes.SELECT});
 return rows;
}
