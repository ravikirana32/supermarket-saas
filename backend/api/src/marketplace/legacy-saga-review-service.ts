import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
async function userTx<T>(userId:string,fn:(tx:any)=>Promise<T>){return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId},transaction:tx});return fn(tx);});}
export async function listLegacySagaReviewCandidates(userId:string,limit=50){
 const safeLimit=Math.min(Math.max(Math.trunc(limit)||50,1),100);
 return userTx(userId,tx=>sequelize.query<any>(`SELECT p.id AS "parentOrderId",p.order_number AS "orderNumber",p.status,p.failure_code AS "failureCode",
  p.total_minor::text AS "totalMinor",p.currency_code AS "currencyCode",p.created_at AS "createdAt",p.updated_at AS "updatedAt",
  (SELECT count(*)::int FROM marketplace.parent_order_children c WHERE c.parent_order_id=p.id AND c.user_id=p.user_id) AS "recordedChildCount",
  (SELECT count(*)::int FROM marketplace.parent_order_saga_steps s WHERE s.parent_order_id=p.id AND s.user_id=p.user_id) AS "sagaStepCount",
  r.review_status AS "reviewStatus",r.resolution_action AS "resolutionAction",r.note AS "reviewNote",r.reviewed_at AS "reviewedAt"
  FROM marketplace.parent_orders p
  LEFT JOIN LATERAL(SELECT review_status,resolution_action,note,reviewed_at FROM marketplace.parent_order_legacy_recovery_reviews r
   WHERE r.parent_order_id=p.id AND r.user_id=p.user_id ORDER BY r.created_at DESC LIMIT 1) r ON true
  WHERE p.user_id=:userId AND p.status='failed' AND p.failure_code='SAGA_CONTEXT_MISSING'
   AND COALESCE(r.review_status,'pending')<>'resolved'
  ORDER BY p.updated_at,p.id LIMIT :limit`,
  {replacements:{userId,limit:safeLimit},type:QueryTypes.SELECT,transaction:tx}));
}
export async function recordLegacySagaReview(input:{userId:string;parentOrderId:string;actorId:string;
 action:"close_no_child_orders"|"escalate";note:string;idempotencyKey:string;attestsNoChildOrders:boolean;}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_LEGACY_SAGA_REVIEW_IDEMPOTENCY_KEY",400);
 const note=input.note.trim();if(note.length<20||note.length>1000)fail("LEGACY_SAGA_REVIEW_NOTE_INVALID",400);
 if(input.action==="close_no_child_orders"&&!input.attestsNoChildOrders)fail("LEGACY_SAGA_NO_CHILD_ATTESTATION_REQUIRED",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({parentOrderId:input.parentOrderId,action:input.action,note,attestsNoChildOrders:input.attestsNoChildOrders})).digest("hex");
 return userTx(input.userId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"legacy-saga-review:"+input.parentOrderId},transaction:tx});
  const parents=await sequelize.query<any>("SELECT id,status,failure_code FROM marketplace.parent_orders WHERE id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId:input.parentOrderId,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  if(!parents.length)fail("LEGACY_SAGA_REVIEW_PARENT_NOT_FOUND",404);
  if(parents[0].status!=="failed"||parents[0].failure_code!=="SAGA_CONTEXT_MISSING")fail("LEGACY_SAGA_REVIEW_NOT_APPLICABLE",409);
  const prior=await sequelize.query<any>("SELECT id,request_fingerprint AS fingerprint,review_status AS status,resolution_action AS action FROM marketplace.parent_order_legacy_recovery_reviews WHERE user_id=:userId AND idempotency_key=:key FOR UPDATE",
   {replacements:{userId:input.userId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("LEGACY_SAGA_REVIEW_IDEMPOTENCY_CONFLICT",409);return {id:prior[0].id,status:prior[0].status,action:prior[0].action,replayed:true};}
  const counts=await sequelize.query<any>(`SELECT
   (SELECT count(*)::int FROM marketplace.parent_order_children c WHERE c.parent_order_id=:parentId AND c.user_id=:userId) AS children,
   (SELECT count(*)::int FROM marketplace.parent_order_saga_steps s WHERE s.parent_order_id=:parentId AND s.user_id=:userId) AS steps,
   (SELECT count(*)::int FROM marketplace.parent_order_saga_context c WHERE c.parent_order_id=:parentId AND c.user_id=:userId) AS contexts`,
   {replacements:{parentId:input.parentOrderId,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  if(counts[0].contexts!==0)fail("LEGACY_SAGA_CONTEXT_ALREADY_REPAIRED",409);
  if(input.action==="close_no_child_orders"&&(counts[0].children!==0||counts[0].steps!==0))fail("LEGACY_SAGA_HAS_RECORDED_CHILD_ACTIVITY_ESCALATE_INSTEAD",409);
  const status=input.action==="close_no_child_orders"?"resolved":"escalated";
  const rows=await sequelize.query<any>(`INSERT INTO marketplace.parent_order_legacy_recovery_reviews
   (parent_order_id,user_id,review_status,resolution_action,note,reviewed_by,reviewed_at,idempotency_key,request_fingerprint,attested_no_child_orders)
   VALUES(:parentId,:userId,:status,:action,:note,:actorId,now(),:key,:fingerprint,:attested)
   RETURNING id,review_status AS status,resolution_action AS action`,
   {replacements:{parentId:input.parentOrderId,userId:input.userId,status,action:input.action,note,actorId:input.actorId,key:input.idempotencyKey,
    fingerprint,attested:input.action==="close_no_child_orders"},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
   VALUES(:parentId,:userId,'marketplace_legacy_saga_review_recorded',CAST(:metadata AS jsonb))`,
   {replacements:{parentId:input.parentOrderId,userId:input.userId,metadata:JSON.stringify({reviewId:rows[0].id,action:input.action,status,note,
    reviewedBy:input.actorId,attestedNoChildOrders:input.action==="close_no_child_orders",recordedChildCount:counts[0].children,
    sagaStepCount:counts[0].steps,contextCount:counts[0].contexts})},transaction:tx});
  return {...rows[0],replayed:false,recordedChildCount:counts[0].children,sagaStepCount:counts[0].steps};
 });
}
