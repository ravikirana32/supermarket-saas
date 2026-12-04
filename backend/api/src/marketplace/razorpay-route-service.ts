import {createHmac,timingSafeEqual,createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {assessTransferReversalSnapshot,assessTransferReversalTotal} from "./transfer-reversal-accounting.js";
import {reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction} from "../loyalty/service.js";
import {validateRazorpayWebhookEnvelope} from "./razorpay-webhook-contract.js";
import {assessRefundWebhook} from "./refund-webhook-policy.js";
import {assessPaymentCapture,assessPaymentFailure} from "./payment-capture-webhook-policy.js";
import {assessMarketplaceTransferSnapshot,assessTransferWebhookTransition,matchesMarketplaceTransfer} from "./transfer-webhook-policy.js";
import {postMarketplaceSellerReserveJournalInTransaction} from "../platform/finance-ledger-service.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const credentials=()=>{const keyId=process.env.RAZORPAY_KEY_ID?.trim(),keySecret=process.env.RAZORPAY_KEY_SECRET?.trim();if(!keyId||!keySecret)fail("RAZORPAY_NOT_CONFIGURED",503);return {keyId:keyId!,keySecret:keySecret!};};
const api=async(path:string,method:"GET"|"POST",body?:unknown,idempotencyKey?:string)=>{
 const c=credentials();const response=await fetch("https://api.razorpay.com"+path,{method,headers:{authorization:"Basic "+Buffer.from(c.keyId+":"+c.keySecret).toString("base64"),"content-type":"application/json",...(idempotencyKey?{"X-Razorpay-Idempotency-Key":idempotencyKey}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 const data:any=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error("RAZORPAY_"+String(data?.error?.code??"REQUEST_FAILED")),{statusCode:502,providerStatus:response.status});
 return data;
};
async function userTx<T>(userId:string,fn:(tx:any)=>Promise<T>){return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:u,true)",{replacements:{u:userId},transaction:tx});return fn(tx);});}

export async function configureRouteAccount(input:{tenantId:string;storeId:string;linkedAccountId:string;commissionBps:number;enabled:boolean;actorId:string}){
 if(!/^acc_[A-Za-z0-9]+$/.test(input.linkedAccountId)||!Number.isInteger(input.commissionBps)||input.commissionBps<0||input.commissionBps>10000)fail("RAZORPAY_ROUTE_ACCOUNT_CONFIGURATION_INVALID",400);
 return sequelize.transaction(async tx=>{
  await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:input.tenantId},transaction:tx});
  const stores=await sequelize.query<any>("SELECT id FROM store.stores WHERE tenant_id=:t AND id=:s AND status='active'",{replacements:{t:input.tenantId,s:input.storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)fail("MARKETPLACE_STORE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO marketplace.razorpay_route_accounts(tenant_id,store_id,linked_account_id,commission_bps,enabled,created_by,updated_by)
   VALUES(:t,:s,:account,:bps,:enabled,:actor,:actor)
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET linked_account_id=EXCLUDED.linked_account_id,commission_bps=EXCLUDED.commission_bps,enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING tenant_id AS "tenantId",store_id AS "storeId",linked_account_id AS "linkedAccountId",commission_bps AS "commissionBps",enabled,updated_at AS "updatedAt"`,
   {replacements:{t:input.tenantId,s:input.storeId,account:input.linkedAccountId,bps:input.commissionBps,enabled:input.enabled,actor:input.actorId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}

export async function createMarketplaceRazorpayOrder(userId:string,parentOrderId:string,idempotencyKey:string,requestedAmountMinor?:string){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(idempotencyKey))fail("INVALID_IDEMPOTENCY_KEY",400);
 if(requestedAmountMinor!==undefined&&(!/^[1-9][0-9]{0,17}$/.test(requestedAmountMinor)))fail("INVALID_MARKETPLACE_PARTIAL_PAYMENT_AMOUNT",400);
 const prepared=await userTx(userId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:"marketplace-razorpay:"+parentOrderId},transaction:tx});
  const parents=await sequelize.query<any>("SELECT id,order_number,status,payment_method,total_minor::text,currency_code,captured_total_minor::text,created_at FROM marketplace.parent_orders WHERE id=:id AND user_id=:u FOR UPDATE",{replacements:{id:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  const p=parents[0];if(!p)fail("MARKETPLACE_ORDER_NOT_FOUND",404);
  if(p.payment_method!=="online"||!["payment_pending","partially_paid"].includes(p.status))fail("MARKETPLACE_ORDER_NOT_PAYABLE",409);
  if(String(p.currency_code).trim().toUpperCase()!=="INR")fail("RAZORPAY_ROUTE_REQUIRES_INR_SETTLEMENT",409);
  const policyRows=await sequelize.query<any>("SELECT enabled,reserve_bps,hold_days,policy_version FROM marketplace.platform_seller_reserve_policies WHERE currency_code='INR'",{type:QueryTypes.SELECT,transaction:tx});
  const reservePolicy=policyRows[0]?{enabled:Boolean(policyRows[0].enabled),reserveBps:Number(policyRows[0].reserve_bps),holdDays:Number(policyRows[0].hold_days),version:Number(policyRows[0].policy_version)}:{enabled:false,reserveBps:0,holdDays:30,version:0};
  const priorKey=await sequelize.query<any>("SELECT id,idempotency_key,provider_order_id,status,amount_minor::text FROM marketplace.parent_payment_attempts WHERE parent_order_id=:id AND user_id=:u AND idempotency_key=:key FOR UPDATE",{replacements:{id:parentOrderId,u:userId,key:idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(priorKey.length){
   const old=priorKey[0];
   if(old.status==="created"&&old.provider_order_id)return {existing:true,parent:p,attempt:old};
   if(old.status==="captured")return {existing:true,parent:p,attempt:old};
   fail("MARKETPLACE_PAYMENT_ATTEMPT_REQUIRES_RECONCILIATION",409);
  }
  const active=await sequelize.query<any>("SELECT id FROM marketplace.parent_payment_attempts WHERE parent_order_id=:id AND user_id=:u AND status IN ('creating','created','outcome_unknown') LIMIT 1 FOR UPDATE",{replacements:{id:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  if(active.length)fail("MARKETPLACE_PAYMENT_ATTEMPT_REQUIRES_RECONCILIATION",409);
  const captured=BigInt(String(p.captured_total_minor??"0"));
  const total=BigInt(p.total_minor);const remaining=total-captured;
  if(remaining<=0n)fail("MARKETPLACE_ORDER_ALREADY_PAID",409);
  const paymentAmount=requestedAmountMinor===undefined?remaining:BigInt(requestedAmountMinor);
  if(paymentAmount<=0n||paymentAmount>remaining)fail("MARKETPLACE_PARTIAL_PAYMENT_EXCEEDS_REMAINING_BALANCE",409);
  if(paymentAmount>9007199254740991n)fail("MARKETPLACE_PAYMENT_AMOUNT_OUT_OF_PROVIDER_RANGE",409);
  const children=await sequelize.query<any>(`SELECT c.id,c.tenant_id,c.store_id,c.order_id,c.store_name,
   c.settlement_amount_minor::text AS amount,c.captured_amount_minor::text AS capturedAmount,c.currency_code,c.sequence_number
   FROM marketplace.parent_order_children c WHERE c.parent_order_id=:id AND c.user_id=:u ORDER BY c.sequence_number FOR UPDATE`,
   {replacements:{id:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  if(children.length<2)fail("MARKETPLACE_ORDER_CHILDREN_INCOMPLETE",409);
  if(children.some((c:any)=>String(c.currency_code).trim().toUpperCase()!=="INR"))fail("RAZORPAY_ROUTE_CHILD_CURRENCY_MUST_BE_INR",409);
  const remainingByChild=children.map((c:any)=>({child:c,remaining:BigInt(c.amount)-BigInt(c.capturedAmount??"0")}));
  if(remainingByChild.some((x:any)=>x.remaining<0n))fail("MARKETPLACE_CHILD_CAPTURE_TOTAL_INVALID",409);
  const remainingSum=remainingByChild.reduce((n:bigint,x:any)=>n+x.remaining,0n);
  if(remainingSum!==remaining)fail("MARKETPLACE_PARENT_CHILD_CAPTURE_TOTAL_MISMATCH",409);
  const allocations=remainingByChild.map((x:any)=>({child:x.child,gross:(paymentAmount*x.remaining)/remaining,rem:(paymentAmount*x.remaining)%remaining}));
  let allocated=allocations.reduce((n:bigint,x:any)=>n+x.gross,0n);
  let pennies=paymentAmount-allocated;
  for(const a of [...allocations].sort((x:any,y:any)=>x.rem===y.rem?Number(x.child.sequence_number)-Number(y.child.sequence_number):x.rem>y.rem?-1:1)){
   if(pennies<=0n)break;if(a.gross<BigInt(a.child.amount)-BigInt(a.child.capturedAmount??"0")){a.gross++;pennies--;}
  }
  if(pennies!==0n)fail("MARKETPLACE_PARTIAL_PAYMENT_ALLOCATION_FAILED",500);
  const transfers=[];
  for(const a of allocations){
   const gross=a.gross;if(gross<=0n)continue;
   const child=a.child;
   await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:child.tenant_id},transaction:tx});
   const account=await sequelize.query<any>("SELECT linked_account_id,commission_bps FROM marketplace.razorpay_route_accounts WHERE tenant_id=:t AND store_id=:s AND enabled=true",{replacements:{t:child.tenant_id,s:child.store_id},type:QueryTypes.SELECT,transaction:tx});
   if(!account.length)fail("MARKETPLACE_STORE_RAZORPAY_LINKED_ACCOUNT_MISSING",409);
   const bps=BigInt(account[0].commission_bps),net=(gross*(10000n-bps))/10000n;
   let payoutAmount=net,recoveryOffset=0n;const recoveryAllocations:any[]=[];
   if(net>0n){
    const recoveries=await sequelize.query<any>(`SELECT id,parent_dispute_id AS "parentDisputeId",shortfall_amount_minor::text AS "shortfallAmountMinor",
     reserved_amount_minor::text AS "reservedAmountMinor" FROM marketplace.parent_order_dispute_recoveries
     WHERE user_id=:userId AND tenant_id=:tenantId AND store_id=:storeId AND currency_code='INR'
      AND status='seller_receivable' AND shortfall_amount_minor>reserved_amount_minor ORDER BY created_at,id FOR UPDATE`,
     {replacements:{userId,tenantId:child.tenant_id,storeId:child.store_id},type:QueryTypes.SELECT,transaction:tx});
    for(const recovery of recoveries){
     if(payoutAmount<=0n)break;
     const available=BigInt(recovery.shortfallAmountMinor)-BigInt(recovery.reservedAmountMinor);
     const offset=payoutAmount<available?payoutAmount:available;if(offset<=0n)continue;
     const reserved=await sequelize.query<any>(`UPDATE marketplace.parent_order_dispute_recoveries
      SET reserved_amount_minor=reserved_amount_minor+:offset::bigint,updated_at=now()
      WHERE id=:id AND user_id=:userId AND shortfall_amount_minor-reserved_amount_minor>=:offset::bigint
      RETURNING parent_dispute_id,parent_order_id,tenant_id`,
      {replacements:{offset:offset.toString(),id:recovery.id,userId},type:QueryTypes.SELECT,transaction:tx});
     if(!reserved.length)fail("MARKETPLACE_SELLER_RECOVERY_RESERVATION_CONFLICT",409);
     await sequelize.query(`INSERT INTO marketplace.parent_order_dispute_recovery_events
      (recovery_id,parent_dispute_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata)
      VALUES(:recoveryId,:disputeId,:parentId,:userId,:tenantId,:eventKey,'future_payout_reserved',CAST(:metadata AS jsonb))
      ON CONFLICT(tenant_id,event_key) DO NOTHING`,
      {replacements:{recoveryId:recovery.id,disputeId:recovery.parentDisputeId,parentId:parentOrderId,userId,tenantId:child.tenant_id,
       eventKey:'future-payout-reserved:'+idempotencyKey+':'+recovery.id,
       metadata:JSON.stringify({payoutParentOrderId:parentOrderId,amountMinor:offset.toString(),currencyCode:'INR'})},transaction:tx});
     recoveryOffset+=offset;payoutAmount-=offset;recoveryAllocations.push({recoveryId:recovery.id,parentDisputeId:recovery.parentDisputeId,amount:offset.toString()});
    }
   }
   const reserveBps=reservePolicy.enabled?BigInt(reservePolicy.reserveBps):0n;
   const reserveAmount=net>0n?(payoutAmount*reserveBps)/10000n:0n;
   payoutAmount-=reserveAmount;
   if(net>0n)transfers.push({parentChildId:child.id,tenantId:child.tenant_id,storeId:child.store_id,sequenceNumber:child.sequence_number,account:account[0].linked_account_id,
    amount:payoutAmount.toString(),gross:gross.toString(),commission:(gross-net).toString(),recoveryOffset:recoveryOffset.toString(),recoveryAllocations,
    reserveAmount:reserveAmount.toString(),reserveBps:Number(reserveBps),reserveHoldDays:reservePolicy.holdDays,reservePolicyVersion:reservePolicy.version});
   else transfers.push({parentChildId:child.id,tenantId:child.tenant_id,storeId:child.store_id,sequenceNumber:child.sequence_number,account:account[0].linked_account_id,
    amount:"0",gross:gross.toString(),commission:gross.toString(),recoveryOffset:"0",recoveryAllocations:[],
    reserveAmount:"0",reserveBps:0,reserveHoldDays:reservePolicy.holdDays,reservePolicyVersion:reservePolicy.version});
  }
  const attemptNumber=await sequelize.query<any>("SELECT COALESCE(MAX(attempt_number),0)::int+1 AS n FROM marketplace.parent_payment_attempts WHERE parent_order_id=:id AND user_id=:u",{replacements:{id:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  const created=await sequelize.query<any>(`INSERT INTO marketplace.parent_payment_attempts(parent_order_id,user_id,idempotency_key,attempt_number,amount_minor,currency_code,status,allocation_snapshot)
   VALUES(:id,:u,:key,:attemptNumber,:amount,'INR','creating',CAST(:snapshot AS jsonb)) RETURNING id`,
   {replacements:{id:parentOrderId,u:userId,key:idempotencyKey,attemptNumber:attemptNumber[0].n,amount:paymentAmount.toString(),snapshot:JSON.stringify(transfers)},type:QueryTypes.SELECT,transaction:tx});
  for(const item of transfers){
   const reserveAmount=BigInt(String(item.reserveAmount??"0"));
   if(reserveAmount>0n){
    const reserveRows=await sequelize.query<any>("INSERT INTO marketplace.parent_payment_seller_reserves(attempt_id,parent_order_id,user_id,parent_child_id,tenant_id,store_id,currency_code,gross_amount_minor,commission_amount_minor,recovery_offset_minor,reserve_bps,reserve_amount_minor,payout_amount_minor,policy_version,hold_days,hold_until,status) VALUES(:attemptId,:parentId,:userId,:childId,:tenantId,:storeId,'INR',:gross,:commission,:recoveryOffset,:reserveBps,:reserveAmount,:payoutAmount,:policyVersion,:holdDays,NULL,'reserved') RETURNING id,hold_until AS \"holdUntil\"",
     {replacements:{attemptId:created[0].id,parentId:parentOrderId,userId,childId:item.parentChildId,tenantId:item.tenantId,storeId:item.storeId,gross:item.gross,commission:item.commission,recoveryOffset:item.recoveryOffset,reserveBps:item.reserveBps,reserveAmount:reserveAmount.toString(),payoutAmount:item.amount,policyVersion:item.reservePolicyVersion,holdDays:item.reserveHoldDays},type:QueryTypes.SELECT,transaction:tx});
    await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_events(reserve_id,attempt_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:reserveId,:attemptId,:parentId,:userId,:tenantId,:eventKey,'reserve_reserved',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
     {replacements:{reserveId:reserveRows[0].id,attemptId:created[0].id,parentId:parentOrderId,userId,tenantId:item.tenantId,eventKey:"seller-reserve-reserved:"+created[0].id+":"+item.parentChildId,metadata:JSON.stringify({storeId:item.storeId,reserveAmountMinor:reserveAmount.toString(),currencyCode:"INR",reserveBps:item.reserveBps,holdDays:item.reserveHoldDays,policyVersion:item.reservePolicyVersion})},transaction:tx});
   }
  }
  for(const item of transfers)for(const allocation of (Array.isArray(item.recoveryAllocations)?item.recoveryAllocations:[])){
   await sequelize.query(`INSERT INTO marketplace.parent_order_dispute_recovery_reservations
    (recovery_id,parent_payment_attempt_id,parent_order_id,user_id,tenant_id,store_id,amount_minor,status)
    VALUES(:recoveryId,:attemptId,:parentId,:userId,:tenantId,:storeId,:amount,'reserved')
    ON CONFLICT(recovery_id,parent_payment_attempt_id) DO NOTHING`,
    {replacements:{recoveryId:allocation.recoveryId,attemptId:created[0].id,parentId:parentOrderId,userId,tenantId:item.tenantId,storeId:item.storeId,amount:allocation.amount},transaction:tx});
  }
  return {existing:false,parent:p,attempt:{id:created[0].id,amountMinor:paymentAmount.toString(),attemptNumber:attemptNumber[0].n},transfers};
 });
 if(prepared.existing)return {attemptId:prepared.attempt.id,providerOrderId:prepared.attempt.provider_order_id,status:prepared.attempt.status,amountMinor:Number(prepared.attempt.amount_minor),replayed:true,keyId:credentials().keyId};
 try{
  const orderAmount=Number(prepared.attempt.amountMinor);if(!Number.isSafeInteger(orderAmount)||orderAmount<=0)fail("MARKETPLACE_PAYMENT_AMOUNT_OUT_OF_RANGE",409);
  const order=await api("/v1/orders","POST",{amount:orderAmount,currency:"INR",receipt:String(prepared.parent.order_number).slice(0,40),payment_capture:1,notes:{parentOrderId,userId,attemptId:prepared.attempt.id,attemptNumber:String(prepared.attempt.attemptNumber)},transfers:prepared.transfers.filter((t:any)=>Number(t.amount)>0).map((t:any)=>({account:t.account,amount:Number(t.amount),currency:"INR",notes:{parentOrderId,parentChildId:t.parentChildId,storeId:t.storeId,userId,recoveryOffsetMinor:t.recoveryOffset??"0",reserveHoldMinor:t.reserveAmount??"0",reservePolicyVersion:String(t.reservePolicyVersion??0)},linked_account_notes:["storeId"]}))},idempotencyKey);
  await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_attempts SET provider_order_id=:oid,status='created',provider_response=CAST(:response AS jsonb),updated_at=now() WHERE id=:id AND parent_order_id=:parentId",{replacements:{oid:order.id,response:JSON.stringify({id:order.id,status:order.status}),id:prepared.attempt.id,parentId:parentOrderId},transaction:tx}));
  await sequelize.query("INSERT INTO marketplace.razorpay_webhook_lookup(provider_order_id,parent_order_id,user_id) VALUES(:oid,:parent,:u) ON CONFLICT(provider_order_id) DO NOTHING",{replacements:{oid:order.id,parent:parentOrderId,u:userId}});
  return {attemptId:prepared.attempt.id,attemptNumber:prepared.attempt.attemptNumber,providerOrderId:order.id,keyId:credentials().keyId,amountMinor:orderAmount,currencyCode:"INR",status:"created",replayed:false};
 }catch(error:any){
  await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_attempts SET status='outcome_unknown',failure_code=:code,updated_at=now() WHERE id=:id",{replacements:{code:String(error?.message??"PROVIDER_ERROR").slice(0,80),id:prepared.attempt.id},transaction:tx}));
  throw error;
 }
}

export async function processMarketplaceRazorpayWebhook(raw:Buffer,signature:string,eventId:string){
 const secret=process.env.RAZORPAY_WEBHOOK_SECRET;if(!secret)fail("RAZORPAY_WEBHOOK_SECRET_NOT_CONFIGURED",503);
 if(!/^[a-f0-9]{64}$/i.test(signature))fail("RAZORPAY_WEBHOOK_SIGNATURE_REQUIRED",401);
 const expected=createHmac("sha256",secret).update(raw).digest(),given=Buffer.from(signature,"hex");
 if(expected.length!==given.length||!timingSafeEqual(expected,given))fail("RAZORPAY_WEBHOOK_SIGNATURE_INVALID",401);
 let body:any;try{body=JSON.parse(raw.toString("utf8"));}catch{fail("RAZORPAY_WEBHOOK_JSON_INVALID",400);}
 const event=String(body?.event??"");
 const envelope=validateRazorpayWebhookEnvelope(eventId,event);
 if(envelope!=="valid")fail(envelope==="INVALID_EVENT_ID"?"RAZORPAY_WEBHOOK_EVENT_ID_INVALID":"RAZORPAY_WEBHOOK_EVENT_UNSUPPORTED",400);
 const entity=event==="payment.captured"||event==="payment.failed"?body.payload?.payment?.entity:
  event==="refund.processed"||event==="refund.failed"?body.payload?.refund?.entity:
  body.payload?.transfer?.entity;
 if(!entity||typeof entity!=="object"||Array.isArray(entity))fail("RAZORPAY_WEBHOOK_ENTITY_MISSING",400);
 const notes=entity.notes??{};let parentOrderId=String(notes.parentOrderId??"");let userId=String(notes.userId??"");
 if(!/^[0-9a-f-]{36}$/i.test(parentOrderId)||!/^[0-9a-f-]{36}$/i.test(userId)){
  const providerOrderId=String(entity.order_id??"");const providerPaymentId=String(entity.payment_id??"");
  const lookup=await sequelize.query<any>("SELECT parent_order_id AS \"parentOrderId\",user_id AS \"userId\" FROM marketplace.razorpay_webhook_lookup WHERE (:orderId<>'' AND provider_order_id=:orderId) OR (:paymentId<>'' AND provider_payment_id=:paymentId) LIMIT 1",{replacements:{orderId:providerOrderId,paymentId:providerPaymentId},type:QueryTypes.SELECT});
  if(!lookup.length)return {ignored:true,reason:"UNRELATED_RAZORPAY_EVENT"};parentOrderId=lookup[0].parentOrderId;userId=lookup[0].userId;
 }
 const hash=createHash("sha256").update(raw).digest("hex");
 return userTx(userId,async tx=>{
  const inserted=await sequelize.query<any>("INSERT INTO marketplace.razorpay_webhook_events(user_id,event_id,event_type,payload_hash) VALUES(:u,:e,:type,:hash) ON CONFLICT(event_id) DO NOTHING RETURNING event_id",{replacements:{u:userId,e:eventId,type:event,hash},type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length){const old=await sequelize.query<any>("SELECT user_id,payload_hash FROM marketplace.razorpay_webhook_events WHERE event_id=:e",{replacements:{e:eventId},type:QueryTypes.SELECT,transaction:tx});if(old[0]?.user_id!==userId||old[0]?.payload_hash!==hash)fail("RAZORPAY_WEBHOOK_EVENT_COLLISION",409);return {duplicate:true,event};}
  if(event==="payment.failed"){
   await sequelize.query("SELECT id FROM marketplace.parent_orders WHERE id=:p AND user_id=:u FOR UPDATE",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
   const attempts=await sequelize.query<any>("SELECT id,provider_order_id,provider_payment_id,amount_minor::text,status FROM marketplace.parent_payment_attempts WHERE parent_order_id=:p AND user_id=:u AND provider_order_id=:orderId FOR UPDATE",{replacements:{p:parentOrderId,u:userId,orderId:String(entity.order_id??"")},type:QueryTypes.SELECT,transaction:tx});
   if(!attempts.length)return {ignored:true,reason:"PAYMENT_ORDER_NOT_FOR_MARKETPLACE"};
   const attempt=attempts[0];
   if(!entity.order_id||String(entity.amount)!==attempt.amount_minor||String(entity.currency).toUpperCase()!=="INR")fail("RAZORPAY_PAYMENT_FAILURE_AMOUNT_OR_ORDER_MISMATCH",409);
   const assessment=assessPaymentFailure({attemptStatus:String(attempt.status),storedPaymentId:attempt.provider_payment_id??null,incomingPaymentId:entity.id,providerStatus:entity.status});
   if(assessment.status==="duplicate")return {processed:true,event,duplicate:true};
   if(assessment.status==="conflict"||assessment.status==="invalid"){
    await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_payment_failure_conflict",m:JSON.stringify({reason:assessment.reason,providerOrderId:entity.order_id,providerPaymentId:entity.id,attemptId:attempt.id})},transaction:tx});
    return {processed:true,event,status:"attention_required",reason:assessment.reason};
   }
   const priorFailure=await sequelize.query<any>("SELECT id FROM marketplace.parent_order_events WHERE parent_order_id=:p AND user_id=:u AND event_type='marketplace_razorpay_payment_failed' AND metadata->>'providerPaymentId'=:pid LIMIT 1",{replacements:{p:parentOrderId,u:userId,pid:String(entity.id)},type:QueryTypes.SELECT,transaction:tx});
   if(priorFailure.length)return {processed:true,event,duplicate:true};
   await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_razorpay_payment_failed",m:JSON.stringify({attemptId:attempt.id,providerOrderId:entity.order_id,providerPaymentId:entity.id,providerErrorCode:entity.error_code??null})},transaction:tx});
   return {processed:true,event,paymentAttemptStatus:attempt.status,retrySameProviderOrder:true};
  }
   if(event==="payment.captured"){
   const parents=await sequelize.query<any>("SELECT id,total_minor::text,captured_total_minor::text,status FROM marketplace.parent_orders WHERE id=:p AND user_id=:u FOR UPDATE",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
   if(!parents.length)return {ignored:true,reason:"MARKETPLACE_PARENT_ORDER_NOT_FOUND"};
   const parent=parents[0];
   const attempts=await sequelize.query<any>("SELECT id,provider_order_id,provider_payment_id,amount_minor::text,status,allocation_snapshot FROM marketplace.parent_payment_attempts WHERE parent_order_id=:p AND user_id=:u AND provider_order_id=:orderId FOR UPDATE",{replacements:{p:parentOrderId,u:userId,orderId:String(entity.order_id??"")},type:QueryTypes.SELECT,transaction:tx});
   if(!attempts.length)return {ignored:true,reason:"PAYMENT_ORDER_NOT_FOR_MARKETPLACE"};
   const attempt=attempts[0];
   if(!entity.order_id||String(entity.amount)!==attempt.amount_minor||String(entity.currency).toUpperCase()!=="INR")fail("RAZORPAY_CAPTURE_AMOUNT_OR_ORDER_MISMATCH",409);
   const capture=assessPaymentCapture({attemptStatus:String(attempt.status),storedPaymentId:attempt.provider_payment_id??null,incomingPaymentId:entity.id,anotherAttemptCaptured:false});
   if(capture.status==="duplicate")return {processed:true,event,duplicate:true};
   if(capture.status!=="accept"){
    await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:metadata AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_razorpay_capture_conflict",metadata:JSON.stringify({reason:capture.status,providerOrderId:entity.order_id,providerPaymentId:entity.id,attemptId:attempt.id})},transaction:tx});
    return {processed:true,event,status:"attention_required",reason:capture.status};
   }
   const capturedBefore=BigInt(String(parent.captured_total_minor??"0")),parentTotal=BigInt(parent.total_minor),attemptAmount=BigInt(attempt.amount_minor);
   if(capturedBefore+attemptAmount>parentTotal){
    await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,'marketplace_razorpay_capture_overpayment',CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,m:JSON.stringify({attemptId:attempt.id,attemptAmount:attempt.amount_minor,capturedBefore:capturedBefore.toString(),parentTotal:parentTotal.toString(),providerPaymentId:entity.id})},transaction:tx});
    return {processed:true,event,status:"attention_required",reason:"PARENT_CAPTURE_LIMIT_EXCEEDED"};
   }
   const snapshot=Array.isArray(attempt.allocation_snapshot)?attempt.allocation_snapshot:[];
   const grossTotal=snapshot.reduce((n:bigint,x:any)=>n+BigInt(String(x.gross??"0")),0n);
   if(grossTotal!==attemptAmount)fail("MARKETPLACE_CAPTURE_ALLOCATION_TOTAL_MISMATCH",409);
   await sequelize.query("UPDATE marketplace.parent_payment_attempts SET provider_payment_id=:pid,status='captured',captured_amount_minor=amount_minor,captured_at=COALESCE(captured_at,now()),updated_at=now() WHERE id=:id",{replacements:{pid:entity.id,id:attempt.id},transaction:tx});
   await sequelize.query("UPDATE marketplace.razorpay_webhook_lookup SET provider_payment_id=:pid WHERE provider_order_id=:oid",{replacements:{pid:entity.id,oid:entity.order_id},transaction:tx});
   for(const item of snapshot){
    const gross=String(item.gross??"0");if(BigInt(gross)<=0n)continue;
    const changed=await sequelize.query<any>("UPDATE marketplace.parent_order_children SET captured_amount_minor=captured_amount_minor+:gross::bigint,updated_at=now() WHERE id=:child AND parent_order_id=:parent AND user_id=:u AND captured_amount_minor+:gross::bigint<=settlement_amount_minor RETURNING captured_amount_minor::text,settlement_amount_minor::text",{replacements:{gross,child:item.parentChildId,parent:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
    if(!changed.length)fail("MARKETPLACE_CHILD_CAPTURE_LIMIT_EXCEEDED",409);
   }
   const capturedAfter=capturedBefore+attemptAmount;
   const fullyPaid=capturedAfter===parentTotal;
   await sequelize.query("UPDATE marketplace.parent_orders SET captured_total_minor=:captured,status=:status,updated_at=now() WHERE id=:p AND user_id=:u",{replacements:{captured:capturedAfter.toString(),status:fullyPaid?"paid":"partially_paid",p:parentOrderId,u:userId},transaction:tx});
   const transfers=await api("/v1/payments/"+encodeURIComponent(entity.id)+"/transfers","GET");
   const expected=snapshot.filter((x:any)=>BigInt(String(x.amount??"0"))>0n),actual=transfers.items??[];
   let mismatch=actual.length!==expected.length;
   for(const item of expected){
    const matches=actual.filter((v:any)=>matchesMarketplaceTransfer({
     transferId:v.id,expectedTransferId:null,sourcePaymentId:v.source,expectedPaymentId:String(entity.id),
     recipient:v.recipient,expectedRecipient:String(item.account),amount:v.amount,expectedAmount:String(item.amount),
     currency:v.currency,notes:v.notes,expectedNotes:{parentOrderId,parentChildId:String(item.parentChildId),userId,storeId:String(item.storeId)}
    }));
    if(matches.length!==1){mismatch=true;continue;}
    const found=matches[0];
    const priorTransfer=await sequelize.query<any>("SELECT reversed_minor::text,status FROM marketplace.parent_payment_transfers WHERE attempt_id=:attempt AND parent_child_id=:child FOR UPDATE",{replacements:{attempt:attempt.id,child:item.parentChildId},type:QueryTypes.SELECT,transaction:tx});
    const reversal=assessMarketplaceTransferSnapshot({currentStatus:String(priorTransfer[0]?.status??"pending"),currentReversed:String(priorTransfer[0]?.reversed_minor??"0"),transferAmount:String(item.amount),providerStatus:found.status,providerReversed:found.amount_reversed??0});
    if(reversal.status==="conflict"||reversal.status==="invalid"){mismatch=true;continue;}
    if(!["created","pending","processed","failed","partially_reversed","reversed"].includes(String(found.status)))mismatch=true;
    await sequelize.query(`INSERT INTO marketplace.parent_payment_transfers(attempt_id,parent_order_id,user_id,parent_child_id,razorpay_account_id,amount_minor,commission_minor,recovery_offset_minor,transfer_id,reversed_minor,status)
     VALUES(:attempt,:parent,:u,:child,:account,:amount,:commission,:recoveryOffset,:transfer,:reversed,:transferStatus)
     ON CONFLICT(attempt_id,parent_child_id) DO UPDATE SET transfer_id=EXCLUDED.transfer_id,reversed_minor=GREATEST(parent_payment_transfers.reversed_minor,EXCLUDED.reversed_minor),recovery_offset_minor=EXCLUDED.recovery_offset_minor,status=EXCLUDED.status,updated_at=now()`,
     {replacements:{attempt:attempt.id,parent:parentOrderId,u:userId,child:item.parentChildId,account:item.account,amount:item.amount,commission:item.commission,recoveryOffset:item.recoveryOffset??"0",transfer:found.id,reversed:reversal.reversedMinor,transferStatus:reversal.nextStatus},transaction:tx});
   }
   if(fullyPaid){
    const children=await sequelize.query<any>("SELECT tenant_id,order_id FROM marketplace.parent_order_children WHERE parent_order_id=:p AND user_id=:u",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
    for(const child of children){await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:child.tenant_id},transaction:tx});await sequelize.query("UPDATE commerce.orders SET status='confirmed',payment_status='paid',payment_method='online',expires_at=NULL,updated_at=now() WHERE tenant_id=:t AND id=:o",{replacements:{t:child.tenant_id,o:child.order_id},transaction:tx});}
   }
   if(!mismatch){await applyMarketplaceSellerRecoveryOffsetsInTransaction(tx,userId,attempt.id,snapshot);await applyMarketplaceSellerReserveHoldsInTransaction(tx,userId,attempt.id,parentOrderId,snapshot);await postMarketplacePlatformCommissionLedgerInTransaction(tx,userId,attempt.id,parentOrderId,snapshot);await postMarketplaceFxSettlementReconciliationInTransaction(tx,userId,attempt.id,parentOrderId,snapshot);}
   if(mismatch)await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_route_transfer_attention",m:JSON.stringify({expectedCount:expected.length,actualCount:actual.length,paymentId:entity.id,attemptId:attempt.id})},transaction:tx});
   else await sequelize.query("UPDATE marketplace.parent_order_events SET metadata=metadata||jsonb_build_object('resolved',true,'resolvedAt',now()) WHERE parent_order_id=:p AND user_id=:u AND event_type=:event AND COALESCE(metadata->>'resolved','false')<>'true'",{replacements:{p:parentOrderId,u:userId,event:"marketplace_route_transfer_attention"},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_partial_capture_recorded",m:JSON.stringify({attemptId:attempt.id,attemptAmount:attempt.amount_minor,capturedTotal:capturedAfter.toString(),parentTotal:parentTotal.toString(),fullyPaid})},transaction:tx});
   return {processed:true,event,capturedAmount:attempt.amount_minor,capturedTotal:capturedAfter.toString(),remainingAmount:(parentTotal-capturedAfter).toString(),parentStatus:fullyPaid?"paid":"partially_paid",transferReconciliation:mismatch?"attention_required":"matched"};
  }
  if(event==="transfer.reversed"||event==="transfer.processed"||event==="transfer.failed"){
   const transfers=await sequelize.query<any>(`SELECT t.id,t.attempt_id,t.transfer_id,t.amount_minor::text,t.reversed_minor::text,t.status,t.razorpay_account_id,t.parent_order_id,t.parent_child_id,a.provider_payment_id,a.allocation_snapshot,c.store_id
    FROM marketplace.parent_payment_transfers t
    JOIN marketplace.parent_payment_attempts a ON a.id=t.attempt_id AND a.parent_order_id=t.parent_order_id AND a.user_id=t.user_id
    JOIN marketplace.parent_order_children c ON c.id=t.parent_child_id AND c.parent_order_id=t.parent_order_id AND c.user_id=t.user_id
    WHERE t.transfer_id=:id AND t.user_id=:u FOR UPDATE OF t`,
    {replacements:{id:entity.id,u:userId},type:QueryTypes.SELECT,transaction:tx});
   if(!transfers.length)return {ignored:true,reason:"TRANSFER_NOT_FOR_MARKETPLACE"};
   const transfer=transfers[0];
   const identityMatches=matchesMarketplaceTransfer({
    transferId:entity.id,expectedTransferId:String(transfer.transfer_id),
    sourcePaymentId:entity.source,expectedPaymentId:transfer.provider_payment_id,
    recipient:entity.recipient,expectedRecipient:String(transfer.razorpay_account_id),
    amount:entity.amount,expectedAmount:String(transfer.amount_minor),currency:entity.currency,
    notes:entity.notes,expectedNotes:{parentOrderId:String(transfer.parent_order_id),parentChildId:String(transfer.parent_child_id),userId,storeId:String(transfer.store_id)}
   });
   const recordTransferAttention=async(reason:string)=>{
    await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",
     {replacements:{p:transfer.parent_order_id,u:userId,event:"marketplace_route_transfer_attention",m:JSON.stringify({reason,transferId:entity.id,parentChildId:transfer.parent_child_id,eventId})},transaction:tx});
   };
   if(!identityMatches){
    await recordTransferAttention("TRANSFER_IDENTITY_MISMATCH");
    return {processed:true,event,transferStatus:"attention_required",reason:"TRANSFER_IDENTITY_MISMATCH"};
   }
   if(event==="transfer.reversed"&&entity.amount_reversed==null){
    await recordTransferAttention("PROVIDER_REVERSAL_TOTAL_MISSING");
    return {processed:true,event,transferStatus:"attention_required",reason:"PROVIDER_REVERSAL_TOTAL_MISSING"};
   }
   const providerReversed=entity.amount_reversed??transfer.reversed_minor;
   const validProviderReversed=(typeof providerReversed==="number"||typeof providerReversed==="string")&&/^[0-9]+$/.test(String(providerReversed));
   if(event==="transfer.reversed"&&validProviderReversed&&BigInt(String(providerReversed))===0n){
    await recordTransferAttention("PROVIDER_REVERSAL_TOTAL_INVALID");
    return {processed:true,event,transferStatus:"attention_required",reason:"PROVIDER_REVERSAL_TOTAL_INVALID"};
   }
   const providerStatus=event==="transfer.failed"?"failed":event==="transfer.reversed"&&validProviderReversed?(BigInt(String(providerReversed))>=BigInt(transfer.amount_minor)?"reversed":"partially_reversed"):"processed";
   const snapshot=assessMarketplaceTransferSnapshot({currentStatus:String(transfer.status),currentReversed:String(transfer.reversed_minor),transferAmount:String(transfer.amount_minor),providerStatus,providerReversed});
   if(snapshot.status==="conflict"||snapshot.status==="invalid"){
    await recordTransferAttention(snapshot.reason);
    return {processed:true,event,transferStatus:"attention_required",reason:snapshot.reason};
   }
   const transition=assessTransferWebhookTransition({
    event:event as "transfer.processed"|"transfer.failed"|"transfer.reversed",
    currentStatus:String(transfer.status),currentReversed:String(transfer.reversed_minor),transferAmount:String(transfer.amount_minor),
    ...(event==="transfer.reversed"?{providerReversed:String(entity.amount_reversed)}:{})
   });
   if(transition.status==="conflict"){
    await recordTransferAttention(transition.reason);
    return {processed:true,event,transferStatus:"attention_required",reason:transition.reason};
   }
   if(transition.status==="duplicate"&&snapshot.status==="duplicate")return {processed:true,event,duplicate:true,transferStatus:snapshot.nextStatus};
   await sequelize.query("UPDATE marketplace.parent_payment_transfers SET reversed_minor=GREATEST(reversed_minor,:reversed::bigint),status=:status,updated_at=now() WHERE id=:id",{replacements:{reversed:snapshot.reversedMinor,status:snapshot.nextStatus,id:transfer.id},transaction:tx});
   const transferAllocation=Array.isArray(transfer.allocation_snapshot)?transfer.allocation_snapshot:JSON.parse(String(transfer.allocation_snapshot??"[]"));
   await postMarketplaceFxSettlementReconciliationInTransaction(tx,userId,transfer.attempt_id,transfer.parent_order_id,transferAllocation);
   if(snapshot.nextStatus==="failed")await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:transfer.parent_order_id,u:userId,event:"marketplace_route_transfer_failed",m:JSON.stringify({parentChildId:transfer.parent_child_id,state:"failed"})},transaction:tx});
   return {processed:true,event,transferStatus:snapshot.nextStatus};
  }
  if(event==="refund.processed"||event==="refund.failed"){
   const refunds=await sequelize.query<any>("SELECT id,refund_case_id,provider_payment_id,amount_minor::text,status FROM marketplace.parent_payment_refunds WHERE provider_refund_id=:rid AND user_id=:u FOR UPDATE",{replacements:{rid:entity.id,u:userId},type:QueryTypes.SELECT,transaction:tx});
   if(!refunds.length)return {ignored:true,reason:"REFUND_NOT_FOR_MARKETPLACE"};
   const refund=refunds[0];
   const assessment=assessRefundWebhook({event:event as "refund.processed"|"refund.failed",currentStatus:String(refund.status),providerAmount:entity.amount,expectedAmount:String(refund.amount_minor),providerPaymentId:entity.payment_id,expectedPaymentId:String(refund.provider_payment_id),currency:entity.currency});
   if(assessment.status==="duplicate")return {processed:true,event,duplicate:true,status:refund.status};
   if(assessment.status==="invalid"||assessment.status==="conflict"){
    if(assessment.status==="invalid")await sequelize.query("UPDATE marketplace.parent_payment_refunds SET status=CASE WHEN status IN ('confirmed','failed') THEN status ELSE 'attention_required' END, failure_code=:reason,updated_at=now() WHERE id=:id",{replacements:{reason:assessment.reason,id:refund.id},transaction:tx});
    await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='attention_required',updated_at=now() WHERE id=:caseId",{replacements:{caseId:refund.refund_case_id},transaction:tx});
    return {processed:true,event,status:"attention_required",reason:assessment.reason};
   }
   const success=assessment.status==="confirmed";
   await sequelize.query("UPDATE marketplace.parent_payment_refunds SET status=:s,failure_code=NULL,updated_at=now() WHERE id=:id",{replacements:{s:assessment.status,id:refund.id},transaction:tx});
   if(!success)await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='attention_required',updated_at=now() WHERE id=:caseId",{replacements:{caseId:refund.refund_case_id},transaction:tx});
   if(success){
    await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='refunded',updated_at=now() WHERE id=:caseId",{replacements:{caseId:refund.refund_case_id},transaction:tx});
    await sequelize.query("UPDATE marketplace.parent_order_refund_children SET status='refunded',updated_at=now() WHERE refund_case_id=:caseId",{replacements:{caseId:refund.refund_case_id},transaction:tx});
    const mappings=await sequelize.query<any>("SELECT tenant_id,order_id,cancellation_request_id FROM marketplace.parent_order_refund_children WHERE refund_case_id=:caseId",{replacements:{caseId:refund.refund_case_id},type:QueryTypes.SELECT,transaction:tx});
    for(const m of mappings){
 await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:m.tenant_id},transaction:tx});
 const confirmedRefunds=await sequelize.query<any>("UPDATE commerce.order_refunds SET status='confirmed',confirmed_at=now(),updated_at=now() WHERE tenant_id=:t AND cancellation_request_id=:requestId AND status='manual_review' RETURNING id,order_id,amount_minor::text AS amount",{replacements:{t:m.tenant_id,requestId:m.cancellation_request_id},type:QueryTypes.SELECT,transaction:tx});
 for(const childRefund of confirmedRefunds){
  const [orderTotals,refundTotals]=await Promise.all([
   sequelize.query<any>("SELECT total_minor::text AS total FROM commerce.orders WHERE tenant_id=:t AND id=:orderId",{replacements:{t:m.tenant_id,orderId:childRefund.order_id},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>("SELECT COALESCE(SUM(amount_minor),0)::text AS total FROM commerce.order_refunds WHERE tenant_id=:t AND order_id=:orderId AND status='confirmed'",{replacements:{t:m.tenant_id,orderId:childRefund.order_id},type:QueryTypes.SELECT,transaction:tx})
  ]);
  if(orderTotals.length)await reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction(tx,m.tenant_id,childRefund.order_id,childRefund.id,String(orderTotals[0].total),String(refundTotals[0]?.total??"0"));
 }
 await sequelize.query("UPDATE commerce.order_cancellation_requests SET status='refunded',updated_at=now() WHERE tenant_id=:t AND id=:requestId AND status='manual_refund_review'",{replacements:{t:m.tenant_id,requestId:m.cancellation_request_id},transaction:tx});
}
    const parentAmount=await sequelize.query<any>("SELECT total_minor::text AS total FROM marketplace.parent_orders WHERE id=:p AND user_id=:u",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
    const refundedTotal=await sequelize.query<any>("SELECT COALESCE(sum(amount_minor),0)::text AS total FROM marketplace.parent_payment_refunds WHERE parent_order_id=:p AND user_id=:u AND status='confirmed'",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
    await sequelize.query("UPDATE marketplace.parent_orders SET status=:status,updated_at=now() WHERE id=:p AND user_id=:u",{replacements:{status:BigInt(refundedTotal[0]?.total??"0")>=BigInt(parentAmount[0]?.total??"0")?"refunded":"partially_refunded",p:parentOrderId,u:userId},transaction:tx});
   }
   return {processed:true,event,status:assessment.status};
  }
  return {ignored:true,event};
 });
}

async function ensureMarketplaceTransferReversal(input:{userId:string;parentOrderId:string;refundId:string;refundCaseId:string;storeId:string;transfer:any;amount:bigint}){
 const {userId,parentOrderId,refundId,refundCaseId,storeId,transfer,amount}=input;
 const providerTransfer=await api("/v1/transfers/"+encodeURIComponent(transfer.transfer_id),"GET");
 if(!matchesMarketplaceTransfer({
  transferId:providerTransfer.id,expectedTransferId:String(transfer.transfer_id),
  sourcePaymentId:providerTransfer.source,expectedPaymentId:transfer.provider_payment_id,
  recipient:providerTransfer.recipient,expectedRecipient:String(transfer.razorpay_account_id),
  amount:providerTransfer.amount,expectedAmount:String(transfer.amount_minor),currency:providerTransfer.currency,
  notes:providerTransfer.notes,expectedNotes:{parentOrderId,parentChildId:String(transfer.parent_child_id),userId,storeId}
 }))fail("MARKETPLACE_TRANSFER_REVERSAL_IDENTITY_MISMATCH",409);
 if(providerTransfer.amount_reversed==null)fail("RAZORPAY_TRANSFER_REVERSAL_TOTAL_UNAVAILABLE",502);
 const providerReversed=String(providerTransfer.amount_reversed);
 const baseline=assessTransferReversalSnapshot({providerAmountReversed:providerReversed,transferAmount:String(transfer.amount_minor),previousAmountReversed:String(transfer.reversed_minor)});
 if(baseline.status!=="accepted")fail(baseline.status==="invalid"?"RAZORPAY_TRANSFER_REVERSAL_TOTAL_INVALID":"RAZORPAY_TRANSFER_REVERSAL_TOTAL_STALE",409);
 if(BigInt(providerReversed)>BigInt(transfer.reversed_minor)){
  await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_transfers SET reversed_minor=GREATEST(reversed_minor,:reversed::bigint),status=CASE WHEN :reversed::bigint>=amount_minor THEN 'reversed' ELSE 'partially_reversed' END,updated_at=now() WHERE id=:id",{replacements:{reversed:providerReversed,id:transfer.id},transaction:tx}));
  transfer.reversed_minor=providerReversed;
 }
 const rows=await userTx(userId,tx=>sequelize.query<any>("SELECT id,status,amount_minor::text,transfer_reversed_before_minor::text,provider_reversal_id FROM marketplace.parent_payment_transfer_reversals WHERE refund_id=:r AND transfer_row_id=:t AND user_id=:u FOR UPDATE",{replacements:{r:refundId,t:transfer.id,u:userId},type:QueryTypes.SELECT,transaction:tx}));
 let row=rows[0];
 if(row&&row.status==="confirmed")return {status:"confirmed",replayed:true};
 if(row&&row.status==="failed")fail("MARKETPLACE_TRANSFER_REVERSAL_FAILED_REQUIRES_MANUAL_REVIEW",409);
 if(row&&BigInt(row.amount_minor)!==amount)fail("MARKETPLACE_TRANSFER_REVERSAL_AMOUNT_CONFLICT",409);
 if(!row){if(BigInt(providerReversed)>=BigInt(transfer.amount_minor))fail("MARKETPLACE_TRANSFER_HAS_NO_REMAINING_REVERSAL_BALANCE",409);const created=await userTx(userId,tx=>sequelize.query<any>("INSERT INTO marketplace.parent_payment_transfer_reversals(parent_order_id,user_id,refund_id,transfer_row_id,idempotency_key,amount_minor,transfer_reversed_before_minor,status) VALUES(:p,:u,:r,:t,:key,:amount,:before,'creating') RETURNING id,status",{replacements:{p:parentOrderId,u:userId,r:refundId,t:transfer.id,key:"mkt-reverse-"+refundId+"-"+transfer.id,amount:amount.toString(),before:providerReversed},type:QueryTypes.SELECT,transaction:tx}));row=created[0];}
 const list=await api("/v1/transfers/"+encodeURIComponent(transfer.transfer_id)+"/reversals?count=100","GET");
 const matches=(list.items??[]).filter((v:any)=>(v.notes?.parentRefundId===refundId||v.notes?.refundId===refundId)&&v.notes?.transferRowId===transfer.id);
 if(matches.length>1)fail("MARKETPLACE_TRANSFER_REVERSAL_PROVIDER_COLLISION",409);
 let response:any=matches[0];
 if(response&&String(response.amount)!==amount.toString())fail("MARKETPLACE_TRANSFER_REVERSAL_PROVIDER_AMOUNT_MISMATCH",409);
 if(!response){try{response=await api("/v1/transfers/"+encodeURIComponent(transfer.transfer_id)+"/reversals","POST",{amount:Number(amount),notes:{parentOrderId,refundCaseId,parentRefundId:refundId,transferRowId:transfer.id,storeId}},"mkt-reverse-"+refundId+"-"+transfer.id);}catch(error:any){await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_transfer_reversals SET status='outcome_unknown',failure_code=:code,updated_at=now() WHERE id=:id",{replacements:{code:String(error?.message??"RAZORPAY_REVERSAL_OUTCOME_UNKNOWN").slice(0,100),id:row.id},transaction:tx}));throw error;}}
 if(!response?.id)fail("MARKETPLACE_TRANSFER_REVERSAL_PROVIDER_ID_MISSING",502);
 let status=response.status==="processed"||response.status==="reversed"?"confirmed":response.status==="failed"?"failed":"pending";
 let providerReversed:string|null=null;
 if(status==="confirmed"){const providerTransfer=await api("/v1/transfers/"+encodeURIComponent(transfer.transfer_id),"GET");if(providerTransfer.amount_reversed==null)fail("RAZORPAY_TRANSFER_REVERSAL_TOTAL_UNAVAILABLE",502);providerReversed=String(providerTransfer.amount_reversed);const assessment=assessTransferReversalTotal({providerAmountReversed:providerReversed,transferAmount:String(transfer.amount_minor),reversedBefore:String(row.transfer_reversed_before_minor),reversalAmount:amount.toString()});if(assessment.status==="invalid")fail(assessment.reason==="PROVIDER_TOTAL_EXCEEDS_TRANSFER"?"RAZORPAY_TRANSFER_REVERSAL_TOTAL_EXCEEDS_TRANSFER":"RAZORPAY_TRANSFER_REVERSAL_TOTAL_INVALID",409);if(assessment.status==="pending")status="pending";}
 await userTx(userId,async tx=>{
  const changed=await sequelize.query<any>("UPDATE marketplace.parent_payment_transfer_reversals SET provider_reversal_id=COALESCE(provider_reversal_id,:rid),status=:status,provider_response=CAST(:response AS jsonb),failure_code=CASE WHEN :status='failed' THEN 'PROVIDER_REVERSAL_FAILED' ELSE NULL END,updated_at=now() WHERE id=:id AND status<>'confirmed' RETURNING amount_minor::text",{replacements:{rid:response.id,status,response:JSON.stringify({id:response.id,status:response.status,amount:response.amount,amountReversed:providerReversed}),id:row.id},type:QueryTypes.SELECT,transaction:tx});
  if(status==="confirmed"&&changed.length)await sequelize.query("UPDATE marketplace.parent_payment_transfers SET reversed_minor=GREATEST(reversed_minor,LEAST(amount_minor,:reversed::bigint)),status=CASE WHEN GREATEST(reversed_minor,LEAST(amount_minor,:reversed::bigint))>=amount_minor THEN 'reversed' ELSE 'partially_reversed' END,updated_at=now() WHERE id=:id",{replacements:{reversed:providerReversed,id:transfer.id},transaction:tx});
 });
 if(status!=="confirmed")fail(status==="failed"?"MARKETPLACE_TRANSFER_REVERSAL_FAILED_REQUIRES_MANUAL_REVIEW":"MARKETPLACE_TRANSFER_REVERSAL_PENDING",409);
 return {status:"confirmed",providerReversalId:response.id};
}
export async function executeMarketplaceParentRefund(userId:string,parentOrderId:string,refundCaseId:string,actorId:string){
 const base=await userTx(userId,async tx=>{
  const rows=await sequelize.query<any>("SELECT provider_payment_id,amount_minor::text,status FROM marketplace.parent_payment_attempts WHERE parent_order_id=:p AND user_id=:u AND status='captured' ORDER BY captured_at DESC LIMIT 1 FOR UPDATE",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length||rows[0].status!=="captured"||!rows[0].provider_payment_id)fail("MARKETPLACE_PARENT_PAYMENT_NOT_CAPTURED",409);
  const cases=await sequelize.query<any>("SELECT id,status FROM marketplace.parent_order_refund_cases WHERE id=:c AND parent_order_id=:p AND user_id=:u FOR UPDATE",{replacements:{c:refundCaseId,p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  if(!cases.length)fail("MARKETPLACE_REFUND_CASE_NOT_FOUND",404);
  const mappings=await sequelize.query<any>("SELECT m.id,m.parent_child_id,m.tenant_id,m.order_id,m.cancellation_request_id,c.store_id FROM marketplace.parent_order_refund_children m JOIN marketplace.parent_order_children c ON c.id=m.parent_child_id AND c.parent_order_id=m.parent_order_id AND c.user_id=m.user_id WHERE m.refund_case_id=:c AND m.user_id=:u ORDER BY m.parent_child_id",{replacements:{c:refundCaseId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  const expected=await sequelize.query<any>("SELECT count(*)::int AS count FROM marketplace.parent_order_children WHERE parent_order_id=:p AND user_id=:u",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  if(!mappings.length||mappings.length!==Number(expected[0]?.count))fail("ALL_STORE_CANCELLATION_REQUESTS_REQUIRED",409);
  const unresolved=await sequelize.query<any>("SELECT count(*)::int AS count FROM marketplace.parent_order_events WHERE parent_order_id=:p AND user_id=:u AND event_type=:event AND COALESCE(metadata->>'resolved','false')<>'true'",{replacements:{p:parentOrderId,u:userId,event:"marketplace_route_transfer_attention"},type:QueryTypes.SELECT,transaction:tx});
  if(Number(unresolved[0]?.count)>0)fail("MARKETPLACE_ROUTE_TRANSFER_RECONCILIATION_REQUIRED",409);
  const transferSnapshot=await sequelize.query<any>("SELECT count(*)::int AS expected FROM marketplace.parent_payment_attempts a CROSS JOIN LATERAL jsonb_array_elements(a.allocation_snapshot) x WHERE a.parent_order_id=:p AND a.user_id=:u AND (x->>'amount')::bigint>0",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  const transferRows=await sequelize.query<any>("SELECT count(*) FILTER(WHERE transfer_id IS NOT NULL)::int AS reconciled,count(*) FILTER(WHERE transfer_id IS NOT NULL AND status IN ('processed','partially_reversed','reversed','failed'))::int AS settled FROM marketplace.parent_payment_transfers WHERE parent_order_id=:p AND user_id=:u",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(transferRows[0]?.settled)!==Number(transferSnapshot[0]?.expected))fail("MARKETPLACE_ROUTE_TRANSFERS_NOT_SETTLED",409);
  if(Number(transferRows[0]?.reconciled)!==Number(transferSnapshot[0]?.expected))fail("MARKETPLACE_ROUTE_TRANSFERS_NOT_RECONCILED",409);
  const prior=await sequelize.query<any>("SELECT COALESCE(sum(amount_minor),0)::text AS amount FROM marketplace.parent_payment_refunds WHERE parent_order_id=:p AND user_id=:u AND refund_case_id<>:c AND status<>'failed'",{replacements:{p:parentOrderId,u:userId,c:refundCaseId},type:QueryTypes.SELECT,transaction:tx});
  const old=await sequelize.query<any>("SELECT id,status,provider_refund_id,amount_minor::text FROM marketplace.parent_payment_refunds WHERE refund_case_id=:c AND user_id=:u FOR UPDATE",{replacements:{c:refundCaseId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  return {paymentId:rows[0].provider_payment_id,parentAmount:BigInt(rows[0].amount_minor),mappings,priorAmount:BigInt(prior[0]?.amount??"0"),old:old[0]??null};
 });
 if(base.old){if(base.old.status==="confirmed"||base.old.provider_refund_id)return {replayed:true,refund:base.old};if(base.old.status==="failed")fail("MARKETPLACE_REFUND_REQUIRES_MANUAL_REVIEW",409);if(!["attention_required","reversal_pending","refund_pending"].includes(base.old.status))fail("MARKETPLACE_REFUND_REQUIRES_MANUAL_REVIEW",409);}
 const approved=[];
 for(const mapping of base.mappings){
  const result=await withTenantTransaction(mapping.tenant_id,tx=>sequelize.query<any>("SELECT cr.status AS cancellation_status,r.id AS store_refund_id,r.amount_minor::text AS amount_minor FROM commerce.order_cancellation_requests cr JOIN commerce.order_refunds r ON r.id=cr.refund_id AND r.tenant_id=cr.tenant_id WHERE cr.tenant_id=:t AND cr.id=:requestId",{replacements:{t:mapping.tenant_id,requestId:mapping.cancellation_request_id},type:QueryTypes.SELECT,transaction:tx}));
  if(!result.length||result[0].cancellation_status!=="manual_refund_review"||!result[0].store_refund_id)fail("ALL_STORE_CANCELLATION_APPROVALS_REQUIRED",409);
  approved.push({...mapping,amountMinor:String(result[0].amount_minor)});
 }
 const total=approved.reduce((n:bigint,x:any)=>n+BigInt(x.amountMinor),0n);
 if(total<=0n||total+base.priorAmount>base.parentAmount)fail("MARKETPLACE_REFUND_AMOUNT_INVALID",409);
 if(base.old&&BigInt(base.old.amount_minor)!==total)fail("MARKETPLACE_REFUND_AMOUNT_CONFLICT",409);
 const inserted=await userTx(userId,async tx=>{
  const inFlight=await sequelize.query<any>("SELECT id FROM marketplace.parent_payment_refunds WHERE parent_order_id=:p AND user_id=:u AND refund_case_id<>:c AND status IN ('reversal_pending','refund_pending','attention_required') LIMIT 1 FOR UPDATE",{replacements:{p:parentOrderId,u:userId,c:refundCaseId},type:QueryTypes.SELECT,transaction:tx});
  if(inFlight.length)fail("MARKETPLACE_REFUND_OPERATION_IN_PROGRESS",409);
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"marketplace-parent-refund:"+parentOrderId},transaction:tx});
  const reserved=await sequelize.query<any>("SELECT COALESCE(sum(amount_minor),0)::text AS amount FROM marketplace.parent_payment_refunds WHERE parent_order_id=:p AND user_id=:u AND refund_case_id<>:c AND status<>'failed'",{replacements:{p:parentOrderId,u:userId,c:refundCaseId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(reserved[0]?.amount??"0")+total>base.parentAmount)fail("MARKETPLACE_REFUND_AMOUNT_INVALID",409);
  if(base.old){await sequelize.query("UPDATE marketplace.parent_payment_refunds SET status='reversal_pending',failure_code=NULL,updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{id:base.old.id,u:userId},transaction:tx});await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='refund_pending',updated_at=now() WHERE id=:c",{replacements:{c:refundCaseId},transaction:tx});return base.old.id;}
  const rows=await sequelize.query<any>("INSERT INTO marketplace.parent_payment_refunds(parent_order_id,user_id,refund_case_id,provider_payment_id,amount_minor,status,created_by) VALUES(:p,:u,:c,:payment,:amount,'reversal_pending',:actor) RETURNING id",{replacements:{p:parentOrderId,u:userId,c:refundCaseId,payment:base.paymentId,amount:total.toString(),actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='refund_pending',updated_at=now() WHERE id=:c",{replacements:{c:refundCaseId},transaction:tx});
  return rows[0].id;
 });
 try{
  for(const child of approved){
   const transfers=await userTx(userId,tx=>sequelize.query<any>("SELECT t.id,t.transfer_id,t.amount_minor::text,t.reversed_minor::text,t.razorpay_account_id,t.parent_order_id,t.parent_child_id,a.provider_payment_id,c.store_id FROM marketplace.parent_payment_transfers t JOIN marketplace.parent_payment_attempts a ON a.id=t.attempt_id AND a.user_id=t.user_id JOIN marketplace.parent_order_children c ON c.id=t.parent_child_id AND c.parent_order_id=t.parent_order_id AND c.user_id=t.user_id WHERE t.parent_child_id=:child AND t.user_id=:u AND t.transfer_id IS NOT NULL ORDER BY t.id",{replacements:{child:child.parent_child_id,u:userId},type:QueryTypes.SELECT,transaction:tx}));
   const existing=await userTx(userId,tx=>sequelize.query<any>("SELECT transfer_row_id,amount_minor::text,status FROM marketplace.parent_payment_transfer_reversals WHERE refund_id=:r AND user_id=:u",{replacements:{r:inserted,u:userId},type:QueryTypes.SELECT,transaction:tx}));
   let childRemaining=BigInt(child.amountMinor);
   for(const transfer of transfers){
    const priorReversal=existing.find((x:any)=>x.transfer_row_id===transfer.id);
    if(transfer.status==="failed"){if(priorReversal)fail("MARKETPLACE_FAILED_TRANSFER_HAS_REVERSAL_LEDGER",409);continue;}
    let reverseAmount:bigint;
    if(priorReversal){reverseAmount=BigInt(priorReversal.amount_minor);}
    else{const available=BigInt(transfer.amount_minor)-BigInt(transfer.reversed_minor);if(available<=0n)continue;reverseAmount=childRemaining<available?childRemaining:available;if(reverseAmount<=0n)continue;}
    await ensureMarketplaceTransferReversal({userId,parentOrderId,refundId:inserted,refundCaseId,storeId:child.store_id,transfer,amount:reverseAmount});
    childRemaining=childRemaining>reverseAmount?childRemaining-reverseAmount:0n;
   }
  }
  await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_refunds SET status='refund_pending',updated_at=now() WHERE id=:id",{replacements:{id:inserted},transaction:tx}));
  const response=await api("/v1/payments/"+encodeURIComponent(base.paymentId)+"/refund","POST",{amount:Number(total),notes:{parentOrderId,userId,refundCaseId,parentRefundId:inserted,reason:"Marketplace store-approved parent refund"}},"mkt-refund-"+inserted);
  await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_refunds SET provider_refund_id=:rid,provider_response=CAST(:response AS jsonb),updated_at=now() WHERE id=:id",{replacements:{rid:response.id,response:JSON.stringify({id:response.id,status:response.status}),id:inserted},transaction:tx}));
  return {refundId:inserted,providerRefundId:response.id,status:"refund_pending",amountMinor:total.toString()};
 }catch(error:any){
  await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_refunds SET status='attention_required',failure_code=:code,updated_at=now() WHERE id=:id",{replacements:{code:String(error?.message??"RAZORPAY_REFUND_OR_REVERSAL_FAILED").slice(0,100),id:inserted},transaction:tx}));
  throw error;
 }
}


export async function recoverMarketplaceDisputeSellerTransfers(userId:string,parentDisputeId:string){
 const base=await userTx(userId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,parent_order_id AS "parentOrderId",parent_child_id AS "parentChildId",tenant_id AS "tenantId",
   store_id AS "storeId",settlement_amount_minor::text AS "amountMinor",settlement_currency_code AS "currencyCode",status
   FROM marketplace.parent_order_disputes WHERE id=:id AND user_id=:userId FOR UPDATE`,
   {replacements:{id:parentDisputeId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_PARENT_DISPUTE_NOT_FOUND",404);
  if(rows[0].status!=="lost")return {dispute:rows[0],transfers:[],skipped:true};
  const transfers=await sequelize.query<any>(`SELECT t.id,t.transfer_id AS "transferId",t.amount_minor::text AS "amountMinor",
   t.reversed_minor::text AS "reversedMinor",t.razorpay_account_id AS "razorpayAccountId",t.parent_order_id AS "parentOrderId",
   t.parent_child_id AS "parentChildId",t.status,a.provider_payment_id AS "providerPaymentId",c.store_id AS "storeId"
   FROM marketplace.parent_payment_transfers t JOIN marketplace.parent_payment_attempts a ON a.id=t.attempt_id AND a.user_id=t.user_id
   JOIN marketplace.parent_order_children c ON c.id=t.parent_child_id AND c.parent_order_id=t.parent_order_id AND c.user_id=t.user_id
   WHERE t.parent_child_id=:child AND t.user_id=:userId AND t.transfer_id IS NOT NULL ORDER BY t.created_at,t.id`,
   {replacements:{child:rows[0].parentChildId,userId},type:QueryTypes.SELECT,transaction:tx});
  return {dispute:rows[0],transfers,skipped:false};
 });
 if(base.skipped)return {status:"not_lost",replayed:true};
 let remaining=BigInt(base.dispute.amountMinor),confirmed=0n,pending=0n,attention=0;
 const recordEvent=async(recovery:any,eventType:string,metadata:any)=>userTx(userId,tx=>sequelize.query(`INSERT INTO marketplace.parent_order_dispute_recovery_events
  (recovery_id,parent_dispute_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata)
  VALUES(:recoveryId,:disputeId,:parentId,:userId,:tenantId,:eventKey,:eventType,CAST(:metadata AS jsonb))
  ON CONFLICT(tenant_id,event_key) DO NOTHING`,
  {replacements:{recoveryId:recovery.id,disputeId:parentDisputeId,parentId:base.dispute.parentOrderId,userId,tenantId:base.dispute.tenantId,
   eventKey:recovery.id+":"+eventType+":"+(metadata.providerReversalId??metadata.failureCode??"v1"),eventType,metadata:JSON.stringify(metadata)},transaction:tx}));
 for(const transfer of base.transfers){
  if(remaining<=0n||transfer.status==="failed")continue;
  const found=await userTx(userId,tx=>sequelize.query<any>(`SELECT id,amount_minor::text AS "amountMinor",
   transfer_reversed_before_minor::text AS "reversedBefore",status FROM marketplace.parent_order_dispute_recoveries
   WHERE parent_dispute_id=:disputeId AND transfer_row_id=:transferId AND user_id=:userId FOR UPDATE`,
   {replacements:{disputeId:parentDisputeId,transferId:transfer.id,userId},type:QueryTypes.SELECT,transaction:tx}));
  let row:any=found[0]??null,amount=row?BigInt(row.amountMinor):0n;
  if(row?.status==="confirmed"){remaining-=amount;confirmed+=amount;continue;}
  if(row?.status==="attention_required"||row?.status==="seller_receivable"){attention++;continue;}
  try{
   const providerTransfer=await api("/v1/transfers/"+encodeURIComponent(transfer.transferId),"GET");
   if(!matchesMarketplaceTransfer({transferId:providerTransfer.id,expectedTransferId:String(transfer.transferId),
    sourcePaymentId:providerTransfer.source,expectedPaymentId:String(transfer.providerPaymentId),recipient:providerTransfer.recipient,
    expectedRecipient:String(transfer.razorpayAccountId),amount:providerTransfer.amount,expectedAmount:String(transfer.amountMinor),
    currency:providerTransfer.currency,notes:providerTransfer.notes,
    expectedNotes:{parentOrderId:base.dispute.parentOrderId,parentChildId:String(transfer.parentChildId),userId,storeId:String(transfer.storeId)}}))
    throw new Error("MARKETPLACE_DISPUTE_TRANSFER_IDENTITY_MISMATCH");
   if(providerTransfer.amount_reversed===null||providerTransfer.amount_reversed===undefined||!/^[0-9]+$/.test(String(providerTransfer.amount_reversed)))
    throw new Error("MARKETPLACE_DISPUTE_TRANSFER_REVERSAL_TOTAL_UNAVAILABLE");
   const providerReversed=String(providerTransfer.amount_reversed);
   const baseline=assessTransferReversalSnapshot({providerAmountReversed:providerReversed,transferAmount:String(transfer.amountMinor),previousAmountReversed:String(transfer.reversedMinor)});
   if(baseline.status!=="accepted")throw new Error(baseline.status==="invalid"?"MARKETPLACE_DISPUTE_TRANSFER_REVERSAL_TOTAL_INVALID":"MARKETPLACE_DISPUTE_TRANSFER_REVERSAL_TOTAL_STALE");
   if(BigInt(providerReversed)>BigInt(transfer.reversedMinor)){
    await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_transfers SET reversed_minor=GREATEST(reversed_minor,:reversed::bigint),status=CASE WHEN :reversed::bigint>=amount_minor THEN 'reversed' ELSE 'partially_reversed' END,updated_at=now() WHERE id=:id",
     {replacements:{reversed:providerReversed,id:transfer.id},transaction:tx}));transfer.reversedMinor=providerReversed;
   }
   if(!row){
    const available=BigInt(transfer.amountMinor)-BigInt(providerReversed);if(available<=0n)continue;
    amount=remaining<available?remaining:available;
    const inserted=await userTx(userId,tx=>sequelize.query<any>(`INSERT INTO marketplace.parent_order_dispute_recoveries
     (parent_dispute_id,parent_order_id,user_id,parent_child_id,transfer_row_id,tenant_id,store_id,dispute_amount_minor,
      reversal_amount_minor,shortfall_amount_minor,currency_code,transfer_reversed_before_minor,status,idempotency_key)
     VALUES(:disputeId,:parentId,:userId,:childId,:transferId,:tenantId,:storeId,:disputeAmount,:amount,0,:currency,:before,'creating',:key)
     ON CONFLICT DO NOTHING RETURNING id,amount_minor::text AS "amountMinor",transfer_reversed_before_minor::text AS "reversedBefore"`,
     {replacements:{disputeId:parentDisputeId,parentId:base.dispute.parentOrderId,userId,childId:transfer.parentChildId,transferId:transfer.id,
      tenantId:base.dispute.tenantId,storeId:transfer.storeId,disputeAmount:base.dispute.amountMinor,amount:amount.toString(),
      currency:base.dispute.currencyCode,before:providerReversed,key:"mkt-dispute-reverse-"+parentDisputeId+"-"+transfer.id},type:QueryTypes.SELECT,transaction:tx}));
    row=inserted[0];
    if(!row){const prior=await userTx(userId,tx=>sequelize.query<any>("SELECT id,amount_minor::text AS \"amountMinor\",transfer_reversed_before_minor::text AS \"reversedBefore\" FROM marketplace.parent_order_dispute_recoveries WHERE parent_dispute_id=:disputeId AND transfer_row_id=:transferId AND user_id=:userId FOR UPDATE",{replacements:{disputeId:parentDisputeId,transferId:transfer.id,userId},type:QueryTypes.SELECT,transaction:tx}));row=prior[0];if(!row)throw new Error("MARKETPLACE_DISPUTE_RECOVERY_CREATE_CONFLICT");amount=BigInt(row.amountMinor);}
    else amount=BigInt(row.amountMinor);
    if(amount>remaining||amount>BigInt(transfer.amountMinor)-BigInt(row.reversedBefore))throw new Error("MARKETPLACE_DISPUTE_RECOVERY_AMOUNT_CONFLICT");
   }
   const list=await api("/v1/transfers/"+encodeURIComponent(transfer.transferId)+"/reversals?count=100","GET");
   const matches=(list.items??[]).filter((v:any)=>v.notes?.parentDisputeId===parentDisputeId&&v.notes?.transferRowId===transfer.id);
   if(matches.length>1)throw new Error("MARKETPLACE_DISPUTE_REVERSAL_PROVIDER_COLLISION");
   let response:any=matches[0];if(response&&String(response.amount)!==amount.toString())throw new Error("MARKETPLACE_DISPUTE_REVERSAL_PROVIDER_AMOUNT_MISMATCH");
   if(!response)response=await api("/v1/transfers/"+encodeURIComponent(transfer.transferId)+"/reversals","POST",
    {amount:Number(amount),notes:{parentOrderId:base.dispute.parentOrderId,parentDisputeId,transferRowId:transfer.id,storeId:transfer.storeId}},
    "mkt-dispute-reverse-"+parentDisputeId+"-"+transfer.id);
   if(!response?.id)throw new Error("MARKETPLACE_DISPUTE_REVERSAL_PROVIDER_ID_MISSING");
   let status=response.status==="processed"||response.status==="reversed"?"confirmed":response.status==="failed"?"attention_required":"pending";
   let verifiedTotal:string|null=null;
   if(status==="confirmed"){
    const refreshed=await api("/v1/transfers/"+encodeURIComponent(transfer.transferId),"GET");
    if(refreshed.amount_reversed===null||refreshed.amount_reversed===undefined)throw new Error("MARKETPLACE_DISPUTE_REVERSAL_TOTAL_UNAVAILABLE");
    verifiedTotal=String(refreshed.amount_reversed);
    const check=assessTransferReversalTotal({providerAmountReversed:verifiedTotal,transferAmount:String(transfer.amountMinor),
     reversedBefore:String(row.reversedBefore),reversalAmount:amount.toString()});
    if(check.status==="invalid")throw new Error("MARKETPLACE_DISPUTE_REVERSAL_TOTAL_INVALID");if(check.status==="pending")status="pending";
   }
   await userTx(userId,async tx=>{
    await sequelize.query(`UPDATE marketplace.parent_order_dispute_recoveries SET provider_reversal_id=COALESCE(provider_reversal_id,:rid),
     status=:status,provider_response=CAST(:response AS jsonb),failure_code=CASE WHEN :status='attention_required' THEN 'PROVIDER_REVERSAL_FAILED' ELSE NULL END,updated_at=now() WHERE id=:id`,
     {replacements:{rid:response.id,status,response:JSON.stringify({id:response.id,status:response.status,amount:response.amount,amountReversed:verifiedTotal}),id:row.id},transaction:tx});
    if(status==="confirmed"&&verifiedTotal!==null)await sequelize.query("UPDATE marketplace.parent_payment_transfers SET reversed_minor=GREATEST(reversed_minor,LEAST(amount_minor,:reversed::bigint)),status=CASE WHEN GREATEST(reversed_minor,LEAST(amount_minor,:reversed::bigint))>=amount_minor THEN 'reversed' ELSE 'partially_reversed' END,updated_at=now() WHERE id=:id",
     {replacements:{reversed:verifiedTotal,id:transfer.id},transaction:tx});
   });
   await recordEvent(row,status,{providerReversalId:response.id,amountMinor:amount.toString(),verifiedTotal});
   if(status==="confirmed"){remaining-=amount;confirmed+=amount;}else if(status==="pending"){remaining-=amount;pending+=amount;}else attention++;
  }catch(error:any){
   attention++;const code=String(error?.message??"MARKETPLACE_DISPUTE_TRANSFER_RECOVERY_UNKNOWN").replace(/[^A-Z0-9_:-]/gi,"_").slice(0,100);
   if(row){await userTx(userId,tx=>sequelize.query("UPDATE marketplace.parent_order_dispute_recoveries SET status='outcome_unknown',failure_code=:code,updated_at=now() WHERE id=:id AND status<>'confirmed'",{replacements:{code,id:row.id},transaction:tx}));await recordEvent(row,"outcome_unknown",{failureCode:code});remaining=remaining>amount?remaining-amount:0n;pending+=amount;}
  }
 }
 const shortfall=await userTx(userId,async tx=>{
  const prior=await sequelize.query<any>("SELECT id FROM marketplace.parent_order_dispute_recoveries WHERE parent_dispute_id=:id AND transfer_row_id IS NULL AND user_id=:userId FOR UPDATE",{replacements:{id:parentDisputeId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){await sequelize.query("UPDATE marketplace.parent_order_dispute_recoveries SET shortfall_amount_minor=GREATEST(:amount::bigint,reserved_amount_minor),status=CASE WHEN GREATEST(:amount::bigint,reserved_amount_minor)=0 THEN 'resolved' ELSE 'seller_receivable' END,updated_at=now() WHERE id=:id",{replacements:{amount:remaining.toString(),status:remaining>0n?"seller_receivable":"resolved",id:prior[0].id},transaction:tx});return {id:prior[0].id};}
  if(remaining<=0n)return null;
  const inserted=await sequelize.query<any>(`INSERT INTO marketplace.parent_order_dispute_recoveries
   (parent_dispute_id,parent_order_id,user_id,parent_child_id,tenant_id,store_id,dispute_amount_minor,reversal_amount_minor,shortfall_amount_minor,currency_code,status,idempotency_key)
   VALUES(:disputeId,:parentId,:userId,:childId,:tenantId,:storeId,:disputeAmount,0,:shortfall,:currency,'seller_receivable',:key)
   ON CONFLICT DO NOTHING RETURNING id`,
   {replacements:{disputeId:parentDisputeId,parentId:base.dispute.parentOrderId,userId,childId:base.dispute.parentChildId,tenantId:base.dispute.tenantId,storeId:base.dispute.storeId,
    disputeAmount:base.dispute.amountMinor,shortfall:remaining.toString(),currency:base.dispute.currencyCode,key:"mkt-dispute-shortfall-"+parentDisputeId},type:QueryTypes.SELECT,transaction:tx});
  if(inserted.length)return {id:inserted[0].id};
  const retry=await sequelize.query<any>("SELECT id FROM marketplace.parent_order_dispute_recoveries WHERE parent_dispute_id=:id AND transfer_row_id IS NULL AND user_id=:userId",{replacements:{id:parentDisputeId,userId},type:QueryTypes.SELECT,transaction:tx});
  return retry[0]??null;
 });
 if(shortfall)await recordEvent(shortfall,remaining>0n?"seller_receivable":"resolved",{shortfallAmountMinor:remaining.toString()});
 return {status:remaining>0n?"seller_receivable":pending>0n?"pending":attention>0?"attention_required":"recovered",confirmedAmountMinor:confirmed.toString(),pendingAmountMinor:pending.toString(),shortfallAmountMinor:remaining.toString(),attentionCount:attention};
}


function marketplaceFxRateScaled(value:string){
 const parts=String(value).trim().split("."),whole=parts[0]||"0",fraction=(parts[1]??"").padEnd(8,"0").slice(0,8);
 if(!/^[0-9]+$/.test(whole)||!/^[0-9]{8}$/.test(fraction))fail("MARKETPLACE_COMMISSION_FX_RATE_INVALID",409);
 const scaled=BigInt(whole)*100000000n+BigInt(fraction);
 if(scaled<=0n)fail("MARKETPLACE_COMMISSION_FX_RATE_INVALID",409);
 return scaled;
}
function marketplaceSettlementToLocalMinor(amount:string,rate:string){
 const scaled=marketplaceFxRateScaled(rate),value=BigInt(amount);
 return ((value*100000000n)+(scaled/2n))/scaled;
}
function marketplaceLocalToSettlementMinor(amount:string,rate:string){
 const scaled=marketplaceFxRateScaled(rate),value=BigInt(amount);
 return ((value*scaled)+50000000n)/100000000n;
}
export async function postMarketplaceFxSettlementReconciliationInTransaction(tx:any,userId:string,attemptId:string,parentOrderId:string,snapshot:any[]){
 const attempts=await sequelize.query<any>("SELECT provider_payment_id AS \"providerPaymentId\",amount_minor::text AS \"paymentAmountMinor\",currency_code AS \"paymentCurrencyCode\" FROM marketplace.parent_payment_attempts WHERE id=:attemptId AND parent_order_id=:parentOrderId AND user_id=:userId",
  {replacements:{attemptId,parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
 if(!attempts.length||!attempts[0].providerPaymentId)fail("MARKETPLACE_FX_RECONCILIATION_PAYMENT_MISSING",409);
 const children=await sequelize.query<any>("SELECT c.id,c.tenant_id AS \"tenantId\",c.store_id AS \"storeId\",c.currency_code AS \"localCurrencyCode\",c.amount_minor::text AS \"localGrossMinor\",c.settlement_amount_minor::text AS \"settlementGrossMinor\",s.settlement_currency_code AS \"settlementCurrencyCode\",s.fx_rate::text AS \"fxRate\",s.fx_source AS \"fxSource\" FROM marketplace.parent_order_children c JOIN marketplace.parent_order_saga_steps s ON s.parent_order_id=c.parent_order_id AND s.user_id=c.user_id AND s.sequence_number=c.sequence_number WHERE c.parent_order_id=:parentOrderId AND c.user_id=:userId ORDER BY c.sequence_number",
  {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
 const transfers=await sequelize.query<any>("SELECT parent_child_id AS \"parentChildId\",amount_minor::text AS \"actualTransferMinor\",transfer_id AS \"providerTransferId\",status AS \"providerTransferStatus\" FROM marketplace.parent_payment_transfers WHERE attempt_id=:attemptId AND user_id=:userId",
  {replacements:{attemptId,userId},type:QueryTypes.SELECT,transaction:tx});
 const transferByChild=new Map(transfers.map((x:any)=>[String(x.parentChildId),x]));
 const snapshotByChild=new Map(snapshot.map((x:any)=>[String(x.parentChildId),x]));
 const paymentAmount=BigInt(attempts[0].paymentAmountMinor);
 const totalSettlement=children.reduce((n:any,x:any)=>n+BigInt(x.settlementGrossMinor),0n);
 const paymentTotalVariance=totalSettlement-paymentAmount;
 for(const child of children){
  const item=snapshotByChild.get(String(child.id));if(!item)fail("MARKETPLACE_FX_RECONCILIATION_ALLOCATION_MISSING",409);
  const gross=BigInt(String(item.gross??child.settlementGrossMinor)),commission=BigInt(String(item.commission??"0"));
  const recovery=BigInt(String(item.recoveryOffset??"0")),reserve=BigInt(String(item.reserveAmount??"0")),expectedTransfer=BigInt(String(item.amount??"0"));
  const transfer:any=transferByChild.get(String(child.id));
  let calculated=0n,fxVariance=0n,status="balanced",rate=String(child.fxRate??"");
  if(!rate||!child.fxSource||!child.settlementCurrencyCode){status="missing_fx";}
  else{calculated=marketplaceLocalToSettlementMinor(String(child.localGrossMinor),rate);fxVariance=calculated-BigInt(child.settlementGrossMinor);}
  const allocationVariance=gross-commission-recovery-reserve-expectedTransfer;
  const actualTransfer=transfer?BigInt(transfer.actualTransferMinor):null;
  const actualTransferVariance=actualTransfer===null?null:actualTransfer-expectedTransfer;
  const currencyMismatch=String(child.settlementCurrencyCode??"")!==String(attempts[0].paymentCurrencyCode??"");
  if(status!=="missing_fx"&&(fxVariance!==0n||allocationVariance!==0n||paymentTotalVariance!==0n||currencyMismatch||(actualTransferVariance!==null&&actualTransferVariance!==0n)))status="variance";
  else if(status!=="missing_fx"&&expectedTransfer>0n&&!transfer)status="transfer_pending";
  else if(status!=="missing_fx"&&transfer&&["failed","attention_required"].includes(String(transfer.providerTransferStatus)))status="transfer_failed";
  else if(status!=="missing_fx"&&transfer&&["reversed","partially_reversed"].includes(String(transfer.providerTransferStatus)))status="transfer_reversed";
  else if(status!=="missing_fx"&&transfer&&String(transfer.providerTransferStatus)!=="processed")status="balanced_pending_transfer";
  const entry={attemptId,parentOrderId,userId,parentChildId:child.id,tenantId:child.tenantId,storeId:child.storeId,
   providerPaymentId:attempts[0].providerPaymentId,paymentAmountMinor:paymentAmount.toString(),paymentCurrencyCode:attempts[0].paymentCurrencyCode,
   localCurrencyCode:child.localCurrencyCode,settlementCurrencyCode:child.settlementCurrencyCode,localGrossMinor:child.localGrossMinor,
   settlementGrossMinor:child.settlementGrossMinor,calculatedSettlementMinor:calculated.toString(),fxVarianceMinor:fxVariance.toString(),
   allocationVarianceMinor:allocationVariance.toString(),paymentTotalVarianceMinor:paymentTotalVariance.toString(),
   commissionMinor:commission.toString(),recoveryOffsetMinor:recovery.toString(),reserveAmountMinor:reserve.toString(),
   expectedTransferMinor:expectedTransfer.toString(),actualTransferMinor:actualTransfer?.toString()??null,
   actualTransferVarianceMinor:actualTransferVariance?.toString()??null,providerTransferId:transfer?.providerTransferId??null,
   providerTransferStatus:transfer?.providerTransferStatus??null,fxRate:rate||null,fxSource:child.fxSource??null,status};
  const fingerprint=createHash("sha256").update(JSON.stringify(entry)).digest("hex");
  const upsert=await sequelize.query<any>("INSERT INTO marketplace.parent_payment_fx_reconciliations(attempt_id,parent_order_id,user_id,parent_child_id,tenant_id,store_id,provider_payment_id,provider_payment_amount_minor,provider_payment_currency_code,local_currency_code,settlement_currency_code,local_gross_amount_minor,settlement_gross_amount_minor,calculated_settlement_amount_minor,fx_variance_minor,allocation_variance_minor,payment_total_variance_minor,commission_amount_minor,recovery_offset_minor,reserve_amount_minor,expected_transfer_amount_minor,actual_transfer_amount_minor,actual_transfer_variance_minor,provider_transfer_id,provider_transfer_status,fx_rate,fx_source,status,entry_fingerprint) VALUES(:attemptId,:parentOrderId,:userId,:childId,:tenantId,:storeId,:paymentId,:paymentAmount,:paymentCurrency,:localCurrency,:settlementCurrency,:localGross,:settlementGross,:calculated,:fxVariance,:allocationVariance,:paymentTotalVariance,:commission,:recovery,:reserve,:expectedTransfer,:actualTransfer,:actualTransferVariance,:transferId,:transferStatus,:fxRate,:fxSource,:status,:fingerprint) ON CONFLICT(attempt_id,parent_child_id) DO UPDATE SET provider_payment_amount_minor=EXCLUDED.provider_payment_amount_minor,provider_payment_currency_code=EXCLUDED.provider_payment_currency_code,local_gross_amount_minor=EXCLUDED.local_gross_amount_minor,settlement_gross_amount_minor=EXCLUDED.settlement_gross_amount_minor,calculated_settlement_amount_minor=EXCLUDED.calculated_settlement_amount_minor,fx_variance_minor=EXCLUDED.fx_variance_minor,allocation_variance_minor=EXCLUDED.allocation_variance_minor,payment_total_variance_minor=EXCLUDED.payment_total_variance_minor,commission_amount_minor=EXCLUDED.commission_amount_minor,recovery_offset_minor=EXCLUDED.recovery_offset_minor,reserve_amount_minor=EXCLUDED.reserve_amount_minor,expected_transfer_amount_minor=EXCLUDED.expected_transfer_amount_minor,actual_transfer_amount_minor=EXCLUDED.actual_transfer_amount_minor,actual_transfer_variance_minor=EXCLUDED.actual_transfer_variance_minor,provider_transfer_id=EXCLUDED.provider_transfer_id,provider_transfer_status=EXCLUDED.provider_transfer_status,fx_rate=EXCLUDED.fx_rate,fx_source=EXCLUDED.fx_source,status=EXCLUDED.status,entry_fingerprint=EXCLUDED.entry_fingerprint,updated_at=now() RETURNING id",
   {replacements:{attemptId,parentOrderId,userId,childId:child.id,tenantId:child.tenantId,storeId:child.storeId,paymentId:attempts[0].providerPaymentId,paymentAmount:paymentAmount.toString(),paymentCurrency:attempts[0].paymentCurrencyCode,localCurrency:child.localCurrencyCode,settlementCurrency:child.settlementCurrencyCode,localGross:child.localGrossMinor,settlementGross:child.settlementGrossMinor,calculated:calculated.toString(),fxVariance:fxVariance.toString(),allocationVariance:allocationVariance.toString(),paymentTotalVariance:paymentTotalVariance.toString(),commission:commission.toString(),recovery:recovery.toString(),reserve:reserve.toString(),expectedTransfer:expectedTransfer.toString(),actualTransfer:actualTransfer?.toString()??null,actualTransferVariance:actualTransferVariance?.toString()??null,transferId:transfer?.providerTransferId??null,transferStatus:transfer?.providerTransferStatus??null,fxRate:rate||null,fxSource:child.fxSource??null,status,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_payment_fx_reconciliation_events(reconciliation_id,attempt_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:id,:attemptId,:parentId,:userId,:tenantId,:eventKey,'fx_settlement_reconciled',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
   {replacements:{id:upsert[0].id,attemptId,parentId:parentOrderId,userId,tenantId:child.tenantId,eventKey:"fx-settlement:"+attemptId+":"+child.id+":"+fingerprint,metadata:JSON.stringify({status,fxVarianceMinor:fxVariance.toString(),allocationVarianceMinor:allocationVariance.toString(),paymentTotalVarianceMinor:paymentTotalVariance.toString(),actualTransferVarianceMinor:actualTransferVariance?.toString()??null,providerTransferId:transfer?.providerTransferId??null})},transaction:tx});
 }
}

export async function postMarketplacePlatformCommissionLedgerInTransaction(tx:any,userId:string,attemptId:string,parentOrderId:string,snapshot:any[]){
 const attempts=await sequelize.query<any>("SELECT provider_code AS \"providerCode\",provider_payment_id AS \"providerPaymentId\" FROM marketplace.parent_payment_attempts WHERE id=:attemptId AND parent_order_id=:parentOrderId AND user_id=:userId",
  {replacements:{attemptId,parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
 if(!attempts.length||!attempts[0].providerPaymentId)fail("MARKETPLACE_COMMISSION_PAYMENT_REFERENCE_MISSING",409);
 for(const item of snapshot){
  const commission=String(item.commission??"0"),gross=String(item.gross??"0");
  if(!/^(0|[1-9][0-9]*)$/.test(commission)||! /^(0|[1-9][0-9]*)$/.test(gross))fail("MARKETPLACE_COMMISSION_ALLOCATION_INVALID",409);
  if(BigInt(commission)===0n)continue;
  const children=await sequelize.query<any>("SELECT c.id,c.tenant_id AS \"tenantId\",c.store_id AS \"storeId\",c.sequence_number AS \"sequenceNumber\",c.currency_code AS \"localCurrencyCode\",c.amount_minor::text AS \"localGrossMinor\",c.settlement_amount_minor::text AS \"settlementGrossMinor\",s.settlement_currency_code AS \"settlementCurrencyCode\",s.fx_rate::text AS \"fxRate\",s.fx_source AS \"fxSource\" FROM marketplace.parent_order_children c JOIN marketplace.parent_order_saga_steps s ON s.parent_order_id=c.parent_order_id AND s.user_id=c.user_id AND s.sequence_number=c.sequence_number WHERE c.id=:childId AND c.parent_order_id=:parentOrderId AND c.user_id=:userId",
   {replacements:{childId:item.parentChildId,parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!children.length)fail("MARKETPLACE_COMMISSION_CHILD_SNAPSHOT_MISSING",409);
  const child=children[0],localCommission=marketplaceSettlementToLocalMinor(commission,String(child.fxRate)).toString();
  const entry={attemptId,parentOrderId,userId,parentChildId:item.parentChildId,tenantId:child.tenantId,storeId:child.storeId,
   providerCode:attempts[0].providerCode,providerPaymentId:attempts[0].providerPaymentId,localCurrencyCode:child.localCurrencyCode,
   settlementCurrencyCode:child.settlementCurrencyCode,localGrossMinor:child.localGrossMinor,settlementGrossMinor:gross,
   commissionSettlementMinor:commission,commissionLocalMinor:localCommission,recoveryOffsetMinor:String(item.recoveryOffset??"0"),
   reserveAmountMinor:String(item.reserveAmount??"0"),sellerTransferMinor:String(item.amount??"0"),fxRate:String(child.fxRate),fxSource:String(child.fxSource)};
  const fingerprint=createHash("sha256").update(JSON.stringify(entry)).digest("hex");
  const inserted=await sequelize.query<any>("INSERT INTO marketplace.platform_commission_entries(attempt_id,parent_order_id,user_id,parent_child_id,tenant_id,store_id,provider_code,provider_payment_id,local_currency_code,settlement_currency_code,local_gross_amount_minor,settlement_gross_amount_minor,commission_settlement_amount_minor,commission_local_amount_minor,recovery_offset_minor,reserve_amount_minor,seller_transfer_amount_minor,fx_rate,fx_source,entry_fingerprint,status) VALUES(:attemptId,:parentOrderId,:userId,:parentChildId,:tenantId,:storeId,:providerCode,:providerPaymentId,:localCurrency,:settlementCurrency,:localGross,:settlementGross,:commissionSettlement,:commissionLocal,:recoveryOffset,:reserveAmount,:sellerTransfer,:fxRate,:fxSource,:fingerprint,'posted') ON CONFLICT(attempt_id,parent_child_id) DO NOTHING RETURNING id",
   {replacements:{attemptId,parentOrderId,userId,parentChildId:item.parentChildId,tenantId:child.tenantId,storeId:child.storeId,providerCode:attempts[0].providerCode,providerPaymentId:attempts[0].providerPaymentId,localCurrency:child.localCurrencyCode,settlementCurrency:child.settlementCurrencyCode,localGross:child.localGrossMinor,settlementGross:gross,commissionSettlement:commission,commissionLocal:localCommission,recoveryOffset:String(item.recoveryOffset??"0"),reserveAmount:String(item.reserveAmount??"0"),sellerTransfer:String(item.amount??"0"),fxRate:String(child.fxRate),fxSource:String(child.fxSource),fingerprint},type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length){
   const existing=await sequelize.query<any>("SELECT entry_fingerprint FROM marketplace.platform_commission_entries WHERE attempt_id=:attemptId AND parent_child_id=:childId",{replacements:{attemptId,childId:item.parentChildId},type:QueryTypes.SELECT,transaction:tx});
   if(existing[0]?.entry_fingerprint!==fingerprint)fail("MARKETPLACE_PLATFORM_COMMISSION_LEDGER_FINGERPRINT_CONFLICT",409);
   continue;
  }
  await sequelize.query("INSERT INTO marketplace.platform_commission_events(entry_id,attempt_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:entryId,:attemptId,:parentId,:userId,:tenantId,:eventKey,'commission_accrued',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
   {replacements:{entryId:inserted[0].id,attemptId,parentId:parentOrderId,userId,tenantId:child.tenantId,eventKey:"platform-commission-accrued:"+attemptId+":"+item.parentChildId,metadata:JSON.stringify({storeId:child.storeId,localCurrencyCode:child.localCurrencyCode,settlementCurrencyCode:child.settlementCurrencyCode,commissionSettlementMinor:commission,commissionLocalMinor:localCommission,fxRate:child.fxRate,fxSource:child.fxSource})},transaction:tx});
 }
}

export async function applyMarketplaceSellerReserveHoldsInTransaction(tx:any,userId:string,attemptId:string,parentOrderId:string,snapshot:any[]){
 for(const item of snapshot){
  const amount=String(item.reserveAmount??"0");if(!/^[1-9][0-9]*$/.test(amount))continue;
  const rows=await sequelize.query<any>("UPDATE marketplace.parent_payment_seller_reserves SET status='held',hold_until=now()+make_interval(days=>hold_days),updated_at=now() WHERE attempt_id=:attemptId AND parent_child_id=:childId AND user_id=:userId AND status='reserved' RETURNING id,tenant_id,hold_until,currency_code,reserve_amount_minor::text AS reserve_amount_minor",{replacements:{attemptId,childId:item.parentChildId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length){const prior=await sequelize.query<any>("SELECT status FROM marketplace.parent_payment_seller_reserves WHERE attempt_id=:attemptId AND parent_child_id=:childId AND user_id=:userId",{replacements:{attemptId,childId:item.parentChildId,userId},type:QueryTypes.SELECT,transaction:tx});if(prior[0]?.status==="held")continue;fail("MARKETPLACE_SELLER_RESERVE_HOLD_FINALIZATION_CONFLICT",409);}
  await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_events(reserve_id,attempt_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:reserveId,:attemptId,:parentId,:userId,:tenantId,:eventKey,'reserve_held',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",{replacements:{reserveId:rows[0].id,attemptId,parentId:parentOrderId,userId,tenantId:rows[0].tenant_id,eventKey:"seller-reserve-held:"+attemptId+":"+item.parentChildId,metadata:JSON.stringify({reserveAmountMinor:amount,holdUntil:rows[0].hold_until,policyVersion:item.reservePolicyVersion})},transaction:tx});
  const reserveMinor=BigInt(amount),sellerTransferMinor=BigInt(String(item.amount??"0")),grossMinor=BigInt(String(item.gross??"0")),commissionMinor=BigInt(String(item.commission??"0")),recoveryOffsetMinor=BigInt(String(item.recoveryOffset??"0"));
  if(grossMinor!==sellerTransferMinor+reserveMinor+commissionMinor+recoveryOffsetMinor)fail("MARKETPLACE_SELLER_PAYOUT_ACCRUAL_ALLOCATION_MISMATCH",409);
  const sellerEntitlement=(sellerTransferMinor+reserveMinor).toString(),currencyCode=String(rows[0].currency_code??"INR");
  await postMarketplaceSellerReserveJournalInTransaction(tx,{sourceType:"marketplace_seller_payout_accrual",sourceId:rows[0].id,tenantId:rows[0].tenant_id,currencyCode,memo:"Marketplace seller payout entitlement accrual",actorUserId:userId,
   lines:[{accountCode:"1020-MARKETPLACE-SELLER-CASH-CLEARING",debitMinor:sellerEntitlement,creditMinor:"0"},{accountCode:"2100-SELLER-PAYOUT-PAYABLE",debitMinor:"0",creditMinor:sellerEntitlement}]});
  await postMarketplaceSellerReserveJournalInTransaction(tx,{sourceType:"marketplace_seller_reserve_hold",sourceId:rows[0].id,tenantId:rows[0].tenant_id,currencyCode,memo:"Marketplace seller reserve liability reclassification",actorUserId:userId,
   lines:[{accountCode:"2100-SELLER-PAYOUT-PAYABLE",debitMinor:amount,creditMinor:"0"},{accountCode:"2110-SELLER-RESERVE-PAYABLE",debitMinor:"0",creditMinor:amount}]});
 }
}


function marketplaceReserveReleaseAllocations(request:any){
 const value=request.recovery_allocations??[];
 return Array.isArray(value)?value:JSON.parse(String(value||"[]"));
}
async function reserveMarketplaceSellerReceivableOffsets(tx:any,request:any){
 const total=BigInt(String(request.reserve_amount_minor??request.amount_minor)),allocations:any[]=[];
 let remaining=total;
 const rows=await sequelize.query<any>("SELECT id,parent_dispute_id,parent_order_id,tenant_id,shortfall_amount_minor::text AS shortfall_minor,reserved_amount_minor::text AS reserved_minor FROM marketplace.parent_order_dispute_recoveries WHERE user_id=:userId AND tenant_id=:tenantId AND store_id=:storeId AND currency_code=:currency AND status='seller_receivable' AND shortfall_amount_minor>reserved_amount_minor ORDER BY created_at,id FOR UPDATE",
  {replacements:{userId:request.user_id,tenantId:request.tenant_id,storeId:request.store_id,currency:request.currency_code},type:QueryTypes.SELECT,transaction:tx});
 for(const row of rows){
  if(remaining<=0n)break;
  const available=BigInt(row.shortfall_minor)-BigInt(row.reserved_minor),amount=available<remaining?available:remaining;
  if(amount<=0n)continue;
  const changed=await sequelize.query<any>("UPDATE marketplace.parent_order_dispute_recoveries SET reserved_amount_minor=reserved_amount_minor+:amount::bigint,updated_at=now() WHERE id=:id AND user_id=:userId AND tenant_id=:tenantId AND shortfall_amount_minor-reserved_amount_minor>=:amount::bigint RETURNING id",
   {replacements:{amount:amount.toString(),id:row.id,userId:request.user_id,tenantId:request.tenant_id},type:QueryTypes.SELECT,transaction:tx});
  if(!changed.length)fail("MARKETPLACE_SELLER_RESERVE_RECOVERY_OFFSET_RACE",409);
  allocations.push({recoveryId:row.id,parentDisputeId:row.parent_dispute_id,parentOrderId:row.parent_order_id,tenantId:row.tenant_id,amountMinor:amount.toString()});
  remaining-=amount;
 }
 const offset=total-remaining;
 await sequelize.query("UPDATE marketplace.parent_payment_seller_reserve_releases SET reserve_amount_minor=:total,recovery_offset_minor=:offset,recovery_allocations=CAST(:allocations AS jsonb),amount_minor=:transfer,updated_at=now() WHERE id=:id",
  {replacements:{total:total.toString(),offset:offset.toString(),allocations:JSON.stringify(allocations),transfer:remaining.toString(),id:request.id},transaction:tx});
 return {...request,reserve_amount_minor:total.toString(),recovery_offset_minor:offset.toString(),recovery_allocations:allocations,amount_minor:remaining.toString()};
}
async function applyMarketplaceSellerReserveReceivableOffsets(tx:any,request:any,actorId:string){
 for(const allocation of marketplaceReserveReleaseAllocations(request)){
  const rows=await sequelize.query<any>("UPDATE marketplace.parent_order_dispute_recoveries SET shortfall_amount_minor=shortfall_amount_minor-:amount::bigint,reserved_amount_minor=reserved_amount_minor-:amount::bigint,status=CASE WHEN shortfall_amount_minor-:amount::bigint=0 THEN 'resolved' ELSE status END,updated_at=now() WHERE id=:id AND user_id=:userId AND tenant_id=:tenantId AND shortfall_amount_minor>=:amount::bigint AND reserved_amount_minor>=:amount::bigint RETURNING shortfall_amount_minor::text AS remaining_shortfall_minor,status",
   {replacements:{amount:allocation.amountMinor,id:allocation.recoveryId,userId:request.user_id,tenantId:allocation.tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_RECOVERY_OFFSET_FINALIZATION_CONFLICT",409);
  await sequelize.query("INSERT INTO marketplace.parent_order_dispute_recovery_events(recovery_id,parent_dispute_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:recoveryId,:disputeId,:parentId,:userId,:tenantId,:eventKey,'reserve_recovery_offset',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
   {replacements:{recoveryId:allocation.recoveryId,disputeId:allocation.parentDisputeId,parentId:allocation.parentOrderId,userId:request.user_id,tenantId:allocation.tenantId,eventKey:"matured-reserve-offset:"+request.id+":"+allocation.recoveryId,metadata:JSON.stringify({releaseRequestId:request.id,amountMinor:allocation.amountMinor,remainingShortfallMinor:rows[0].remaining_shortfall_minor,status:rows[0].status,actorId})},transaction:tx});
 }
}
async function releaseMarketplaceSellerReserveReceivableOffsets(tx:any,request:any,actorId:string){
 for(const allocation of marketplaceReserveReleaseAllocations(request)){
  const rows=await sequelize.query<any>("UPDATE marketplace.parent_order_dispute_recoveries SET reserved_amount_minor=reserved_amount_minor-:amount::bigint,updated_at=now() WHERE id=:id AND user_id=:userId AND tenant_id=:tenantId AND reserved_amount_minor>=:amount::bigint RETURNING id",
   {replacements:{amount:allocation.amountMinor,id:allocation.recoveryId,userId:request.user_id,tenantId:allocation.tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_RECOVERY_OFFSET_RELEASE_CONFLICT",409);
  await sequelize.query("INSERT INTO marketplace.parent_order_dispute_recovery_events(recovery_id,parent_dispute_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:recoveryId,:disputeId,:parentId,:userId,:tenantId,:eventKey,'reserve_offset_release',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
   {replacements:{recoveryId:allocation.recoveryId,disputeId:allocation.parentDisputeId,parentId:allocation.parentOrderId,userId:request.user_id,tenantId:allocation.tenantId,eventKey:"matured-reserve-offset-release:"+request.id+":"+allocation.recoveryId,metadata:JSON.stringify({releaseRequestId:request.id,amountMinor:allocation.amountMinor,actorId})},transaction:tx});
 }
}
async function finalizeMarketplaceSellerReserveReleasePortion(tx:any,request:any,actorId:string,reason:string,providerTransferId:string|null){
 const amount=String(request.reserve_amount_minor??request.amount_minor),reserve=await sequelize.query<any>(`UPDATE marketplace.parent_payment_seller_reserves
  SET released_amount_minor=released_amount_minor+:amount::bigint,pending_release_amount_minor=pending_release_amount_minor-:amount::bigint,
   status=CASE WHEN released_amount_minor+:amount::bigint=reserve_amount_minor THEN 'released' ELSE 'held' END,
   released_at=CASE WHEN released_amount_minor+:amount::bigint=reserve_amount_minor THEN now() ELSE NULL END,
   release_reason=CASE WHEN released_amount_minor+:amount::bigint=reserve_amount_minor THEN :reason ELSE NULL END,updated_at=now()
  WHERE id=:reserveId AND user_id=:userId AND status='held' AND pending_release_amount_minor>=:amount::bigint AND released_amount_minor+:amount::bigint<=reserve_amount_minor
  RETURNING id,tenant_id,reserve_amount_minor::text AS "reserveAmountMinor",released_amount_minor::text AS "releasedAmountMinor",pending_release_amount_minor::text AS "pendingReleaseAmountMinor",status`,
  {replacements:{amount,reserveId:request.reserve_id,userId:request.user_id,reason},type:QueryTypes.SELECT,transaction:tx});
 if(!reserve.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_FINALIZATION_CONFLICT",409);
 const transferMinor=BigInt(String(request.amount_minor??"0")),recoveryMinor=BigInt(String(request.recovery_offset_minor??"0"));
 if(BigInt(amount)!==transferMinor+recoveryMinor)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_ACCOUNTING_AMOUNT_MISMATCH",409);
 const journalLines:Array<{accountCode:string;debitMinor:string;creditMinor:string}>=[{accountCode:"2110-SELLER-RESERVE-PAYABLE",debitMinor:amount,creditMinor:"0"}];
 if(transferMinor>0n)journalLines.push({accountCode:"1020-MARKETPLACE-SELLER-CASH-CLEARING",debitMinor:"0",creditMinor:transferMinor.toString()});
 if(recoveryMinor>0n)journalLines.push({accountCode:"1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE",debitMinor:"0",creditMinor:recoveryMinor.toString()});
 await postMarketplaceSellerReserveJournalInTransaction(tx,{sourceType:"marketplace_seller_reserve_release",sourceId:request.id,tenantId:request.tenant_id,currencyCode:String(request.currency_code??"INR"),memo:"Marketplace seller reserve portion settlement",actorUserId,
  lines:journalLines});
 const full=reserve[0].status==="released";
 await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_events(reserve_id,attempt_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:reserveId,:attemptId,:parentId,:userId,:tenantId,:eventKey,:eventType,CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
  {replacements:{reserveId:request.reserve_id,attemptId:request.attempt_id,parentId:request.parent_order_id,userId:request.user_id,tenantId:request.tenant_id,eventKey:"seller-reserve-release-portion:"+request.id,eventType:full?"reserve_released":"reserve_partial_release",metadata:JSON.stringify({releaseRequestId:request.id,releaseAmountMinor:amount,reserveAmountMinor:reserve[0].reserveAmountMinor,releasedAmountMinor:reserve[0].releasedAmountMinor,pendingReleaseAmountMinor:reserve[0].pendingReleaseAmountMinor,providerTransferId,recoveryOffsetMinor:request.recovery_offset_minor??"0",reason,actorId})},transaction:tx});
 return reserve[0];
}
async function releaseMarketplaceSellerReservePendingPortion(tx:any,request:any){
 const amount=String(request.reserve_amount_minor??request.amount_minor);
 const rows=await sequelize.query<any>("UPDATE marketplace.parent_payment_seller_reserves SET pending_release_amount_minor=pending_release_amount_minor-:amount::bigint,updated_at=now() WHERE id=:reserveId AND user_id=:userId AND status='held' AND pending_release_amount_minor>=:amount::bigint RETURNING pending_release_amount_minor::text AS \"pendingReleaseAmountMinor\",released_amount_minor::text AS \"releasedAmountMinor\"",
  {replacements:{amount,reserveId:request.reserve_id,userId:request.user_id},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_PENDING_RELEASE_ROLLBACK_CONFLICT",409);
 return rows[0];
}
async function finalizeMarketplaceSellerReserveNettedOnly(actorId:string,request:any){
 return userTx(actorId,async tx=>{
  await applyMarketplaceSellerReserveReceivableOffsets(tx,request,actorId);
  const reserve=await finalizeMarketplaceSellerReserveReleasePortion(tx,request,actorId,"matured_reserve_netted_only",null);
  await sequelize.query("UPDATE marketplace.parent_payment_seller_reserve_releases SET status='confirmed',confirmed_at=now(),provider_response=CAST(:response AS jsonb),updated_at=now() WHERE id=:id AND status='approved'",
   {replacements:{id:request.id,response:JSON.stringify({mode:"netted_only",recoveryOffsetMinor:request.recovery_offset_minor})},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_release_events(release_request_id,reserve_id,attempt_id,parent_order_id,user_id,tenant_id,actor_user_id,event_key,event_type,metadata) VALUES(:requestId,:reserveId,:attemptId,:parentId,:userId,:tenantId,:actor,:eventKey,'release_netted',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
   {replacements:{requestId:request.id,reserveId:request.reserve_id,attemptId:request.attempt_id,parentId:request.parent_order_id,userId:request.user_id,tenantId:request.tenant_id,actor:actorId,eventKey:"release-netted:"+request.id,metadata:JSON.stringify({recoveryOffsetMinor:request.recovery_offset_minor})},transaction:tx});
  return {id:request.id,status:"confirmed",providerTransferId:null,recoveryOffsetMinor:request.recovery_offset_minor};
 });
}

function marketplaceReserveTransferMatches(transfer:any,request:any){
 const notes=transfer?.notes??{};
 return Boolean(transfer?.id)&&String(transfer.source??"")===String(request.provider_payment_id)&&
  String(transfer.recipient??"")===String(request.recipient_account_id)&&
  String(transfer.amount??"")===String(request.amount_minor)&&String(transfer.currency??"").toUpperCase()==="INR"&&
  String(notes.reserveReleaseId??"")===String(request.id)&&String(notes.reserveId??"")===String(request.reserve_id)&&
  String(notes.parentOrderId??"")===String(request.parent_order_id)&&String(notes.parentChildId??"")===String(request.parent_child_id)&&
  String(notes.userId??"")===String(request.user_id)&&String(notes.storeId??"")===String(request.store_id);
}
async function recordMarketplaceSellerReserveReleaseTransfer(actorId:string,request:any,transfer:any){
 if(!marketplaceReserveTransferMatches(transfer,request))fail("MARKETPLACE_SELLER_RESERVE_TRANSFER_IDENTITY_MISMATCH",409);
 const providerStatus=String(transfer.status??"").toLowerCase();
 const next=providerStatus==="processed"?"confirmed":providerStatus==="failed"?"failed":["created","pending","queued"].includes(providerStatus)?"pending":"attention_required";
 return userTx(actorId,async tx=>{
  const current=await sequelize.query<any>("SELECT status,provider_transfer_id FROM marketplace.parent_payment_seller_reserve_releases WHERE id=:id FOR UPDATE",{replacements:{id:request.id},type:QueryTypes.SELECT,transaction:tx});
  if(!current.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_FOUND",404);
  if(["confirmed","failed","cancelled"].includes(String(current[0].status)))return {id:request.id,status:current[0].status,providerTransferId:current[0].provider_transfer_id};
  const rows=await sequelize.query<any>("UPDATE marketplace.parent_payment_seller_reserve_releases SET status=:status,provider_transfer_id=:transferId,provider_response=CAST(:response AS jsonb),failure_code=:failure,dispatched_at=COALESCE(dispatched_at,now()),confirmed_at=CASE WHEN :status='confirmed' THEN COALESCE(confirmed_at,now()) ELSE confirmed_at END,updated_at=now() WHERE id=:id AND status NOT IN ('confirmed','failed','cancelled') RETURNING id",
   {replacements:{status:next,transferId:transfer.id,response:JSON.stringify({id:transfer.id,status:transfer.status,source:transfer.source,recipient:transfer.recipient,amount:transfer.amount,currency:transfer.currency}),failure:next==="failed"?"PROVIDER_SELLER_RESERVE_TRANSFER_FAILED":next==="attention_required"?"PROVIDER_SELLER_RESERVE_TRANSFER_STATUS_UNSUPPORTED":null,id:request.id},type:QueryTypes.SELECT,transaction:tx});
  if(next==="confirmed"&&rows.length){
   await applyMarketplaceSellerReserveReceivableOffsets(tx,request,actorId);
   await finalizeMarketplaceSellerReserveReleasePortion(tx,request,actorId,BigInt(String(request.recovery_offset_minor??"0"))>0n?"matured_reserve_netted_and_transferred":"matured_reserve_provider_transfer_confirmed",String(transfer.id));
  }
  if(next==="failed"&&rows.length){
   await releaseMarketplaceSellerReserveReceivableOffsets(tx,request,actorId);
   await releaseMarketplaceSellerReservePendingPortion(tx,request);
  }
  await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_release_events(release_request_id,reserve_id,attempt_id,parent_order_id,user_id,tenant_id,actor_user_id,event_key,event_type,metadata) VALUES(:requestId,:reserveId,:attemptId,:parentId,:userId,:tenantId,:actor,:eventKey,:eventType,CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
   {replacements:{requestId:request.id,reserveId:request.reserve_id,attemptId:request.attempt_id,parentId:request.parent_order_id,userId:request.user_id,tenantId:request.tenant_id,actor:actorId,eventKey:"release-transfer-state:"+request.id+":"+next,eventType:"transfer_"+next,metadata:JSON.stringify({providerTransferId:transfer.id,providerStatus:transfer.status,amountMinor:request.amount_minor})},transaction:tx});
  return {id:request.id,status:next,providerTransferId:transfer.id};
 });
}
async function dispatchMarketplaceSellerReserveRelease(actorId:string,requestId:string){
 const request=await userTx(actorId,async tx=>{
  const rows=await sequelize.query<any>("SELECT * FROM marketplace.parent_payment_seller_reserve_releases WHERE id=:id FOR UPDATE",{replacements:{id:requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_FOUND",404);
  if(rows[0].status==="confirmed")return rows[0];
  if(!["approved","dispatching","outcome_unknown"].includes(String(rows[0].status)))fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_DISPATCHABLE",409);
  await sequelize.query("UPDATE marketplace.parent_payment_seller_reserve_releases SET status='dispatching',updated_at=now() WHERE id=:id AND status IN ('approved','outcome_unknown')",{replacements:{id:requestId},transaction:tx});
  return rows[0];
 });
 if(request.status==="confirmed")return {id:request.id,status:"confirmed",providerTransferId:request.provider_transfer_id};
 try{
  const result=await api("/v1/payments/"+encodeURIComponent(request.provider_payment_id)+"/transfers","POST",{transfers:[{
   account:request.recipient_account_id,amount:Number(request.amount_minor),currency:"INR",
   notes:{reserveReleaseId:request.id,reserveId:request.reserve_id,parentOrderId:request.parent_order_id,parentChildId:request.parent_child_id,userId:request.user_id,storeId:request.store_id}
  }]},request.idempotency_key);
  const items=Array.isArray(result?.items)?result.items:Array.isArray(result?.transfers)?result.transfers:result?.id?[result]:[];
  const matches=items.filter((item:any)=>String(item?.notes?.reserveReleaseId??"")===String(request.id));
  if(matches.length!==1)fail("MARKETPLACE_SELLER_RESERVE_TRANSFER_RESPONSE_AMBIGUOUS",502);
  return recordMarketplaceSellerReserveReleaseTransfer(actorId,request,matches[0]);
 }catch(error:any){
  const next=error?.providerStatus?"failed":String(error?.message??"").includes("IDENTITY_MISMATCH")?"attention_required":"outcome_unknown";
  await userTx(actorId,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_payment_seller_reserve_releases SET status=:status,failure_code=:failure,updated_at=now() WHERE id=:id AND status<>'confirmed'",
    {replacements:{status:next,failure:String(error?.message??"PROVIDER_TRANSFER_OUTCOME_UNKNOWN").slice(0,100),id:request.id},transaction:tx});
   if(next==="failed"){await releaseMarketplaceSellerReserveReceivableOffsets(tx,request,actorId);await releaseMarketplaceSellerReservePendingPortion(tx,request,"provider_transfer_failed");}
   await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_release_events(release_request_id,reserve_id,attempt_id,parent_order_id,user_id,tenant_id,actor_user_id,event_key,event_type,metadata) VALUES(:requestId,:reserveId,:attemptId,:parentId,:userId,:tenantId,:actor,:eventKey,:eventType,CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",
    {replacements:{requestId:request.id,reserveId:request.reserve_id,attemptId:request.attempt_id,parentId:request.parent_order_id,userId:request.user_id,tenantId:request.tenant_id,actor:actorId,eventKey:"release-dispatch-outcome:"+request.id+":"+next,eventType:next==="failed"?"transfer_failed":next==="attention_required"?"transfer_attention_required":"transfer_outcome_unknown",metadata:JSON.stringify({error:String(error?.message??"PROVIDER_ERROR").slice(0,100)})},transaction:tx});
  });
  return {id:request.id,status:next};
 }
}
export async function requestMarketplaceSellerReserveRelease(actorId:string,reserveId:string,reason:string,releaseAmountMinor?:string,idempotencyKey?:string){
 const clean=reason.trim();if(clean.length<20||clean.length>1000)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_REASON_INVALID",400);
 return userTx(actorId,async tx=>{
  const rows=await sequelize.query<any>("SELECT r.id AS reserve_id,r.attempt_id,r.parent_order_id,r.user_id,r.parent_child_id,r.tenant_id,r.store_id,r.currency_code,r.reserve_amount_minor::text AS reserve_amount_minor,r.released_amount_minor::text AS released_amount_minor,r.pending_release_amount_minor::text AS pending_release_amount_minor,r.status AS reserve_status,r.hold_until,a.status AS attempt_status,a.provider_payment_id,a.allocation_snapshot FROM marketplace.parent_payment_seller_reserves r JOIN marketplace.parent_payment_attempts a ON a.id=r.attempt_id AND a.user_id=r.user_id WHERE r.id=:reserveId FOR UPDATE OF r",
   {replacements:{reserveId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_NOT_FOUND",404);
  const r=rows[0];
  if(releaseAmountMinor!==undefined&&!/^[1-9][0-9]{0,17}$/.test(releaseAmountMinor))fail("MARKETPLACE_SELLER_RESERVE_RELEASE_AMOUNT_INVALID",400);
  const key=(idempotencyKey??("marketplace-seller-reserve-release:"+reserveId+":"+createHash("sha256").update(clean).digest("hex").slice(0,24))).trim();
  if(key.length<8||key.length>180)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_IDEMPOTENCY_KEY_INVALID",400);
  const existing=await sequelize.query<any>("SELECT id,status,request_fingerprint AS fingerprint,amount_minor::text AS amount_minor,reserve_amount_minor::text AS reserve_amount_minor FROM marketplace.parent_payment_seller_reserve_releases WHERE idempotency_key=:key FOR UPDATE",
   {replacements:{key},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){
   const priorAmount=String(existing[0].reserve_amount_minor);
   if((releaseAmountMinor!==undefined&&String(BigInt(releaseAmountMinor))!==priorAmount)||existing[0].fingerprint!==createHash("sha256").update(JSON.stringify({reserveId,releaseAmountMinor:priorAmount,reason:clean})).digest("hex"))
    fail("MARKETPLACE_SELLER_RESERVE_RELEASE_IDEMPOTENCY_CONFLICT",409);
   return {...existing[0],replayed:true};
  }
  if(r.reserve_status!=="held"||!r.hold_until||new Date(r.hold_until).getTime()>Date.now())fail("MARKETPLACE_SELLER_RESERVE_NOT_MATURED",409);
  if(r.attempt_status!=="captured"||!r.provider_payment_id)fail("MARKETPLACE_SELLER_RESERVE_PAYMENT_NOT_CAPTURED",409);
  if(BigInt(r.pending_release_amount_minor??"0")>0n)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_ALREADY_PENDING",409);
  const available=BigInt(r.reserve_amount_minor)-BigInt(r.released_amount_minor??"0")-BigInt(r.pending_release_amount_minor??"0");
  const amount=releaseAmountMinor===undefined?available:BigInt(releaseAmountMinor);
  if(amount<=0n||amount>available)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_AMOUNT_EXCEEDS_AVAILABLE",409);
  if(amount>BigInt(Number.MAX_SAFE_INTEGER))fail("MARKETPLACE_SELLER_RESERVE_RELEASE_AMOUNT_EXCEEDS_SAFE_PROVIDER_RANGE",409);
  const fingerprint=createHash("sha256").update(JSON.stringify({reserveId,releaseAmountMinor:amount.toString(),reason:clean})).digest("hex");
  const snapshot=Array.isArray(r.allocation_snapshot)?r.allocation_snapshot:JSON.parse(String(r.allocation_snapshot??"[]"));
  const allocation=snapshot.find((item:any)=>String(item.parentChildId)===String(r.parent_child_id));
  if(!allocation?.account)fail("MARKETPLACE_SELLER_RESERVE_RECIPIENT_SNAPSHOT_MISSING",409);
  const reserved=await sequelize.query<any>("UPDATE marketplace.parent_payment_seller_reserves SET pending_release_amount_minor=pending_release_amount_minor+:amount::bigint,updated_at=now() WHERE id=:reserveId AND user_id=:userId AND status='held' AND reserve_amount_minor-released_amount_minor-pending_release_amount_minor>=:amount::bigint RETURNING pending_release_amount_minor::text AS pending_minor",
   {replacements:{reserveId,userId:r.user_id,amount:amount.toString()},type:QueryTypes.SELECT,transaction:tx});
  if(!reserved.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_RESERVATION_CONFLICT",409);
  const created=await sequelize.query<any>("INSERT INTO marketplace.parent_payment_seller_reserve_releases(reserve_id,attempt_id,parent_order_id,user_id,parent_child_id,tenant_id,store_id,amount_minor,reserve_amount_minor,recovery_offset_minor,recovery_allocations,currency_code,provider_payment_id,recipient_account_id,requested_by,reason,idempotency_key,request_fingerprint,status) VALUES(:reserveId,:attemptId,:parentId,:userId,:childId,:tenantId,:storeId,:amount,:amount,0,'[]'::jsonb,:currency,:paymentId,:account,:actor,:reason,:key,:fingerprint,'requested') RETURNING id,status,amount_minor::text AS amount_minor,reserve_amount_minor::text AS reserve_amount_minor,recovery_offset_minor::text AS recovery_offset_minor,recovery_allocations",
   {replacements:{reserveId,attemptId:r.attempt_id,parentId:r.parent_order_id,userId:r.user_id,childId:r.parent_child_id,tenantId:r.tenant_id,storeId:r.store_id,amount:amount.toString(),currency:r.currency_code,paymentId:r.provider_payment_id,account:allocation.account,actor:actorId,reason:clean,key,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_release_events(release_request_id,reserve_id,attempt_id,parent_order_id,user_id,tenant_id,actor_user_id,event_key,event_type,metadata) VALUES(:requestId,:reserveId,:attemptId,:parentId,:userId,:tenantId,:actor,:eventKey,'release_requested',CAST(:metadata AS jsonb))",
   {replacements:{requestId:created[0].id,reserveId,attemptId:r.attempt_id,parentId:r.parent_order_id,userId:r.user_id,tenantId:r.tenant_id,actor:actorId,eventKey:"release-requested:"+created[0].id,metadata:JSON.stringify({requestedReleaseMinor:amount.toString(),originalReserveMinor:r.reserve_amount_minor,previouslyReleasedMinor:r.released_amount_minor??"0",pendingReleaseMinor:reserved[0].pending_minor,availableBeforeMinor:available.toString(),reason:clean})},transaction:tx});
  return {...created[0],replayed:false,availableBeforeMinor:available.toString(),pendingReleaseMinor:reserved[0].pending_minor};
 });
}
export async function approveMarketplaceSellerReserveRelease(actorId:string,releaseRequestId:string){
 const request=await userTx(actorId,async tx=>{
  const rows=await sequelize.query<any>("SELECT * FROM marketplace.parent_payment_seller_reserve_releases WHERE id=:id FOR UPDATE",{replacements:{id:releaseRequestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_FOUND",404);
  if(rows[0].status!=="requested")fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_PENDING_APPROVAL",409);
  if(String(rows[0].requested_by)===actorId)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_SELF_APPROVAL_FORBIDDEN",403);
  const allocated=await reserveMarketplaceSellerReceivableOffsets(tx,rows[0]);
  await sequelize.query("UPDATE marketplace.parent_payment_seller_reserve_releases SET status='approved',approved_by=:actor,approved_at=now(),updated_at=now() WHERE id=:id",
   {replacements:{actor:actorId,id:releaseRequestId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_release_events(release_request_id,reserve_id,attempt_id,parent_order_id,user_id,tenant_id,actor_user_id,event_key,event_type,metadata) VALUES(:requestId,:reserveId,:attemptId,:parentId,:userId,:tenantId,:actor,:eventKey,'release_approved',CAST(:metadata AS jsonb))",
   {replacements:{requestId:rows[0].id,reserveId:rows[0].reserve_id,attemptId:rows[0].attempt_id,parentId:rows[0].parent_order_id,userId:rows[0].user_id,tenantId:rows[0].tenant_id,actor:actorId,eventKey:"release-approved:"+rows[0].id,metadata:JSON.stringify({reserveAmountMinor:allocated.reserve_amount_minor,recoveryOffsetMinor:allocated.recovery_offset_minor,transferAmountMinor:allocated.amount_minor,requestedBy:rows[0].requested_by,recoveryAllocations:allocated.recovery_allocations})},transaction:tx});
  return {...allocated,status:"approved"};
 });
 if(BigInt(String(request.amount_minor))===0n)return finalizeMarketplaceSellerReserveNettedOnly(actorId,request);
 return dispatchMarketplaceSellerReserveRelease(actorId,request.id);
}
export async function reconcileMarketplaceSellerReserveRelease(actorId:string,releaseRequestId:string){
 const rows=await userTx(actorId,tx=>sequelize.query<any>("SELECT * FROM marketplace.parent_payment_seller_reserve_releases WHERE id=:id",{replacements:{id:releaseRequestId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_FOUND",404);
 const request=rows[0];if(request.status==="confirmed")return {id:request.id,status:"confirmed",providerTransferId:request.provider_transfer_id};
 if(request.status==="requested")fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_APPROVED",409);
 if(request.status==="approved"&&BigInt(String(request.amount_minor))===0n)return finalizeMarketplaceSellerReserveNettedOnly(actorId,request);
 if(request.status==="approved"&&BigInt(String(request.amount_minor))===0n)return finalizeMarketplaceSellerReserveNettedOnly(actorId,request);
 if(request.provider_transfer_id){
  const transfer=await api("/v1/transfers/"+encodeURIComponent(request.provider_transfer_id),"GET");
  return recordMarketplaceSellerReserveReleaseTransfer(actorId,request,transfer);
 }
 const list=await api("/v1/payments/"+encodeURIComponent(request.provider_payment_id)+"/transfers","GET");
 if(!Array.isArray(list?.items))fail("RAZORPAY_TRANSFER_LIST_RESPONSE_INVALID",502);
 const matches=list.items.filter((item:any)=>String(item?.notes?.reserveReleaseId??"")===String(request.id));
 if(matches.length>1)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_PROVIDER_COLLISION",409);
 if(matches.length===1)return recordMarketplaceSellerReserveReleaseTransfer(actorId,request,matches[0]);
 return dispatchMarketplaceSellerReserveRelease(actorId,request.id);
}

async function applyMarketplaceSellerRecoveryOffsetsInTransaction(tx:any,userId:string,attemptId:string,snapshot:any[]){
 for(const item of snapshot){
  for(const allocation of (Array.isArray(item.recoveryAllocations)?item.recoveryAllocations:[])){
   const amount=String(allocation.amount??"0");if(!/^[1-9][0-9]*$/.test(amount))continue;
   const rows=await sequelize.query<any>(`UPDATE marketplace.parent_order_dispute_recoveries
    SET shortfall_amount_minor=shortfall_amount_minor-:amount::bigint,reserved_amount_minor=reserved_amount_minor-:amount::bigint,
     status=CASE WHEN shortfall_amount_minor-:amount::bigint=0 THEN 'resolved' ELSE 'seller_receivable' END,updated_at=now()
    WHERE id=:id AND user_id=:userId AND reserved_amount_minor>=:amount::bigint AND shortfall_amount_minor>=:amount::bigint
    RETURNING parent_dispute_id,parent_order_id,tenant_id,shortfall_amount_minor::text AS "remainingShortfall"`,
    {replacements:{amount,id:allocation.recoveryId,userId},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length)fail("MARKETPLACE_SELLER_RECOVERY_CAPTURE_FINALIZATION_CONFLICT",409);
   const reservationRows=await sequelize.query<any>("UPDATE marketplace.parent_order_dispute_recovery_reservations SET status='applied',updated_at=now() WHERE recovery_id=:recoveryId AND parent_payment_attempt_id=:attemptId AND user_id=:userId AND status='reserved' RETURNING id",{replacements:{recoveryId:allocation.recoveryId,attemptId,userId},type:QueryTypes.SELECT,transaction:tx});
   if(!reservationRows.length)fail("MARKETPLACE_SELLER_RECOVERY_RESERVATION_NOT_FOUND",409);
   await sequelize.query(`INSERT INTO marketplace.parent_order_dispute_recovery_events
    (recovery_id,parent_dispute_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata)
    VALUES(:recoveryId,:disputeId,:parentId,:userId,:tenantId,:eventKey,'future_payout_offset',CAST(:metadata AS jsonb))
    ON CONFLICT(tenant_id,event_key) DO NOTHING`,
    {replacements:{recoveryId:allocation.recoveryId,disputeId:rows[0].parent_dispute_id,parentId:rows[0].parent_order_id,userId,tenantId:rows[0].tenant_id,
     eventKey:'future-payout-applied:'+attemptId+':'+allocation.recoveryId,
     metadata:JSON.stringify({attemptId,amountMinor:amount,remainingShortfallMinor:rows[0].remainingShortfall})},transaction:tx});
  }
 }
}

export async function rejectMarketplaceSellerReserveRelease(actorId:string,releaseRequestId:string,reason:string){
 const note=reason.trim();if(note.length<5||note.length>500)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_REJECTION_NOTE_INVALID",400);
 return userTx(actorId,async tx=>{
  const rows=await sequelize.query<any>("SELECT * FROM marketplace.parent_payment_seller_reserve_releases WHERE id=:id FOR UPDATE",{replacements:{id:releaseRequestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_FOUND",404);
  const request=rows[0];
  if(request.status!=="requested")fail("MARKETPLACE_SELLER_RESERVE_RELEASE_NOT_PENDING_APPROVAL",409);
  if(String(request.requested_by)===actorId)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_SELF_REJECTION_FORBIDDEN",403);
  await releaseMarketplaceSellerReservePendingPortion(tx,request);
  await sequelize.query("UPDATE marketplace.parent_payment_seller_reserve_releases SET status='cancelled',cancelled_at=now(),cancelled_by=:actor,cancellation_reason=:reason,failure_code='OPERATOR_REJECTED',updated_at=now() WHERE id=:id AND status='requested'",
   {replacements:{actor:actorId,reason:note,id:releaseRequestId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_release_events(release_request_id,reserve_id,attempt_id,parent_order_id,user_id,tenant_id,actor_user_id,event_key,event_type,metadata) VALUES(:requestId,:reserveId,:attemptId,:parentId,:userId,:tenantId,:actor,:eventKey,'release_rejected',CAST(:metadata AS jsonb))",
   {replacements:{requestId:request.id,reserveId:request.reserve_id,attemptId:request.attempt_id,parentId:request.parent_order_id,userId:request.user_id,tenantId:request.tenant_id,actor:actorId,eventKey:"release-rejected:"+request.id,metadata:JSON.stringify({reason:note,releaseAmountMinor:request.reserve_amount_minor})},transaction:tx});
  return {id:request.id,status:"cancelled"};
 });
}
