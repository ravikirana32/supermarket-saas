import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {applyMarketplaceSellerReserveHoldsInTransaction,reconcileMarketplaceSellerReserveRelease,postMarketplacePlatformCommissionLedgerInTransaction,postMarketplaceFxSettlementReconciliationInTransaction} from "./razorpay-route-service.js";
import {assessTransferReversalTotal} from "./transfer-reversal-accounting.js";
import {assessRefundWebhook,matchesMarketplaceRefund} from "./refund-webhook-policy.js";
import {assessMarketplaceTransferSnapshot,matchesMarketplaceTransfer} from "./transfer-webhook-policy.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const auth=()=>{const id=process.env.RAZORPAY_KEY_ID?.trim(),secret=process.env.RAZORPAY_KEY_SECRET?.trim();if(!id||!secret)fail("RAZORPAY_NOT_CONFIGURED",503);return "Basic "+Buffer.from(id+":"+secret).toString("base64");};
async function get(path:string){const r=await fetch("https://api.razorpay.com"+path,{headers:{authorization:auth(),accept:"application/json"},signal:AbortSignal.timeout(15000)});const b:any=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error("RAZORPAY_"+String(b?.error?.code??"LOOKUP_FAILED")),{statusCode:502});return b;}
async function txUser<T>(u:string,fn:(tx:any)=>Promise<T>){return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:u,true)",{replacements:{u},transaction:tx});return fn(tx);});}
async function reconcileTransferReversals(userId:string,parentOrderId:string){
 const rows=await txUser(userId,tx=>sequelize.query<any>("SELECT r.id,r.refund_id,r.transfer_row_id,r.amount_minor::text,r.transfer_reversed_before_minor::text,t.transfer_id,t.amount_minor::text AS transfer_amount_minor,t.razorpay_account_id,t.parent_order_id,t.parent_child_id,a.provider_payment_id,c.store_id FROM marketplace.parent_payment_transfer_reversals r JOIN marketplace.parent_payment_transfers t ON t.id=r.transfer_row_id JOIN marketplace.parent_payment_attempts a ON a.id=t.attempt_id AND a.user_id=t.user_id JOIN marketplace.parent_order_children c ON c.id=t.parent_child_id AND c.parent_order_id=t.parent_order_id AND c.user_id=t.user_id WHERE r.parent_order_id=:p AND r.user_id=:u AND r.status IN ('creating','outcome_unknown','pending','attention_required') ORDER BY r.created_at",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx}));
 let reconciled=0,pending=0,failed=0;
 for(const row of rows){
  const providerTransfer=await get("/v1/transfers/"+encodeURIComponent(row.transfer_id));
  if(!matchesMarketplaceTransfer({
   transferId:providerTransfer.id,expectedTransferId:String(row.transfer_id),
   sourcePaymentId:providerTransfer.source,expectedPaymentId:row.provider_payment_id,
   recipient:providerTransfer.recipient,expectedRecipient:String(row.razorpay_account_id),
   amount:providerTransfer.amount,expectedAmount:String(row.transfer_amount_minor),currency:providerTransfer.currency,
   notes:providerTransfer.notes,expectedNotes:{parentOrderId:String(row.parent_order_id),parentChildId:String(row.parent_child_id),userId,storeId:String(row.store_id)}
  }))fail("MARKETPLACE_TRANSFER_RECONCILIATION_IDENTITY_MISMATCH",409);
  const list=await get("/v1/transfers/"+encodeURIComponent(row.transfer_id)+"/reversals?count=100");
  const matches=(list.items??[]).filter((v:any)=>(v.notes?.parentRefundId===row.refund_id||v.notes?.refundId===row.refund_id)&&v.notes?.transferRowId===row.transfer_row_id);
  if(matches.length>1)fail("MARKETPLACE_TRANSFER_REVERSAL_PROVIDER_COLLISION",409);
  if(!matches.length){pending++;continue;}
  const reversal=matches[0];if(!reversal.id)fail("MARKETPLACE_TRANSFER_REVERSAL_PROVIDER_ID_MISSING",502);if(String(reversal.amount)!==row.amount_minor)fail("MARKETPLACE_TRANSFER_REVERSAL_PROVIDER_AMOUNT_MISMATCH",409);
  let status=reversal.status==="processed"||reversal.status==="reversed"?"confirmed":reversal.status==="failed"?"failed":"pending";
  let providerReversed:string|null=null;
  if(status==="confirmed"){const transferState=await get("/v1/transfers/"+encodeURIComponent(row.transfer_id));if(transferState.amount_reversed==null)fail("RAZORPAY_TRANSFER_REVERSAL_TOTAL_UNAVAILABLE",502);providerReversed=String(transferState.amount_reversed);const assessment=assessTransferReversalTotal({providerAmountReversed:providerReversed,transferAmount:String(row.transfer_amount_minor),reversedBefore:String(row.transfer_reversed_before_minor),reversalAmount:String(row.amount_minor)});if(assessment.status==="invalid")fail(assessment.reason==="PROVIDER_TOTAL_EXCEEDS_TRANSFER"?"RAZORPAY_TRANSFER_REVERSAL_TOTAL_EXCEEDS_TRANSFER":"RAZORPAY_TRANSFER_REVERSAL_TOTAL_INVALID",409);if(assessment.status==="pending")status="pending";}
  await txUser(userId,async tx=>{
   const changed=await sequelize.query<any>("UPDATE marketplace.parent_payment_transfer_reversals SET provider_reversal_id=COALESCE(provider_reversal_id,:id),status=:status,provider_response=CAST(:response AS jsonb),failure_code=CASE WHEN :status='failed' THEN 'PROVIDER_REVERSAL_FAILED' ELSE NULL END,updated_at=now() WHERE id=:rowId AND status<>'confirmed' RETURNING amount_minor::text",{replacements:{id:reversal.id,status,response:JSON.stringify({id:reversal.id,status:reversal.status,amount:reversal.amount,amountReversed:providerReversed}),rowId:row.id},type:QueryTypes.SELECT,transaction:tx});
   if(status==="confirmed"&&changed.length)await sequelize.query("UPDATE marketplace.parent_payment_transfers SET reversed_minor=GREATEST(reversed_minor,LEAST(amount_minor,:reversed::bigint)),status=CASE WHEN GREATEST(reversed_minor,LEAST(amount_minor,:reversed::bigint))>=amount_minor THEN 'reversed' ELSE 'partially_reversed' END,updated_at=now() WHERE id=:id",{replacements:{reversed:providerReversed,id:row.transfer_row_id},transaction:tx});
  });
  if(status==="confirmed")reconciled++;else if(status==="failed")failed++;else pending++;
 }
 return {reconciled,pending,failed};
}

async function recordProviderOrderLookupMiss(userId:string,attemptId:string,parentOrderId:string){
 return txUser(userId,async tx=>{
  const locked=await sequelize.query<any>(`SELECT id,status,provider_order_id,provider_payment_id,provider_lookup_miss_count,
   last_provider_lookup_miss_at FROM marketplace.parent_payment_attempts
   WHERE id=:attemptId AND parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE`,
   {replacements:{attemptId,parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!locked.length)return {released:false,reason:"attempt_missing"};
  const attempt=locked[0];
  if(!["creating","outcome_unknown"].includes(String(attempt.status))||attempt.provider_order_id||attempt.provider_payment_id)
   return {released:false,reason:"attempt_not_release_eligible"};
  const miss=await sequelize.query<any>(`UPDATE marketplace.parent_payment_attempts
   SET provider_lookup_miss_count=provider_lookup_miss_count+1,last_provider_lookup_miss_at=now(),updated_at=now()
   WHERE id=:attemptId AND user_id=:userId AND created_at<=now()-interval '24 hours'
    AND (provider_lookup_miss_count=0 OR last_provider_lookup_miss_at<=now()-interval '24 hours')
   RETURNING provider_lookup_miss_count AS "lookupMissCount"`,
   {replacements:{attemptId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!miss.length)return {released:false,reason:"waiting_for_second_absence_check",lookupMissCount:Number(attempt.provider_lookup_miss_count??0)};
  const lookupMissCount=Number(miss[0].lookupMissCount);
  if(lookupMissCount<2)return {released:false,reason:"first_absence_check_recorded",lookupMissCount};
  const reservations=await sequelize.query<any>(`SELECT v.id AS "reservationId",v.recovery_id AS "recoveryId",
   v.amount_minor::text AS "amountMinor",v.tenant_id AS "tenantId",r.parent_dispute_id AS "parentDisputeId",
   r.parent_order_id AS "recoveryParentOrderId",v.status FROM marketplace.parent_order_dispute_recovery_reservations v
   JOIN marketplace.parent_order_dispute_recoveries r ON r.id=v.recovery_id AND r.user_id=v.user_id
   WHERE v.parent_payment_attempt_id=:attemptId AND v.user_id=:userId
   ORDER BY v.created_at,v.id FOR UPDATE OF v,r`,
   {replacements:{attemptId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(reservations.some((r:any)=>r.status==="applied"))fail("MARKETPLACE_RECOVERY_RESERVATION_ALREADY_APPLIED",409);
  let released=0;
  for(const reservation of reservations){
   if(reservation.status!=="reserved")continue;
   const amount=String(reservation.amountMinor);
   const recovery=await sequelize.query<any>(`UPDATE marketplace.parent_order_dispute_recoveries
    SET reserved_amount_minor=reserved_amount_minor-:amount::bigint,updated_at=now()
    WHERE id=:recoveryId AND user_id=:userId AND reserved_amount_minor>=:amount::bigint
    RETURNING reserved_amount_minor::text AS "remainingReservedMinor"`,
    {replacements:{amount,recoveryId:reservation.recoveryId,userId},type:QueryTypes.SELECT,transaction:tx});
   if(!recovery.length)fail("MARKETPLACE_RECOVERY_RESERVATION_RELEASE_CONFLICT",409);
   const changed=await sequelize.query<any>(`UPDATE marketplace.parent_order_dispute_recovery_reservations
    SET status='released',updated_at=now()
    WHERE id=:reservationId AND user_id=:userId AND status='reserved' RETURNING id`,
    {replacements:{reservationId:reservation.reservationId,userId},type:QueryTypes.SELECT,transaction:tx});
   if(!changed.length)fail("MARKETPLACE_RECOVERY_RESERVATION_RELEASE_RACE",409);
   await sequelize.query(`INSERT INTO marketplace.parent_order_dispute_recovery_events
    (recovery_id,parent_dispute_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata)
    VALUES(:recoveryId,:disputeId,:parentId,:userId,:tenantId,:eventKey,'reservation_released',CAST(:metadata AS jsonb))
    ON CONFLICT(tenant_id,event_key) DO NOTHING`,
    {replacements:{recoveryId:reservation.recoveryId,disputeId:reservation.parentDisputeId,parentId:reservation.recoveryParentOrderId,
     userId,tenantId:reservation.tenantId,eventKey:"provider-order-absent:"+attemptId+":"+reservation.recoveryId,
     metadata:JSON.stringify({attemptId,amountMinor:amount,reason:"provider_order_absent_after_two_lookups_24h_apart",
      lookupMissCount,remainingReservedMinor:recovery[0].remainingReservedMinor})},transaction:tx});
   released++;
  }
  const reserveRows=await sequelize.query<any>("SELECT id,tenant_id,reserve_amount_minor::text AS amount_minor FROM marketplace.parent_payment_seller_reserves WHERE attempt_id=:attemptId AND user_id=:userId AND status='reserved' ORDER BY id FOR UPDATE",{replacements:{attemptId,userId},type:QueryTypes.SELECT,transaction:tx});
  for(const reserve of reserveRows){
   const changed=await sequelize.query<any>("UPDATE marketplace.parent_payment_seller_reserves SET status='released',released_at=now(),release_reason='provider_order_absent_after_repeated_lookup',updated_at=now() WHERE id=:id AND user_id=:userId AND status='reserved' RETURNING id",{replacements:{id:reserve.id,userId},type:QueryTypes.SELECT,transaction:tx});
   if(!changed.length)fail("MARKETPLACE_SELLER_RESERVE_RELEASE_RACE",409);
   await sequelize.query("INSERT INTO marketplace.parent_payment_seller_reserve_events(reserve_id,attempt_id,parent_order_id,user_id,tenant_id,event_key,event_type,metadata) VALUES(:reserveId,:attemptId,:parentId,:userId,:tenantId,:eventKey,'reserve_released',CAST(:metadata AS jsonb)) ON CONFLICT(tenant_id,event_key) DO NOTHING",{replacements:{reserveId:reserve.id,attemptId,parentId:parentOrderId,userId,tenantId:reserve.tenant_id,eventKey:"seller-reserve-released:"+attemptId+":"+reserve.id,metadata:JSON.stringify({amountMinor:reserve.amount_minor,reason:"provider_order_absent_after_two_lookups_24h_apart"})},transaction:tx});
  }
  const failed=await sequelize.query<any>(`UPDATE marketplace.parent_payment_attempts
   SET status='failed',failure_code='PROVIDER_ORDER_NOT_FOUND_AFTER_REPEATED_LOOKUP',
    recovery_reservations_released_at=now(),updated_at=now()
   WHERE id=:attemptId AND user_id=:userId AND status IN ('creating','outcome_unknown')
    AND provider_order_id IS NULL AND provider_payment_id IS NULL RETURNING id`,
   {replacements:{attemptId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!failed.length)fail("MARKETPLACE_PAYMENT_ATTEMPT_RELEASE_STATE_CONFLICT",409);
  await sequelize.query(`INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata)
   VALUES(:parentOrderId,:userId,'marketplace_payment_order_absence_confirmed',CAST(:metadata AS jsonb))`,
   {replacements:{parentOrderId,userId,metadata:JSON.stringify({attemptId,lookupMissCount,releasedReservations:released,
    reason:"provider_order_absent_after_two_lookups_24h_apart"})},transaction:tx});
  return {released:true,releasedReservations:released,lookupMissCount,attemptId};
 });
}

export async function reconcileMarketplaceRazorpayOrder(userId:string,parentOrderId:string,actorId:string){
 const rows=await txUser(userId,tx=>sequelize.query<any>("SELECT a.id,a.provider_order_id,a.status,a.amount_minor::text AS amount,a.allocation_snapshot,p.order_number,p.currency_code,p.total_minor::text AS parent_amount FROM marketplace.parent_payment_attempts a JOIN marketplace.parent_orders p ON p.id=a.parent_order_id AND p.user_id=a.user_id WHERE a.parent_order_id=:p AND a.user_id=:u ORDER BY a.created_at DESC LIMIT 1 FOR UPDATE OF a",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)fail("MARKETPLACE_PAYMENT_ATTEMPT_NOT_FOUND",404);
 const a=rows[0];if(a.currency_code!=="INR"||a.amount!==a.parent_amount)fail("MARKETPLACE_PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH",409);
 await txUser(userId,tx=>sequelize.query("UPDATE marketplace.parent_payment_attempts SET reconciliation_checked_at=now() WHERE id=:id AND user_id=:u",{replacements:{id:a.id,u:userId},transaction:tx}));
 let orderId=a.provider_order_id as string|null;
 if(!orderId){
  if(!["creating","outcome_unknown"].includes(a.status))fail("MARKETPLACE_PAYMENT_ORDER_ID_MISSING",409);
  const list=await get("/v1/orders?receipt="+encodeURIComponent(String(a.order_number).slice(0,40))+"&count=100");
  if(!Array.isArray(list.items))fail("RAZORPAY_ORDER_LIST_RESPONSE_INVALID",502);
  if(list.items.length>=100)fail("RAZORPAY_ORDER_LIST_RESPONSE_TRUNCATED",502);
  const matches=list.items.filter((o:any)=>o.notes?.attemptId===a.id&&o.notes?.parentOrderId===parentOrderId&&o.notes?.userId===userId);
  if(!matches.length){const release=await recordProviderOrderLookupMiss(userId,a.id,parentOrderId);return release.released?{status:"failed_order_absent",...release}:{status:"not_found_yet",attemptId:a.id,retryable:true,...release};}
  if(matches.length!==1)fail("RAZORPAY_ORDER_RECONCILIATION_COLLISION",409);
  orderId=String(matches[0].id);
  await txUser(userId,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_payment_attempts SET provider_order_id=:oid,status='created',failure_code=NULL,provider_lookup_miss_count=0,last_provider_lookup_miss_at=NULL,provider_response=CAST(:r AS jsonb),updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{oid:orderId,r:JSON.stringify({id:orderId,status:matches[0].status,source:"provider_reconciliation"}),id:a.id,u:userId},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.razorpay_webhook_lookup(provider_order_id,parent_order_id,user_id) VALUES(:oid,:p,:u) ON CONFLICT(provider_order_id) DO NOTHING",{replacements:{oid:orderId,p:parentOrderId,u:userId},transaction:tx});
  });
 }
 const order=await get("/v1/orders/"+encodeURIComponent(orderId));
 if(String(order.amount)!==a.amount||String(order.currency).toUpperCase()!=="INR"||String(order.receipt)!==String(a.order_number).slice(0,40))fail("RAZORPAY_ORDER_RECONCILIATION_MISMATCH",409);
 const payments=await get("/v1/orders/"+encodeURIComponent(orderId)+"/payments?count=100");
 const captured=(payments.items??[]).filter((p:any)=>p.status==="captured"&&p.order_id===orderId&&String(p.amount)===a.amount&&String(p.currency).toUpperCase()==="INR");
 if(captured.length>1)fail("RAZORPAY_MULTIPLE_CAPTURED_PAYMENTS_REQUIRES_MANUAL_REVIEW",409);
 if(!captured.length)return {status:order.status==="paid"?"payment_capture_pending":"created",attemptId:a.id,providerOrderId:orderId};
 const payment=captured[0],transferList=await get("/v1/payments/"+encodeURIComponent(payment.id)+"/transfers");
 const snapshot=Array.isArray(a.allocation_snapshot)?a.allocation_snapshot:JSON.parse(String(a.allocation_snapshot??"[]"));
 const expected=snapshot.filter((x:any)=>BigInt(String(x.amount))>0n),actual=transferList.items??[],matched:any[]=[];
 let mismatch=actual.length!==expected.length;
 for(const x of expected){
 const found=actual.filter((t:any)=>matchesMarketplaceTransfer({transferId:t.id,expectedTransferId:null,sourcePaymentId:t.source,expectedPaymentId:payment.id,recipient:t.recipient,expectedRecipient:String(x.account),amount:t.amount,expectedAmount:String(x.amount),currency:t.currency,notes:t.notes,expectedNotes:{parentOrderId,parentChildId:String(x.parentChildId),userId,storeId:String(x.storeId)}}));
 if(found.length!==1){mismatch=true;continue;}
 matched.push({x,t:found[0]});
}
 await txUser(userId,async tx=>{
  await sequelize.query("UPDATE marketplace.parent_payment_attempts SET provider_order_id=:oid,provider_payment_id=:pid,status='captured',captured_at=COALESCE(captured_at,now()),updated_at=now() WHERE id=:id AND user_id=:u",{replacements:{oid:orderId,pid:payment.id,id:a.id,u:userId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.razorpay_webhook_lookup(provider_order_id,provider_payment_id,parent_order_id,user_id) VALUES(:oid,:pid,:p,:u) ON CONFLICT(provider_order_id) DO UPDATE SET provider_payment_id=EXCLUDED.provider_payment_id",{replacements:{oid:orderId,pid:payment.id,p:parentOrderId,u:userId},transaction:tx});
  for(const m of matched){
   const prior=await sequelize.query<any>("SELECT reversed_minor::text,status FROM marketplace.parent_payment_transfers WHERE attempt_id=:attempt AND parent_child_id=:child FOR UPDATE",{replacements:{attempt:a.id,child:m.x.parentChildId},type:QueryTypes.SELECT,transaction:tx});
   const reversal=assessMarketplaceTransferSnapshot({currentStatus:String(prior[0]?.status??"pending"),currentReversed:String(prior[0]?.reversed_minor??"0"),transferAmount:String(m.x.amount),providerStatus:m.t.status,providerReversed:m.t.amount_reversed??0});
   if(reversal.status==="conflict"||reversal.status==="invalid"){mismatch=true;continue;}
   if(m.t.status==="failed")await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_route_transfer_failed",m:JSON.stringify({parentChildId:m.x.parentChildId,state:"failed",source:"provider_reconciliation"})},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_payment_transfers(attempt_id,parent_order_id,user_id,parent_child_id,razorpay_account_id,amount_minor,commission_minor,transfer_id,reversed_minor,status) VALUES(:a,:p,:u,:child,:account,:amount,:commission,:transfer,:reversed,:status) ON CONFLICT(attempt_id,parent_child_id) DO UPDATE SET transfer_id=EXCLUDED.transfer_id,reversed_minor=GREATEST(parent_payment_transfers.reversed_minor,EXCLUDED.reversed_minor),status=EXCLUDED.status,updated_at=now()",{replacements:{a:a.id,p:parentOrderId,u:userId,child:m.x.parentChildId,account:m.x.account,amount:m.x.amount,commission:m.x.commission,transfer:m.t.id,reversed:reversal.reversedMinor,status:reversal.nextStatus},transaction:tx});
  }
  await sequelize.query("UPDATE marketplace.parent_orders SET status='paid',updated_at=now() WHERE id=:p AND user_id=:u",{replacements:{p:parentOrderId,u:userId},transaction:tx});
  const children=await sequelize.query<any>("SELECT tenant_id,order_id FROM marketplace.parent_order_children WHERE parent_order_id=:p AND user_id=:u",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});
  for(const c of children){await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:c.tenant_id},transaction:tx});await sequelize.query("UPDATE commerce.orders SET status='confirmed',payment_status='paid',payment_method='online',expires_at=NULL,updated_at=now() WHERE tenant_id=:t AND id=:o",{replacements:{t:c.tenant_id,o:c.order_id},transaction:tx});}
  if(mismatch)await sequelize.query("INSERT INTO marketplace.parent_order_events(parent_order_id,user_id,event_type,metadata) VALUES(:p,:u,:event,CAST(:m AS jsonb))",{replacements:{p:parentOrderId,u:userId,event:"marketplace_route_transfer_attention",m:JSON.stringify({expectedCount:expected.length,actualCount:actual.length,paymentId:payment.id,source:"provider_reconciliation"})},transaction:tx});
  else{
   await sequelize.query("UPDATE marketplace.parent_order_events SET metadata=metadata||jsonb_build_object('resolved',true,'resolvedAt',now()) WHERE parent_order_id=:p AND user_id=:u AND event_type=:event AND COALESCE(metadata->>'resolved','false')<>'true'",{replacements:{p:parentOrderId,u:userId,event:"marketplace_route_transfer_attention"},transaction:tx});
   await applyMarketplaceSellerReserveHoldsInTransaction(tx,userId,a.id,parentOrderId,snapshot);
   await postMarketplacePlatformCommissionLedgerInTransaction(tx,userId,a.id,parentOrderId,snapshot);
   await postMarketplaceFxSettlementReconciliationInTransaction(tx,userId,a.id,parentOrderId,snapshot);
  }
 });
 const reversalUpdates=await reconcileTransferReversals(userId,parentOrderId);
 const refunds=await get("/v1/payments/"+encodeURIComponent(payment.id)+"/refunds?count=100");
 const local=await txUser(userId,tx=>sequelize.query<any>("SELECT id,refund_case_id,provider_refund_id,provider_payment_id,amount_minor::text,status FROM marketplace.parent_payment_refunds WHERE parent_order_id=:p AND user_id=:u AND status IN ('reversal_pending','refund_pending','attention_required')",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx}));
 let refundUpdates=0;
 for(const row of local){
  const matches=(refunds.items??[]).filter((r:any)=>r.notes?.parentRefundId===row.id||Boolean(row.provider_refund_id&&r.id===row.provider_refund_id));
  if(!matches.length)continue;
  const found=matches[0];
  const exactIdentity=matches.length===1&&matchesMarketplaceRefund({
   providerRefundId:found.id,expectedProviderRefundId:row.provider_refund_id??null,notes:found.notes,expectedRefundId:String(row.id),
   providerAmount:found.amount,expectedAmount:String(row.amount_minor),providerPaymentId:found.payment_id,
   expectedPaymentId:String(row.provider_payment_id),currency:found.currency
  });
  let status="refund_pending",failureCode:string|null=null;
  if(!exactIdentity){status="attention_required";failureCode="RAZORPAY_REFUND_RECONCILIATION_IDENTITY_MISMATCH";}
  else if(found.status==="processed"||found.status==="failed"){
   const assessment=assessRefundWebhook({
    event:found.status==="processed"?"refund.processed":"refund.failed",
    currentStatus:"refund_pending",providerAmount:found.amount,expectedAmount:String(row.amount_minor),
    providerPaymentId:found.payment_id,expectedPaymentId:String(row.provider_payment_id),currency:found.currency
   });
   if(assessment.status==="confirmed"||assessment.status==="failed")status=assessment.status;
   else{status="attention_required";failureCode=assessment.status==="invalid"?assessment.reason:"CONFLICTING_TERMINAL_REFUND_EVENT";}
  }
  await txUser(userId,async tx=>{await sequelize.query("UPDATE marketplace.parent_payment_refunds SET provider_refund_id=COALESCE(provider_refund_id,:rid),status=:s,failure_code=:failure,provider_response=CAST(:r AS jsonb),updated_at=now() WHERE id=:id AND status NOT IN ('confirmed','failed')",{replacements:{rid:found.id,s:status,failure:failureCode,r:JSON.stringify({id:found.id,status:found.status,amount:found.amount,paymentId:found.payment_id,currency:found.currency}),id:row.id},transaction:tx});
   if(status==="confirmed"){await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='refunded',updated_at=now() WHERE id=:c",{replacements:{c:row.refund_case_id},transaction:tx});await sequelize.query("UPDATE marketplace.parent_order_refund_children SET status='refunded',updated_at=now() WHERE refund_case_id=:c",{replacements:{c:row.refund_case_id},transaction:tx});const ms=await sequelize.query<any>("SELECT tenant_id,cancellation_request_id FROM marketplace.parent_order_refund_children WHERE refund_case_id=:c",{replacements:{c:row.refund_case_id},type:QueryTypes.SELECT,transaction:tx});for(const m of ms){await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:m.tenant_id},transaction:tx});await sequelize.query("UPDATE commerce.order_refunds SET status='confirmed',confirmed_at=COALESCE(confirmed_at,now()),updated_at=now() WHERE tenant_id=:t AND cancellation_request_id=:r AND status='manual_review'",{replacements:{t:m.tenant_id,r:m.cancellation_request_id},transaction:tx});await sequelize.query("UPDATE commerce.order_cancellation_requests SET status='refunded',updated_at=now() WHERE tenant_id=:t AND id=:r AND status='manual_refund_review'",{replacements:{t:m.tenant_id,r:m.cancellation_request_id},transaction:tx});}}
   if(status==="failed"||status==="attention_required")await sequelize.query("UPDATE marketplace.parent_order_refund_cases SET status='attention_required',updated_at=now() WHERE id=:c",{replacements:{c:row.refund_case_id},transaction:tx});
  });refundUpdates++;
 }
 if(refundUpdates)await txUser(userId,async tx=>{const totals=await sequelize.query<any>("SELECT p.total_minor::text AS total,COALESCE(sum(r.amount_minor) FILTER(WHERE r.status='confirmed'),0)::text AS refunded FROM marketplace.parent_orders p LEFT JOIN marketplace.parent_payment_refunds r ON r.parent_order_id=p.id AND r.user_id=p.user_id WHERE p.id=:p AND p.user_id=:u GROUP BY p.total_minor",{replacements:{p:parentOrderId,u:userId},type:QueryTypes.SELECT,transaction:tx});if(totals.length)await sequelize.query("UPDATE marketplace.parent_orders SET status=:s,updated_at=now() WHERE id=:p AND user_id=:u",{replacements:{s:BigInt(totals[0].refunded)>=BigInt(totals[0].total)?"refunded":BigInt(totals[0].refunded)>0n?"partially_refunded":"paid",p:parentOrderId,u:userId},transaction:tx});});
 return {status:"captured",attemptId:a.id,providerOrderId:orderId,providerPaymentId:payment.id,paymentCaptured:true,transferReconciliation:mismatch?"attention_required":"matched",expectedTransfers:expected.length,reconciledTransfers:matched.length,reconciledReversals:reversalUpdates,reconciledRefunds:refundUpdates,actorId};
}

export async function runMarketplaceRazorpayReconciliation(batchSize=25,minAgeSeconds=120){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||25,1),100),age=Math.min(Math.max(Math.trunc(minAgeSeconds)||120,30),3600);
 const users=await sequelize.query<any>("SELECT id AS user_id FROM identity.users ORDER BY id LIMIT 5000",{type:QueryTypes.SELECT});
 const candidates:any[]=[];
 for(const user of users){const remaining=limit-candidates.length;if(remaining<=0)break;
  const rows=await txUser(user.user_id,tx=>sequelize.query<any>("SELECT p.id FROM marketplace.parent_orders p JOIN marketplace.parent_payment_attempts a ON a.parent_order_id=p.id AND a.user_id=p.user_id WHERE p.user_id=:u AND COALESCE(a.reconciliation_checked_at,a.created_at)<=now()-(:age*interval '1 second') AND (a.status IN ('creating','outcome_unknown','created') OR EXISTS(SELECT 1 FROM marketplace.parent_order_events e WHERE e.parent_order_id=p.id AND e.user_id=p.user_id AND e.event_type='marketplace_route_transfer_attention' AND COALESCE(e.metadata->>'resolved','false')<>'true') OR EXISTS(SELECT 1 FROM marketplace.parent_payment_transfers t WHERE t.parent_order_id=p.id AND t.user_id=p.user_id AND t.status IN ('pending','created','attention_required')) OR EXISTS(SELECT 1 FROM marketplace.parent_payment_transfer_reversals r WHERE r.parent_order_id=p.id AND r.user_id=p.user_id AND r.status IN ('creating','outcome_unknown','pending','attention_required')) OR EXISTS(SELECT 1 FROM marketplace.parent_payment_refunds r WHERE r.parent_order_id=p.id AND r.user_id=p.user_id AND (r.status IN ('reversal_pending','refund_pending') OR (r.status='attention_required' AND r.provider_refund_id IS NOT NULL)))) ORDER BY p.created_at,p.id LIMIT :limit",{replacements:{u:user.user_id,age,limit:remaining},type:QueryTypes.SELECT,transaction:tx}));
  candidates.push(...rows.map((row:any)=>({userId:user.user_id,parentOrderId:row.id})));
 }
 let examined=0,reconciled=0,pending=0,failed=0,releasedReservations=0;
 for(const candidate of candidates){examined++;try{const result=await reconcileMarketplaceRazorpayOrder(candidate.userId,candidate.parentOrderId,"system:marketplace-razorpay-reconciliation-worker");if(result.status==="captured")reconciled++;else if(result.status==="failed_order_absent")releasedReservations+=Number(result.releasedReservations??0);else pending++;}catch{failed++;}}
 let sellerReserveReleases={examined:0,processed:0,pending:0,failed:0,configured:false};
 const releaseWorkerId=(process.env.MARKETPLACE_SELLER_RESERVE_RELEASE_WORKER_USER_ID??"").trim();
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(releaseWorkerId)){
  sellerReserveReleases.configured=true;
  const releaseRows=await txUser(releaseWorkerId,tx=>sequelize.query<any>("SELECT id FROM marketplace.parent_payment_seller_reserve_releases WHERE status IN ('approved','dispatching','outcome_unknown','pending') ORDER BY updated_at,id LIMIT :limit",{replacements:{limit},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of releaseRows){sellerReserveReleases.examined++;try{const result=await reconcileMarketplaceSellerReserveRelease(releaseWorkerId,row.id);if(result.status==="confirmed")sellerReserveReleases.processed++;else sellerReserveReleases.pending++;}catch{sellerReserveReleases.failed++;}}
 }
 return {examined,reconciled,pending,failed,releasedReservations,sellerReserveReleases};
}
