import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {queueCustomerOrderNotificationInTransaction} from "./service.js";
import {mapProviderDisputeStatus,isStaleProviderDisputeSnapshot,type ProviderDisputeSnapshotStatus} from "../billing/refund-dispute-sync-contract.js";
import {canTransitionRefundDispute,type RefundDisputeStatus} from "../billing/refund-recovery-contract.js";
import {enqueueCommerceChargebackPostings,processCommerceChargebackPostingOutbox} from "../finance/chargeback-service.js";
import {syncMarketplaceParentDispute} from "../marketplace/parent-dispute-service.js";
import {recoverMarketplaceDisputeSellerTransfers} from "../marketplace/razorpay-route-service.js";
import {evaluateCommerceDisputeEvidenceReadiness} from "./dispute-evidence-readiness.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode})};

export async function syncCommerceOrderDisputeWebhook(tenantId:string,input:{
 providerCode:string;providerDisputeId:string;providerEventId:string;providerPaymentReference:string;
 providerStatus:ProviderDisputeSnapshotStatus;amountMinor:string;currencyCode:string;reasonCode:string;
 evidenceDueAt?:string|null;occurredAt:string;payloadHash:string;
}){
 if(!/^[1-9][0-9]{0,17}$/.test(input.amountMinor)||!(/^[A-Z]{3}$/i.test(input.currencyCode)))fail("INVALID_ORDER_DISPUTE_AMOUNT_OR_CURRENCY",400);
 const result=await withTenantTransaction(tenantId,async tx=>{
  const payments=await sequelize.query<any>(`
   SELECT p.id AS "paymentId",p.amount_minor::text AS "paymentAmountMinor",p.currency_code AS "paymentCurrency",
    p.provider_code AS "providerCode",p.provider_reference AS "providerReference",o.id AS "orderId",
    o.order_number AS "orderNumber",o.customer_id AS "customerId",o.store_id AS "storeId",
    o.total_minor::text AS "orderTotalMinor",o.currency_code AS "orderCurrency",c.user_id AS "userId"
   FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE p.tenant_id=:tenantId AND p.provider_code=:providerCode AND p.provider_reference=:reference AND p.status IN ('confirmed','refunded')
   LIMIT 1 FOR UPDATE OF p,o`,
   {replacements:{tenantId,providerCode:input.providerCode,reference:input.providerPaymentReference},type:QueryTypes.SELECT,transaction:tx});
  if(!payments.length)fail("ORDER_DISPUTE_PAYMENT_NOT_FOUND",404);
  const payment=payments[0];
  if(BigInt(input.amountMinor)>BigInt(payment.paymentAmountMinor)||
   String(payment.paymentCurrency).trim().toUpperCase()!==input.currencyCode.toUpperCase())
   fail("ORDER_DISPUTE_AMOUNT_OR_CURRENCY_MISMATCH");
  const existing=await sequelize.query<any>(`SELECT * FROM commerce.order_disputes
   WHERE tenant_id=:tenantId AND provider_code=:providerCode AND provider_dispute_id=:disputeId FOR UPDATE`,
   {replacements:{tenantId,providerCode:input.providerCode,disputeId:input.providerDisputeId},type:QueryTypes.SELECT,transaction:tx});
  const status=mapProviderDisputeStatus(input.providerStatus);
  let dispute:any=existing[0]??null,created=false;
  const priorEvent=await sequelize.query<any>("SELECT dispute_id,payload_hash FROM commerce.order_dispute_events WHERE tenant_id=:tenantId AND provider_code=:providerCode AND provider_event_id=:eventId",
   {replacements:{tenantId,providerCode:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
  if(priorEvent.length){
   if(dispute&&priorEvent[0].dispute_id===dispute.id&&priorEvent[0].payload_hash===input.payloadHash)
    return {replayed:true,disputeId:dispute.id,status:dispute.status,userId:payment.userId,orderId:payment.orderId};
   fail("ORDER_DISPUTE_EVENT_IDEMPOTENCY_CONFLICT");
  }
  if(dispute&&isStaleProviderDisputeSnapshot(dispute.last_provider_event_at,input.occurredAt)){
   const staleEvent=await sequelize.query<any>(`INSERT INTO commerce.order_dispute_events
    (tenant_id,dispute_id,provider_code,provider_event_id,event_type,provider_status,payload_hash,note,occurred_at)
    VALUES(:tenantId,:disputeId,:providerCode,:eventId,'provider_snapshot',:providerStatus,:hash,:note,:occurredAt)
    ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING RETURNING id`,
    {replacements:{tenantId,disputeId:dispute.id,providerCode:input.providerCode,eventId:input.providerEventId,
     providerStatus:input.providerStatus,hash:input.payloadHash,note:"Stale provider snapshot ignored; a newer provider event is already applied",occurredAt:input.occurredAt},type:QueryTypes.SELECT,transaction:tx});
   if(!staleEvent.length)fail("ORDER_DISPUTE_EVENT_IDEMPOTENCY_CONFLICT");
   return {replayed:false,stale:true,disputeId:dispute.id,status:dispute.status,userId:payment.userId,orderId:payment.orderId};
  }
  if(!dispute){
   const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_disputes
    (tenant_id,order_id,payment_id,store_id,customer_id,provider_code,provider_dispute_id,provider_payment_reference,
     amount_minor,currency_code,reason_code,status,evidence_due_at,opened_at,last_provider_event_at)
    VALUES(:tenantId,:orderId,:paymentId,:storeId,:customerId,:providerCode,:disputeId,:paymentReference,
     :amount,:currency,:reason,:status,:due,:occurredAt,:occurredAt)
    RETURNING id,status`,
    {replacements:{tenantId,orderId:payment.orderId,paymentId:payment.paymentId,storeId:payment.storeId,customerId:payment.customerId,
     providerCode:input.providerCode,disputeId:input.providerDisputeId,paymentReference:input.providerPaymentReference,
     amount:input.amountMinor,currency:input.currencyCode.toUpperCase(),reason:input.reasonCode,status,
     due:input.evidenceDueAt??null,occurredAt:input.occurredAt},type:QueryTypes.SELECT,transaction:tx});
   dispute={id:inserted[0].id,status:inserted[0].status};created=true;
  }else{
   if(dispute.payment_id!==payment.paymentId||String(dispute.amount_minor)!==input.amountMinor||
    String(dispute.currency_code).trim().toUpperCase()!==input.currencyCode.toUpperCase())
    fail("ORDER_DISPUTE_IDENTITY_CONFLICT");
   const current=dispute.status as RefundDisputeStatus;
   if(current!==status&&!canTransitionRefundDispute(current,status))fail("ORDER_DISPUTE_STATUS_REGRESSION");
  }
  const event=await sequelize.query<any>(`INSERT INTO commerce.order_dispute_events
   (tenant_id,dispute_id,provider_code,provider_event_id,event_type,provider_status,payload_hash,occurred_at)
   VALUES(:tenantId,:disputeId,:providerCode,:eventId,'provider_snapshot',:providerStatus,:hash,:occurredAt)
   ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{tenantId,disputeId:dispute.id,providerCode:input.providerCode,eventId:input.providerEventId,
    providerStatus:input.providerStatus,hash:input.payloadHash,occurredAt:input.occurredAt},type:QueryTypes.SELECT,transaction:tx});
  if(!event.length){
   const prior=await sequelize.query<any>(`SELECT dispute_id,payload_hash FROM commerce.order_dispute_events
    WHERE tenant_id=:tenantId AND provider_code=:providerCode AND provider_event_id=:eventId`,
    {replacements:{tenantId,providerCode:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
   if(prior.length&&prior[0].dispute_id===dispute.id&&prior[0].payload_hash===input.payloadHash)
    return {replayed:true,disputeId:dispute.id,status:dispute.status,userId:payment.userId,orderId:payment.orderId};
   fail("ORDER_DISPUTE_EVENT_IDEMPOTENCY_CONFLICT");
  }
  if(!created&&dispute.status!==status){
   await sequelize.query(`UPDATE commerce.order_disputes SET status=:status,evidence_due_at=COALESCE(:due,evidence_due_at),
    last_provider_event_at=:occurredAt,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:dispute.id,status,due:input.evidenceDueAt??null,occurredAt:input.occurredAt},transaction:tx});
  }else{
   await sequelize.query(`UPDATE commerce.order_disputes SET evidence_due_at=COALESCE(:due,evidence_due_at),
    last_provider_event_at=:occurredAt,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:dispute.id,due:input.evidenceDueAt??null,occurredAt:input.occurredAt},transaction:tx});
  }
  await enqueueCommerceChargebackPostings(tx,tenantId,dispute.id,status);
  if(created||dispute.status!==status){
   await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId:payment.userId,customerId:payment.customerId,
    orderId:payment.orderId,orderNumber:payment.orderNumber,status:"payment_dispute_"+status,
    totalMinor:input.amountMinor,currencyCode:input.currencyCode.toUpperCase(),eventCode:"payment-dispute-update"});
  }
  return {replayed:false,created,disputeId:dispute.id,status,userId:payment.userId,orderId:payment.orderId};
 });
 if(result.stale)return result;
 if(result.disputeId&&result.userId&&result.orderId){const parentDispute=await syncMarketplaceParentDispute(result.userId,tenantId,result.orderId,result.disputeId,input.providerEventId,input.payloadHash);if(result.status==="lost"&&parentDispute.parentDisputeId)await recoverMarketplaceDisputeSellerTransfers(result.userId,parentDispute.parentDisputeId);}
 try{if(!result.replayed)await processCommerceChargebackPostingOutbox(tenantId,50);}catch{/* Durable chargeback postings remain pending for finance reconciliation. */}
 return result;
}

export async function listStoreOrderDisputes(tenantId:string,storeId:string,status?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT d.id,d.order_id AS "orderId",o.order_number AS "orderNumber",d.provider_code AS "providerCode",
   d.provider_dispute_id AS "providerDisputeId",d.amount_minor::text AS "amountMinor",d.currency_code AS "currencyCode",
   d.reason_code AS "reasonCode",d.status,d.evidence_due_at AS "evidenceDueAt",d.opened_at AS "openedAt",
   d.last_provider_event_at AS "lastProviderEventAt",d.last_provider_poll_at AS "lastProviderPollAt",d.next_provider_poll_at AS "nextProviderPollAt",d.provider_poll_attempts AS "providerPollAttempts",d.provider_poll_error AS "providerPollError",d.provider_poll_lease_expires_at AS "providerPollLeaseExpiresAt",c.display_name AS "customerName",c.phone AS "customerPhone",
   (SELECT count(*)::int FROM commerce.order_dispute_evidence e WHERE e.tenant_id=d.tenant_id AND e.dispute_id=d.id) AS "evidenceCount"
  FROM commerce.order_disputes d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  JOIN commerce.customers c ON c.id=d.customer_id AND c.tenant_id=d.tenant_id
  WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND (:status IS NULL OR d.status=:status)
  ORDER BY d.evidence_due_at NULLS LAST,d.opened_at LIMIT 200`,
  {replacements:{tenantId,storeId,status:status??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function getStoreOrderDispute(tenantId:string,storeId:string,disputeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.order_id AS "orderId",d.payment_id AS "paymentId",d.provider_code AS "providerCode",
   d.provider_dispute_id AS "providerDisputeId",d.provider_payment_reference AS "providerPaymentReference",
   d.amount_minor::text AS "amountMinor",d.currency_code AS "currencyCode",d.reason_code AS "reasonCode",
   d.status,d.evidence_due_at AS "evidenceDueAt",d.opened_at AS "openedAt",
   d.last_provider_poll_at AS "lastProviderPollAt",d.next_provider_poll_at AS "nextProviderPollAt",d.provider_poll_attempts AS "providerPollAttempts",d.provider_poll_error AS "providerPollError",d.provider_poll_lease_expires_at AS "providerPollLeaseExpiresAt",
   o.order_number AS "orderNumber",o.status AS "orderStatus",o.payment_status AS "paymentStatus",o.fulfilment_method AS "fulfilmentMethod",
   c.display_name AS "customerName",c.phone AS "customerPhone"
   FROM commerce.order_disputes d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   JOIN commerce.customers c ON c.id=d.customer_id AND c.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.id=:id`,
   {replacements:{tenantId,storeId, id:disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_DISPUTE_NOT_FOUND",404);
  const evidence=await sequelize.query<any>(`SELECT id,evidence_type AS "evidenceType",title,reference_uri AS "referenceUri",
   content_hash AS "contentHash",note,created_at AS "createdAt"
   FROM commerce.order_dispute_evidence WHERE tenant_id=:tenantId AND dispute_id=:id ORDER BY created_at`,
   {replacements:{tenantId,id:disputeId},type:QueryTypes.SELECT,transaction:tx});
  const events=await sequelize.query<any>(`SELECT event_type AS "eventType",provider_status AS "providerStatus",
   note,occurred_at AS "occurredAt" FROM commerce.order_dispute_events
   WHERE tenant_id=:tenantId AND dispute_id=:id ORDER BY occurred_at,id`,
   {replacements:{tenantId,id:disputeId},type:QueryTypes.SELECT,transaction:tx});
  const evidenceSubmissions=await sequelize.query<any>(`SELECT id,status,provider_code AS "providerCode",provider_submission_id AS "providerSubmissionId",
   http_status AS "httpStatus",reason,request_snapshot_sha256 AS "requestSnapshotSha256",
   reconcile_attempts AS "reconcileAttempts",last_reconciled_at AS "lastReconciledAt",
   next_reconcile_at AS "nextReconcileAt",last_reconcile_error AS "lastReconcileError",
   reconciliation_lease_expires_at AS "reconciliationLeaseExpiresAt",
   submitted_by AS "submittedBy",created_at AS "createdAt",updated_at AS "updatedAt"
   FROM commerce.order_dispute_evidence_submissions
   WHERE tenant_id=:tenantId AND dispute_id=:id ORDER BY created_at DESC,id DESC LIMIT 20`,
   {replacements:{tenantId,id:disputeId},type:QueryTypes.SELECT,transaction:tx});
  const evidenceReadiness=evaluateCommerceDisputeEvidenceReadiness({reasonCode:rows[0].reasonCode,fulfilmentMethod:rows[0].fulfilmentMethod,evidenceTypes:evidence.map((item:any)=>String(item.evidenceType)),evidenceDueAt:rows[0].evidenceDueAt});
  return {dispute:rows[0],evidence,events,evidenceReadiness,evidenceSubmissions};
 });
}

export async function addOrderDisputeEvidence(tenantId:string,storeId:string,actorId:string,disputeId:string,input:{
 evidenceType:"receipt"|"delivery_proof"|"customer_communication"|"product_record"|"other";
 title:string;referenceUri:string;contentHash:string;note:string;
}){
 if(!/^https:\/\//i.test(input.referenceUri)||input.referenceUri.length>1000)fail("DISPUTE_EVIDENCE_REFERENCE_MUST_BE_HTTPS",400);
 if(!/^[a-f0-9]{64}$/i.test(input.contentHash))fail("INVALID_DISPUTE_EVIDENCE_HASH",400);
 if(input.title.trim().length<3||input.note.trim().length<5)fail("DISPUTE_EVIDENCE_METADATA_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,evidence_due_at FROM commerce.order_disputes
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,storeId,id:disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_DISPUTE_NOT_FOUND",404);
  if(!["open","evidence_submitted"].includes(rows[0].status))fail("ORDER_DISPUTE_EVIDENCE_WINDOW_CLOSED");
  if(rows[0].evidence_due_at&&new Date(rows[0].evidence_due_at).getTime()<Date.now())fail("ORDER_DISPUTE_EVIDENCE_DEADLINE_PASSED");
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_dispute_evidence
   (tenant_id,dispute_id,evidence_type,title,reference_uri,content_hash,note,created_by)
   VALUES(:tenantId,:disputeId,:type,:title,:uri,:hash,:note,:actor)
   ON CONFLICT(tenant_id,dispute_id,content_hash) DO NOTHING RETURNING id,evidence_type AS "evidenceType",title,reference_uri AS "referenceUri",content_hash AS "contentHash"`,
   {replacements:{tenantId,disputeId,evidenceType:input.evidenceType,type:input.evidenceType,title:input.title.trim(),
    uri:input.referenceUri,hash:input.contentHash.toLowerCase(),note:input.note.trim(),actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length)fail("DISPUTE_EVIDENCE_ALREADY_ATTACHED");
  await sequelize.query(`INSERT INTO commerce.order_dispute_events(tenant_id,dispute_id,event_type,note,occurred_at)
   VALUES(:tenantId,:disputeId,'evidence_added',:note,now())`,
   {replacements:{tenantId,disputeId,note:input.note.trim()},transaction:tx});
  return inserted[0];
 });
}

export async function transitionOrderDispute(tenantId:string,storeId:string,actorId:string,disputeId:string,input:{
 status:"evidence_submitted"|"closed";note:string;
}){
 if(input.note.trim().length<5)fail("DISPUTE_TRANSITION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.status,d.order_id,d.reason_code,d.evidence_due_at,o.fulfilment_method
   FROM commerce.order_disputes d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.id=:id FOR UPDATE OF d,o`,
   {replacements:{tenantId,storeId,id:disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_DISPUTE_NOT_FOUND",404);
  const current=rows[0].status as RefundDisputeStatus;
  if(!canTransitionRefundDispute(current,input.status))fail("INVALID_ORDER_DISPUTE_TRANSITION");
  if(input.status==="evidence_submitted"){
   const evidence=await sequelize.query<any>(`SELECT evidence_type AS "evidenceType" FROM commerce.order_dispute_evidence
    WHERE tenant_id=:tenantId AND dispute_id=:id ORDER BY created_at,id`,
    {replacements:{tenantId,id:disputeId},type:QueryTypes.SELECT,transaction:tx});
   const readiness=evaluateCommerceDisputeEvidenceReadiness({reasonCode:rows[0].reason_code,fulfilmentMethod:rows[0].fulfilment_method,evidenceTypes:evidence.map((item:any)=>String(item.evidenceType)),evidenceDueAt:rows[0].evidence_due_at});
   if(readiness.deadlineInvalid)fail("DISPUTE_EVIDENCE_DEADLINE_INVALID",409);if(readiness.deadlinePassed)fail("DISPUTE_EVIDENCE_DEADLINE_PASSED",409);
   if(!readiness.ready)fail("DISPUTE_EVIDENCE_INCOMPLETE:"+readiness.missingEvidenceTypes.join(","),409);
  }
  await sequelize.query(`UPDATE commerce.order_disputes SET status=:status,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:disputeId,status:input.status},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_dispute_events(tenant_id,dispute_id,event_type,note,actor_user_id,occurred_at)
   VALUES(:tenantId,:disputeId,'operator_transition',:note,:actor,now())`,
   {replacements:{tenantId,disputeId,note:input.note.trim(),actor:actorId},transaction:tx});
  return {disputeId,status:input.status};
 });
}

export async function listCustomerOrderDisputes(tenantId:string,userId:string,orderId:string,storeId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT d.id,d.provider_code AS "providerCode",d.provider_dispute_id AS "providerDisputeId",
   d.amount_minor::text AS "amountMinor",d.currency_code AS "currencyCode",d.reason_code AS "reasonCode",
   d.status,d.evidence_due_at AS "evidenceDueAt",d.opened_at AS "openedAt"
  FROM commerce.order_disputes d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  WHERE d.tenant_id=:tenantId AND d.order_id=:orderId AND c.user_id=:userId
   AND (:storeId IS NULL OR d.store_id=:storeId) ORDER BY d.opened_at DESC LIMIT 20`,
  {replacements:{tenantId,userId,orderId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listStoreDisputeEvidenceManualReview(tenantId:string,storeId:string,limit=50,cursor?:string){
 return withTenantTransaction(tenantId,async tx=>{
  const scope={tenantId,storeId};
  const summaryRows=await sequelize.query<any>(`
   SELECT count(*)::int AS "total",
    count(*) FILTER(WHERE d.evidence_due_at<now())::int AS "overdue",
    count(*) FILTER(WHERE d.evidence_due_at>=now() AND d.evidence_due_at<now()+interval '24 hours')::int AS "dueWithin24Hours",
    count(*) FILTER(WHERE s.request_snapshot_sha256 IS NULL)::int AS "legacyWithoutSnapshot",
    count(*) FILTER(WHERE s.request_snapshot_sha256 IS NOT NULL)::int AS "snapshotBacked",
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM commerce.order_dispute_evidence_manual_reviews r WHERE r.tenant_id=s.tenant_id AND r.submission_id=s.id))::int AS "reviewed",
    count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM commerce.order_dispute_evidence_manual_reviews r WHERE r.tenant_id=s.tenant_id AND r.submission_id=s.id))::int AS "unreviewed",
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM commerce.order_dispute_evidence_manual_reviews r WHERE r.tenant_id=s.tenant_id AND r.submission_id=s.id AND r.action='escalated'))::int AS "escalated",
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM commerce.order_dispute_evidence_manual_reviews r WHERE r.tenant_id=s.tenant_id AND r.submission_id=s.id AND r.action='awaiting_provider'))::int AS "awaitingProvider",
    min(s.updated_at) AS "oldestUpdatedAt"
   FROM commerce.order_dispute_evidence_submissions s
   JOIN commerce.order_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND d.store_id=:storeId AND s.status='unknown'`,
   {replacements:scope,type:QueryTypes.SELECT,transaction:tx});
  const items=await sequelize.query<any>(`
   SELECT s.id AS "submissionId",s.dispute_id AS "disputeId",o.order_number AS "orderNumber",
    d.provider_code AS "providerCode",d.provider_dispute_id AS "providerDisputeId",
    d.evidence_due_at AS "evidenceDueAt",s.status,s.provider_submission_id AS "providerSubmissionId",
    s.http_status AS "httpStatus",s.reason,s.request_snapshot_sha256 AS "requestSnapshotSha256",
    s.submitted_by AS "submittedBy",s.created_at AS "createdAt",s.updated_at AS "updatedAt",
    mr.action AS "latestReviewAction",mr.note AS "latestReviewNote",mr.actor_user_id AS "latestReviewActorId",
    mr.created_at AS "latestReviewAt",u.email AS "latestReviewActorEmail",
    (d.evidence_due_at IS NOT NULL AND d.evidence_due_at<now()) AS "deadlinePassed",
    (d.evidence_due_at IS NOT NULL AND d.evidence_due_at>=now() AND d.evidence_due_at<now()+interval '24 hours') AS "deadlineWithin24Hours",
    (s.request_snapshot_sha256 IS NULL) AS "legacyWithoutSnapshot"
   FROM commerce.order_dispute_evidence_submissions s
   JOIN commerce.order_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
   JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   LEFT JOIN LATERAL (SELECT action,note,actor_user_id,created_at FROM commerce.order_dispute_evidence_manual_reviews r
    WHERE r.tenant_id=s.tenant_id AND r.submission_id=s.id ORDER BY r.created_at DESC,r.id DESC LIMIT 1) mr ON true
   LEFT JOIN identity.users u ON u.id=mr.actor_user_id
   WHERE s.tenant_id=:tenantId AND d.store_id=:storeId AND s.status='unknown'
    AND (:cursor IS NULL OR s.id<CAST(:cursor AS uuid))
   ORDER BY s.id DESC LIMIT :fetchLimit`,
   {replacements:{...scope,cursor:cursor??null,fetchLimit:limit+1},type:QueryTypes.SELECT,transaction:tx});
  const hasMore=items.length>limit;
  const pageItems=hasMore?items.slice(0,limit):items;
  return {summary:summaryRows[0]??{total:0,overdue:0,dueWithin24Hours:0,legacyWithoutSnapshot:0,snapshotBacked:0,reviewed:0,unreviewed:0,escalated:0,awaitingProvider:0,oldestUpdatedAt:null},
   items:pageItems,hasMore,nextCursor:hasMore?pageItems[pageItems.length-1]?.submissionId??null:null};
 });
}

export async function recordStoreDisputeEvidenceManualReview(tenantId:string,storeId:string,submissionId:string,actorId:string,input:{
 action:"provider_contacted"|"awaiting_provider"|"evidence_corrected"|"escalated";note:string;idempotencyKey:string;
}){
 const note=input.note.trim();if(note.length<8||note.length>500)fail("DISPUTE_EVIDENCE_MANUAL_REVIEW_NOTE_REQUIRED",400);
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_DISPUTE_EVIDENCE_MANUAL_REVIEW_IDEMPOTENCY_KEY",400);
 const requestFingerprint=createHash("sha256").update(JSON.stringify({action:input.action,note})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.status FROM commerce.order_dispute_evidence_submissions s
   JOIN commerce.order_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND d.store_id=:storeId AND s.id=:submissionId FOR UPDATE OF s,d`,
   {replacements:{tenantId,storeId,submissionId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("COMMERCE_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND",404);
  const prior=await sequelize.query<any>(`SELECT id,submission_id AS "submissionId",action,note,
   actor_user_id AS "actorUserId",created_at AS "createdAt",request_fingerprint AS "requestFingerprint"
   FROM commerce.order_dispute_evidence_manual_reviews
   WHERE tenant_id=:tenantId AND submission_id=:submissionId AND idempotency_key=:key FOR UPDATE`,
   {replacements:{tenantId,submissionId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].requestFingerprint!==requestFingerprint)fail("DISPUTE_EVIDENCE_MANUAL_REVIEW_IDEMPOTENCY_CONFLICT",409);return {...prior[0],replayed:true};}
  if(rows[0].status!=="unknown")fail("COMMERCE_DISPUTE_EVIDENCE_MANUAL_REVIEW_REQUIRES_UNKNOWN_OUTCOME",409);
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_dispute_evidence_manual_reviews
   (tenant_id,submission_id,actor_user_id,action,note,idempotency_key,request_fingerprint)
   VALUES(:tenantId,:submissionId,:actorId,:action,:note,:key,:requestFingerprint)
   RETURNING id,submission_id AS "submissionId",action,note,actor_user_id AS "actorUserId",created_at AS "createdAt"`,
   {replacements:{tenantId,submissionId,actorId,action:input.action,note,key:input.idempotencyKey,requestFingerprint},type:QueryTypes.SELECT,transaction:tx});
  return {...inserted[0],replayed:false};
 });
}
export async function listStoreDisputeEvidenceManualReviewHistory(tenantId:string,storeId:string,submissionId:string,limit=50,cursor?:string){
 return withTenantTransaction(tenantId,async tx=>{
  const owned=await sequelize.query<any>(`SELECT s.id FROM commerce.order_dispute_evidence_submissions s
   JOIN commerce.order_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND d.store_id=:storeId AND s.id=:submissionId`,
   {replacements:{tenantId,storeId,submissionId},type:QueryTypes.SELECT,transaction:tx});
  if(!owned.length)fail("COMMERCE_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`SELECT r.id,r.action,r.note,r.actor_user_id AS "actorUserId",
   u.email AS "actorEmail",r.created_at AS "createdAt"
   FROM commerce.order_dispute_evidence_manual_reviews r
   LEFT JOIN identity.users u ON u.id=r.actor_user_id
   WHERE r.tenant_id=:tenantId AND r.submission_id=:submissionId
    AND (:cursor IS NULL OR r.id<CAST(:cursor AS uuid))
   ORDER BY r.id DESC LIMIT :fetchLimit`,
   {replacements:{tenantId,submissionId,cursor:cursor??null,fetchLimit:limit+1},type:QueryTypes.SELECT,transaction:tx});
  const hasMore=rows.length>limit,items=hasMore?rows.slice(0,limit):rows;
  return {items,hasMore,nextCursor:hasMore?items[items.length-1]?.id??null:null};
 });
}
