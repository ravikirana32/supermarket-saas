import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
const money=/^\d{1,14}$/;

export async function saveDenominationCount(tenantId:string,actorId:string,shiftId:string,lines:{denominationMinor:string;unitCount:number}[]){
 if(!lines.length||lines.length>30||lines.some(x=>!money.test(x.denominationMinor)||BigInt(x.denominationMinor)<=0n||!Number.isInteger(x.unitCount)||x.unitCount<0||x.unitCount>100000))fail("INVALID_DENOMINATION_COUNT",400);
 const seen=new Set<string>();for(const x of lines){if(seen.has(x.denominationMinor))fail("DUPLICATE_DENOMINATION",400);seen.add(x.denominationMinor);}
 return withTenantTransaction(tenantId,async tx=>{
  const shifts=await sequelize.query<any>(`SELECT id,status,currency_code,cashier_user_id FROM cash.shifts WHERE tenant_id=:tenantId AND id=:shiftId FOR UPDATE`,
   {replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  if(!shifts.length)fail("CASH_SHIFT_NOT_FOUND",404);if(shifts[0].status!=="open")fail("CASH_SHIFT_NOT_OPEN");if(shifts[0].cashier_user_id!==actorId)fail("SHIFT_OWNER_REQUIRED",403);
  await sequelize.query("DELETE FROM cash.shift_denomination_counts WHERE tenant_id=:tenantId AND shift_id=:shiftId",
   {replacements:{tenantId,shiftId},transaction:tx});
  let total=0n;
  for(const line of lines){const amount=BigInt(line.denominationMinor)*BigInt(line.unitCount);total+=amount;
   await sequelize.query(`INSERT INTO cash.shift_denomination_counts(tenant_id,shift_id,denomination_minor,unit_count,line_total_minor,counted_by)
    VALUES(:tenantId,:shiftId,:denomination,:count,:total,:actorId)`,
    {replacements:{tenantId,shiftId,denomination:line.denominationMinor,count:line.unitCount,total:amount.toString(),actorId},transaction:tx});
  }
  return {shiftId,totalMinor:total.toString(),lines:lines.length,currencyCode:shifts[0].currency_code};
 });
}
export async function handoverDrawer(tenantId:string,actorId:string,input:{fromShiftId:string;toShiftId:string;amountMinor:string;reason:string;idempotencyKey:string}){
 if(!money.test(input.amountMinor)||input.reason.trim().length<5||input.idempotencyKey.length<12)fail("INVALID_DRAWER_HANDOVER",400);
 const fingerprint=createHash("sha256").update(JSON.stringify(input)).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:drawer-handover:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint FROM cash.drawer_handovers WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].request_fingerprint!==fingerprint)fail("HANDOVER_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
   return {...prior[0],replayed:true};}
  const rows=await sequelize.query<any>(`SELECT a.id from_id,a.drawer_id,a.cashier_user_id from_cashier,a.currency_code,a.status from_status,
   a.counted_cash_minor::text counted_cash,b.id to_id,b.cashier_user_id to_cashier,b.status to_status
   FROM cash.shifts a JOIN cash.shifts b ON b.tenant_id=a.tenant_id AND b.drawer_id=a.drawer_id
   WHERE a.tenant_id=:tenantId AND a.id=:fromId AND b.id=:toId FOR UPDATE OF a,b`,
   {replacements:{tenantId,fromId:input.fromShiftId,toId:input.toShiftId},type:QueryTypes.SELECT,transaction:tx});
  const s=rows[0];if(!s)fail("SAME_DRAWER_SHIFTS_REQUIRED",404);
  if(s.from_status!=="closed"||s.to_status!=="open")fail("SOURCE_SHIFT_MUST_BE_CLOSED_AND_TARGET_OPEN");
  if(s.from_cashier!==actorId)fail("SOURCE_SHIFT_OWNER_REQUIRED",403);
  if(s.from_id===s.to_id)fail("HANDOVER_SHIFTS_MUST_DIFFER",400);
  if(BigInt(s.counted_cash)<BigInt(input.amountMinor))fail("HANDOVER_EXCEEDS_DRAWER_BALANCE");
  const result=await sequelize.query<any>(`INSERT INTO cash.drawer_handovers(tenant_id,drawer_id,from_shift_id,to_shift_id,from_cashier_user_id,to_cashier_user_id,amount_minor,currency_code,reason,idempotency_key,request_fingerprint)
   VALUES(:tenantId,:drawerId,:fromId,:toId,:fromCashier,:toCashier,:amount,:currency,:reason,:key,:fingerprint) RETURNING id,created_at`,
   {replacements:{tenantId,drawerId:s.drawer_id,fromId:input.fromShiftId,toId:input.toShiftId,fromCashier:s.from_cashier,toCashier:s.to_cashier,amount:input.amountMinor,currency:s.currency_code,reason:input.reason,key:input.idempotencyKey,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO cash.movements(tenant_id,shift_id,movement_type,amount_minor,signed_amount_minor,reason_code,reason,idempotency_key,actor_user_id)
   VALUES(:tenantId,:toId,'cash_in',:amount,:amount,'DRAWER_HANDOVER',:reason,:keyTo,:actorId)`,
   {replacements:{tenantId,toId:input.toShiftId,amount:input.amountMinor,reason:input.reason,keyTo:`handover:${result[0].id}:in`,actorId},transaction:tx});
  return {...result[0],replayed:false};
 });
}
export async function recordBankDeposit(tenantId:string,actorId:string,input:{shiftId:string;depositReference:string;amountMinor:string}){
 if(!money.test(input.amountMinor)||BigInt(input.amountMinor)<=0n)fail("INVALID_BANK_DEPOSIT",400);
 return withTenantTransaction(tenantId,async tx=>{
  const shifts=await sequelize.query<any>(`SELECT id,store_id,currency_code,status FROM cash.shifts WHERE tenant_id=:tenantId AND id=:shiftId`,
   {replacements:{tenantId,shiftId:input.shiftId},type:QueryTypes.SELECT,transaction:tx});
  const s=shifts[0];if(!s)fail("CASH_SHIFT_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO cash.bank_deposits(tenant_id,store_id,shift_id,deposit_reference,amount_minor,currency_code,created_by)
   VALUES(:tenantId,:storeId,:shiftId,:reference,:amount,:currency,:actorId) RETURNING id,status,amount_minor::text`,
   {replacements:{tenantId,storeId:s.store_id,shiftId:input.shiftId,reference:input.depositReference,amount:input.amountMinor,currency:s.currency_code,actorId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function matchBankDeposit(tenantId:string,actorId:string,depositId:string,bankReference:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE cash.bank_deposits SET status='matched',bank_reference=:reference,matched_at=now(),matched_by=:actorId
   WHERE tenant_id=:tenantId AND id=:id AND status='recorded' RETURNING id,status,amount_minor::text,bank_reference,matched_at`,
   {replacements:{tenantId,id:depositId,reference:bankReference,actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("RECORDED_BANK_DEPOSIT_NOT_FOUND_OR_ALREADY_MATCHED",404);return rows[0];
 });
}

export async function acknowledgeSafeCustodyDrop(tenantId:string,actorId:string,dropId:string,input:{decision:"accepted"|"rejected";receivedAmountMinor:string;note:string}){
 if(!money.test(input.receivedAmountMinor)||input.note.trim().length<5)fail("INVALID_SAFE_CUSTODY_ACKNOWLEDGEMENT",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,amount_minor::text,dropped_by,status FROM cash.safe_custody_drops
   WHERE tenant_id=:tenantId AND id=:dropId FOR UPDATE`,{replacements:{tenantId,dropId},type:QueryTypes.SELECT,transaction:tx});
  const drop=rows[0];if(!drop)fail("SAFE_CUSTODY_DROP_NOT_FOUND",404);
  if(drop.status!=="pending")fail("SAFE_CUSTODY_DROP_ALREADY_RESOLVED");
  if(drop.dropped_by===actorId)fail("SAFE_CUSTODY_REQUIRES_DUAL_CONTROL",403);
  if(input.decision==="accepted"&&BigInt(input.receivedAmountMinor)!==BigInt(drop.amount_minor))fail("SAFE_CUSTODY_AMOUNT_MISMATCH",409);
  const result=await sequelize.query<any>(`UPDATE cash.safe_custody_drops SET status=:decision,received_amount_minor=:received,
   received_by=:actorId,resolution_note=:note,resolved_at=now() WHERE tenant_id=:tenantId AND id=:dropId AND status='pending'
   RETURNING id,status,amount_minor::text,received_amount_minor::text,received_by,resolved_at`,
   {replacements:{tenantId,dropId,decision:input.decision,received:input.receivedAmountMinor,actorId,note:input.note},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO cash.safe_custody_drop_events(tenant_id,drop_id,event_type,actor_user_id,amount_minor,note)
   VALUES(:tenantId,:dropId,:event,:actorId,:amount,:note)`,{replacements:{tenantId,dropId,event:input.decision,actorId,amount:input.receivedAmountMinor,note:input.note},transaction:tx});
  return result[0];
 });
}

export async function getZReport(tenantId:string,shiftId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.store_id,s.drawer_id,s.terminal_id,s.cashier_user_id,s.currency_code,s.status,s.opened_at,s.closed_at,
   s.opening_float_minor::text,s.expected_cash_minor::text,s.counted_cash_minor::text,s.variance_minor::text,
   COALESCE((SELECT sum(t.amount_minor) FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
    WHERE t.tenant_id=s.tenant_id AND t.cash_shift_id=s.id AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'),0)::text cash_sales_minor,
   COALESCE((SELECT sum(r.amount_minor) FROM billing.refund_intents r WHERE r.tenant_id=s.tenant_id AND r.cash_shift_id=s.id AND r.method='cash' AND r.status='confirmed'),0)::text cash_refunds_minor,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('denominationMinor',denomination_minor::text,'unitCount',unit_count,'lineTotalMinor',line_total_minor::text) ORDER BY denomination_minor DESC)
    FROM cash.shift_denomination_counts d WHERE d.tenant_id=s.tenant_id AND d.shift_id=s.id),'[]'::jsonb) denomination_counts,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('reference',deposit_reference,'amountMinor',amount_minor::text,'status',status,'bankReference',bank_reference) ORDER BY created_at)
    FROM cash.bank_deposits d WHERE d.tenant_id=s.tenant_id AND d.shift_id=s.id),'[]'::jsonb) deposits,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'amountMinor',amount_minor::text,'status',status,'droppedBy',dropped_by,'receivedBy',received_by,'resolvedAt',resolved_at) ORDER BY created_at)
    FROM cash.safe_custody_drops d WHERE d.tenant_id=s.tenant_id AND d.shift_id=s.id),'[]'::jsonb) safe_custody_drops
   FROM cash.shifts s WHERE s.tenant_id=:tenantId AND s.id=:shiftId`,
   {replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("CASH_SHIFT_NOT_FOUND",404);return rows[0];
 });
}
