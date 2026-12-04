import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
const sha256=(v:string)=>createHash("sha256").update(v).digest("hex");
const money=/^\d{1,14}$/;
export async function createDrawer(tenantId:string,input:{storeId:string;code:string;name:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO cash.drawers(tenant_id,store_id,code,name)
   SELECT :tenantId,id,:code,:name FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active'
   RETURNING id,store_id,code,name,status`,{replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ACTIVE_STORE_NOT_FOUND",404);return rows[0];
 });
}
export async function openShift(tenantId:string,actorId:string,input:{storeId:string;drawerId:string;terminalId:string;currencyCode:string;openingFloatMinor:string}){
 if(!money.test(input.openingFloatMinor))fail("INVALID_OPENING_FLOAT",400);
 return withTenantTransaction(tenantId,async tx=>{
  const drawer=await sequelize.query<any>(`SELECT d.id,s.currency_code FROM cash.drawers d
   JOIN store.stores s ON s.id=d.store_id AND s.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.id=:drawerId AND d.store_id=:storeId AND d.status='active'`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!drawer.length)fail("ACTIVE_DRAWER_NOT_FOUND",404);
  if(String(drawer[0].currency_code).toUpperCase()!==input.currencyCode.toUpperCase())fail("SHIFT_CURRENCY_MUST_MATCH_STORE",400);
  const terminal=await sequelize.query<any>(`SELECT id FROM pos.terminals WHERE tenant_id=:tenantId AND id=:terminalId AND store_id=:storeId AND status='active'`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!terminal.length)fail("ACTIVE_TERMINAL_NOT_FOUND",404);
  const active=await sequelize.query<any>(`SELECT id FROM cash.shifts WHERE tenant_id=:tenantId AND status='open' AND (drawer_id=:drawerId OR terminal_id=:terminalId)`,
   {replacements:{tenantId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(active.length)fail("DRAWER_OR_TERMINAL_ALREADY_HAS_OPEN_SHIFT");
  const rows=await sequelize.query<any>(`INSERT INTO cash.shifts(tenant_id,store_id,drawer_id,terminal_id,cashier_user_id,currency_code,opening_float_minor)
   VALUES(:tenantId,:storeId,:drawerId,:terminalId,:actorId,:currency,:float) RETURNING id,status,opened_at`,
   {replacements:{tenantId,storeId:input.storeId,drawerId:input.drawerId,terminalId:input.terminalId,actorId,currency:input.currencyCode.toUpperCase(),float:input.openingFloatMinor},type:QueryTypes.SELECT,transaction:tx});
  const shift=rows[0];
  if(BigInt(input.openingFloatMinor)>0n)await sequelize.query(`INSERT INTO cash.movements(tenant_id,shift_id,movement_type,amount_minor,signed_amount_minor,reason_code,reason,idempotency_key,actor_user_id)
   VALUES(:tenantId,:shiftId,'opening_float',:amount,:amount,'OPENING_FLOAT','Opening float',:key,:actorId)`,
   {replacements:{tenantId,shiftId:shift.id,amount:input.openingFloatMinor,key:`shift-open:${shift.id}`,actorId},transaction:tx});
  return {...shift,openingFloatMinor:input.openingFloatMinor};
 });
}
export async function recordCashMovement(tenantId:string,actorId:string,input:{shiftId:string;type:"cash_in"|"cash_out"|"safe_drop";amountMinor:string;reasonCode:string;reason:string;idempotencyKey:string}){
 if(!money.test(input.amountMinor)||BigInt(input.amountMinor)<=0n||input.reason.trim().length<3)fail("INVALID_CASH_MOVEMENT",400);
 const requestFingerprint=sha256(JSON.stringify({shiftId:input.shiftId,type:input.type,amountMinor:input.amountMinor,reasonCode:input.reasonCode,reason:input.reason,actorId}));
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:k,0))",{replacements:{k:`${tenantId}:cash:${input.idempotencyKey}`},transaction:tx});
  const old=await sequelize.query<any>(`SELECT id,movement_type,amount_minor::text,request_fingerprint FROM cash.movements WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(old.length){if(old[0].request_fingerprint!==requestFingerprint)fail("CASH_MOVEMENT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST");
   const {request_fingerprint,...result}=old[0];
   const drop=input.type==="safe_drop"?await sequelize.query<any>(`SELECT id FROM cash.safe_custody_drops WHERE tenant_id=:tenantId AND movement_id=:movementId`,{replacements:{tenantId,movementId:old[0].id},type:QueryTypes.SELECT,transaction:tx}):[];
   return {...result,safeDropId:drop[0]?.id??null,replayed:true};}
  const shifts=await sequelize.query<any>(`SELECT id FROM cash.shifts WHERE tenant_id=:tenantId AND id=:shiftId AND status='open' AND cashier_user_id=:actorId FOR UPDATE`,
   {replacements:{tenantId,shiftId:input.shiftId,actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!shifts.length)fail("OPEN_CASHIER_SHIFT_NOT_FOUND",404);
  const negative=input.type!=="cash_in";
  if(negative){
   const balance=await sequelize.query<any>(`SELECT
    (COALESCE((SELECT sum(t.amount_minor) FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
      WHERE t.tenant_id=s.tenant_id AND t.cash_shift_id=s.id AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'),0)
     +COALESCE((SELECT sum(m.signed_amount_minor) FROM cash.movements m WHERE m.tenant_id=s.tenant_id AND m.shift_id=s.id),0))::text available
    FROM cash.shifts s WHERE s.tenant_id=:tenantId AND s.id=:shiftId`,
    {replacements:{tenantId,shiftId:input.shiftId},type:QueryTypes.SELECT,transaction:tx});
   if(BigInt(balance[0].available)<BigInt(input.amountMinor))fail("CASH_DRAWER_INSUFFICIENT_BALANCE");
  }
  const rows=await sequelize.query<any>(`INSERT INTO cash.movements(tenant_id,shift_id,movement_type,amount_minor,signed_amount_minor,reason_code,reason,idempotency_key,actor_user_id,request_fingerprint)
   VALUES(:tenantId,:shiftId,:type,:amount,:signed,:reasonCode,:reason,:key,:actorId,:fingerprint) RETURNING id,movement_type,amount_minor::text`,
   {replacements:{tenantId,shiftId:input.shiftId,type:input.type,amount:input.amountMinor,signed:negative?`-${input.amountMinor}`:input.amountMinor,reasonCode:input.reasonCode,reason:input.reason,key:input.idempotencyKey,actorId,fingerprint:requestFingerprint},type:QueryTypes.SELECT,transaction:tx});
  let safeDropId:string|null=null;
  if(input.type==="safe_drop"){
   const drops=await sequelize.query<any>(`INSERT INTO cash.safe_custody_drops(tenant_id,shift_id,movement_id,amount_minor,currency_code,dropped_by,reason,idempotency_key,request_fingerprint)
    SELECT :tenantId,s.id,:movementId,:amount,s.currency_code,:actorId,:reason,:key,:fingerprint FROM cash.shifts s
    WHERE s.tenant_id=:tenantId AND s.id=:shiftId RETURNING id,status`,
    {replacements:{tenantId,shiftId:input.shiftId,movementId:rows[0].id,amount:input.amountMinor,actorId,reason:input.reason,key:input.idempotencyKey,fingerprint:requestFingerprint},type:QueryTypes.SELECT,transaction:tx});
   if(!drops.length)fail("SAFE_DROP_SHIFT_NOT_FOUND",404);safeDropId=drops[0].id;
  }
  return {...rows[0],safeDropId,replayed:false};
 });
}
export async function closeShift(tenantId:string,actorId:string,input:{shiftId:string;countedCashMinor:string;closingNote?:string|null;supervisorId?:string|null;approvalReason?:string|null;blindClose?:boolean}){
 if(!money.test(input.countedCashMinor))fail("INVALID_CASH_COUNT",400);
 return withTenantTransaction(tenantId,async tx=>{
  const shifts=await sequelize.query<any>(`SELECT * FROM cash.shifts WHERE tenant_id=:tenantId AND id=:shiftId AND status='open' FOR UPDATE`,
   {replacements:{tenantId,shiftId:input.shiftId},type:QueryTypes.SELECT,transaction:tx});
  const shift=shifts[0];if(!shift)fail("OPEN_SHIFT_NOT_FOUND",404);
  const isOwner=shift.cashier_user_id===actorId;
  const permission=await sequelize.query<any>(`SELECT EXISTS(
    SELECT 1 FROM tenant.tenant_roles tr JOIN identity.roles r ON r.id=tr.role_id
    JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
    WHERE tr.tenant_id=:tenantId AND tr.user_id=:actorId AND p.code='cash.variance.approve') allowed`,
    {replacements:{tenantId,actorId},type:QueryTypes.SELECT,transaction:tx});
  const isSupervisor=Boolean(permission[0]?.allowed);
  if(!isOwner&&!isSupervisor)fail("SHIFT_OWNER_OR_SUPERVISOR_REQUIRED",403);
  const pendingRefunds=await sequelize.query<any>(`SELECT count(*)::int n FROM billing.refund_intents
   WHERE tenant_id=:tenantId AND cash_shift_id=:shiftId AND method='cash' AND status='pending'`,
   {replacements:{tenantId,shiftId:input.shiftId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(pendingRefunds[0].n)>0)fail("PENDING_CASH_REFUNDS_MUST_BE_RESOLVED_BEFORE_CLOSE");
  const denomination=await sequelize.query<any>(`SELECT count(*)::int lines,COALESCE(sum(line_total_minor),0)::text total,
    COALESCE(jsonb_agg(jsonb_build_object('denominationMinor',denomination_minor::text,'unitCount',unit_count,
      'lineTotalMinor',line_total_minor::text) ORDER BY denomination_minor DESC),'[]'::jsonb) snapshot,
    count(DISTINCT counted_by)::int counters, min(counted_by::text) counted_by
   FROM cash.shift_denomination_counts WHERE tenant_id=:tenantId AND shift_id=:shiftId`,
   {replacements:{tenantId,shiftId:input.shiftId},type:QueryTypes.SELECT,transaction:tx});
  if(input.blindClose&&Number(denomination[0].lines)===0)fail("BLIND_CLOSE_REQUIRES_DENOMINATION_BREAKDOWN",400);
  if(Number(denomination[0].lines)>0&&BigInt(denomination[0].total)!==BigInt(input.countedCashMinor))
   fail("DENOMINATION_TOTAL_MUST_MATCH_CASH_CLOSURE_COUNT",400);
  if(Number(denomination[0].counters)>1)fail("DENOMINATION_COUNT_MUST_HAVE_SINGLE_CASHIER_OWNER",409);
  if(Number(denomination[0].lines)>0&&denomination[0].counted_by!==shift.cashier_user_id)fail("DENOMINATION_COUNT_MUST_BE_ENTERED_BY_SHIFT_OWNER",403);
  const totals=await sequelize.query<any>(`SELECT
    COALESCE((SELECT sum(t.amount_minor) FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
      WHERE t.tenant_id=:tenantId AND t.cash_shift_id=:shiftId AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'),0)::text cash_sales,
    COALESCE((SELECT sum(m.signed_amount_minor) FROM cash.movements m WHERE m.tenant_id=:tenantId AND m.shift_id=:shiftId),0)::text movement_total,
    COALESCE((SELECT sum(r.amount_minor) FROM billing.refund_intents r WHERE r.tenant_id=:tenantId AND r.cash_shift_id=:shiftId AND r.method='cash' AND r.status='confirmed'),0)::text cash_refunds`,
   {replacements:{tenantId,shiftId:input.shiftId},type:QueryTypes.SELECT,transaction:tx});
  // The movement ledger already includes opening float and confirmed cash refunds.
  const expected=BigInt(totals[0].cash_sales)+BigInt(totals[0].movement_total);
  const counted=BigInt(input.countedCashMinor),variance=counted-expected;let approvalId:null|string=null;
  if(variance!==0n){
   if(!isSupervisor||input.supervisorId!==actorId||!input.approvalReason||input.approvalReason.trim().length<5)fail("CASH_VARIANCE_REQUIRES_SUPERVISOR_APPROVAL");
   const approval=await sequelize.query<any>(`INSERT INTO cash.closure_approvals(tenant_id,shift_id,requested_by,approved_by,variance_minor,reason)
    VALUES(:tenantId,:shiftId,:actorId,:supervisorId,:variance,:reason) RETURNING id`,
    {replacements:{tenantId,shiftId:input.shiftId,actorId,supervisorId:input.supervisorId,variance:variance.toString(),reason:input.approvalReason},type:QueryTypes.SELECT,transaction:tx});
   approvalId=approval[0].id;
  }
  const result=await sequelize.query<any>(`UPDATE cash.shifts SET status='closed',closed_at=now(),expected_cash_minor=:expected,
    counted_cash_minor=:counted,variance_minor=:variance,closing_note=:note,closed_by=:actorId,supervisor_approval_id=:approval
    WHERE tenant_id=:tenantId AND id=:shiftId AND status='open' RETURNING id,status,expected_cash_minor::text,counted_cash_minor::text,variance_minor::text,closed_at`,
   {replacements:{tenantId,shiftId:input.shiftId,expected:expected.toString(),counted:counted.toString(),variance:variance.toString(),note:input.closingNote??null,actorId,approval:approvalId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO cash.shift_closure_evidence(tenant_id,shift_id,closed_by,blind_close,
    counted_cash_minor,expected_cash_minor,variance_minor,denomination_snapshot,denomination_total_minor,closing_note,supervisor_approval_id)
   VALUES(:tenantId,:shiftId,:actorId,:blindClose,:counted,:expected,:variance,CAST(:snapshot AS jsonb),:denominationTotal,:note,:approval)`,
   {replacements:{tenantId,shiftId:input.shiftId,actorId,blindClose:Boolean(input.blindClose),counted:counted.toString(),expected:expected.toString(),
    variance:variance.toString(),snapshot:JSON.stringify(denomination[0].snapshot??[]),denominationTotal:denomination[0].total,note:input.closingNote??null,approval:approvalId},transaction:tx});
  return {...result[0],blindClose:Boolean(input.blindClose),denominationLines:Number(denomination[0].lines)};
 });
}
export async function getShiftReport(tenantId:string,shiftId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.status,s.currency_code,s.opening_float_minor::text,s.opened_at,s.closed_at,
    s.expected_cash_minor::text,s.counted_cash_minor::text,s.variance_minor::text,
    COALESCE((SELECT sum(t.amount_minor) FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
     WHERE t.tenant_id=s.tenant_id AND t.cash_shift_id=s.id AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'),0)::text cash_sales_minor,
    COALESCE((SELECT sum(r.amount_minor) FROM billing.refund_intents r WHERE r.tenant_id=s.tenant_id AND r.cash_shift_id=s.id AND r.method='cash' AND r.status='confirmed'),0)::text cash_refunds_minor,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('type',m.movement_type,'amountMinor',m.amount_minor::text,'reason',m.reason,'createdAt',m.created_at) ORDER BY m.created_at)
     FROM cash.movements m WHERE m.tenant_id=s.tenant_id AND m.shift_id=s.id),'[]'::jsonb) movements,
    (SELECT jsonb_build_object('blindClose',e.blind_close,'closedBy',e.closed_by,'denominationSnapshot',e.denomination_snapshot,
      'denominationTotalMinor',e.denomination_total_minor::text,'capturedAt',e.created_at)
     FROM cash.shift_closure_evidence e WHERE e.tenant_id=s.tenant_id AND e.shift_id=s.id) closure_evidence
   FROM cash.shifts s WHERE s.tenant_id=:tenantId AND s.id=:shiftId`,
   {replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("CASH_SHIFT_NOT_FOUND",404);return rows[0];
 });
}

export async function getActiveShift(tenantId:string,actorId:string,terminalId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.store_id,s.drawer_id,s.terminal_id,s.status,s.currency_code,
    s.opening_float_minor::text,s.opened_at,d.code drawer_code,d.name drawer_name
   FROM cash.shifts s JOIN cash.drawers d ON d.id=s.drawer_id AND d.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.terminal_id=:terminalId AND s.cashier_user_id=:actorId AND s.status='open'`,
   {replacements:{tenantId,terminalId,actorId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??null;
 });
}
export async function listDrawers(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,code,name,status FROM cash.drawers
  WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY code`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function matchCashMovementToJournal(tenantId:string,userId:string,movementId:string,input:{journalEntryId:string;reason:string}){
 if(input.reason.trim().length<5||input.reason.trim().length>500)fail("CASH_GL_MATCH_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const movements=await sequelize.query<any>(`SELECT m.id,m.shift_id,m.movement_type,m.amount_minor::text,m.signed_amount_minor::text,s.currency_code,s.opened_at,s.closed_at
   FROM cash.movements m JOIN cash.shifts s ON s.id=m.shift_id AND s.tenant_id=m.tenant_id
   WHERE m.tenant_id=:tenantId AND m.id=:movementId FOR UPDATE OF m,s`,
   {replacements:{tenantId,movementId},type:QueryTypes.SELECT,transaction:tx});
  if(!movements.length)fail("CASH_MOVEMENT_NOT_FOUND",404);
  const movement=movements[0];
  const prior=await sequelize.query<any>(`SELECT movement_id,journal_entry_id AS "journalEntryId",matched_by AS "matchedBy",created_at AS "matchedAt"
   FROM cash.movement_gl_matches WHERE tenant_id=:tenantId AND movement_id=:movementId`,
   {replacements:{tenantId,movementId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].journalEntryId===input.journalEntryId)return {...prior[0],replayed:true};fail("CASH_MOVEMENT_ALREADY_MATCHED",409);}
  const journalRows=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status,entry_date::text AS "entryDate",currency_code AS "currencyCode"
   FROM finance.journal_entries WHERE tenant_id=:tenantId AND id=:journalEntryId FOR SHARE`,
   {replacements:{tenantId,journalEntryId:input.journalEntryId},type:QueryTypes.SELECT,transaction:tx});
  if(!journalRows.length||journalRows[0].status!=="posted")fail("POSTED_CASH_GL_JOURNAL_REQUIRED",409);
  const cashLines=await sequelize.query<any>(`SELECT count(l.id)::int AS "cashLineCount",
   COALESCE(sum(l.debit_minor),0)::text AS "cashDebitMinor",COALESCE(sum(l.credit_minor),0)::text AS "cashCreditMinor"
   FROM finance.journal_lines l JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id AND a.code='1000'
   WHERE l.tenant_id=:tenantId AND l.journal_entry_id=:journalEntryId`,
   {replacements:{tenantId,journalEntryId:input.journalEntryId},type:QueryTypes.SELECT,transaction:tx});
  const j={...journalRows[0],...cashLines[0]};
  if(String(j.currencyCode).trim()!==String(movement.currency_code).trim())fail("CASH_GL_MATCH_CURRENCY_MISMATCH",409);
  if(Number(j.cashLineCount)!==1)fail("CASH_GL_JOURNAL_MUST_HAVE_ONE_CASH_ON_HAND_LINE",409);
  const signed=BigInt(movement.signed_amount_minor),debit=BigInt(j.cashDebitMinor),credit=BigInt(j.cashCreditMinor);
  if(signed>0n?(debit!==BigInt(movement.amount_minor)||credit!==0n):(credit!==BigInt(movement.amount_minor)||debit!==0n))fail("CASH_GL_JOURNAL_AMOUNT_OR_DIRECTION_MISMATCH",409);
  const date=String(j.entryDate).slice(0,10),opened=new Date(movement.opened_at).toISOString().slice(0,10),closed=movement.closed_at?new Date(movement.closed_at).toISOString().slice(0,10):new Date().toISOString().slice(0,10);
  if(date<opened||date>closed)fail("CASH_GL_JOURNAL_OUTSIDE_SHIFT_DATE",409);
  const inserted=await sequelize.query<any>(`INSERT INTO cash.movement_gl_matches(tenant_id,movement_id,journal_entry_id,matched_by,reason)
   VALUES(:tenantId,:movementId,:journalEntryId,:userId,:reason)
   RETURNING movement_id,journal_entry_id AS "journalEntryId",matched_by AS "matchedBy",created_at AS "matchedAt"`,
   {replacements:{tenantId,movementId,journalEntryId:input.journalEntryId,userId,reason:input.reason.trim()},type:QueryTypes.SELECT,transaction:tx});
  return {...inserted[0],journalNumber:j.journalNumber,replayed:false};
 });
}
export async function getCashShiftGlReconciliation(tenantId:string,shiftId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const shifts=await sequelize.query<any>(`SELECT id,status,currency_code AS "currencyCode",opening_float_minor::text AS "openingFloatMinor",
   expected_cash_minor::text AS "expectedCashMinor",counted_cash_minor::text AS "countedCashMinor",variance_minor::text AS "varianceMinor"
   FROM cash.shifts WHERE tenant_id=:tenantId AND id=:shiftId`,
   {replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  if(!shifts.length)fail("CASH_SHIFT_NOT_FOUND",404);
  const items=await sequelize.query<any>(`SELECT m.id AS "movementId",m.movement_type AS "movementType",m.amount_minor::text AS "amountMinor",
   m.signed_amount_minor::text AS "signedAmountMinor",m.reason_code AS "reasonCode",m.reason,m.created_at AS "createdAt",
   g.journal_entry_id AS "journalEntryId",j.journal_number AS "journalNumber",j.entry_date AS "journalDate",
   g.matched_by AS "matchedBy",g.reason AS "matchReason",g.created_at AS "matchedAt",
   CASE WHEN g.movement_id IS NULL THEN 'unmatched' ELSE 'matched' END AS "reconciliationStatus"
   FROM cash.movements m LEFT JOIN cash.movement_gl_matches g ON g.tenant_id=m.tenant_id AND g.movement_id=m.id
   LEFT JOIN finance.journal_entries j ON j.id=g.journal_entry_id AND j.tenant_id=g.tenant_id
   WHERE m.tenant_id=:tenantId AND m.shift_id=:shiftId ORDER BY m.created_at,m.id`,
   {replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  const totals=items.reduce((acc:any,item:any)=>{const amount=BigInt(item.signedAmountMinor);acc.count++;acc.signedMovementMinor=(BigInt(acc.signedMovementMinor)+amount).toString();if(item.reconciliationStatus==="matched"){acc.matchedCount++;acc.matchedSignedMinor=(BigInt(acc.matchedSignedMinor)+amount).toString();}else{acc.unmatchedCount++;acc.unmatchedSignedMinor=(BigInt(acc.unmatchedSignedMinor)+amount).toString();}return acc;},{count:0,matchedCount:0,unmatchedCount:0,signedMovementMinor:"0",matchedSignedMinor:"0",unmatchedSignedMinor:"0"});
  const posCashSales=await sequelize.query<any>(`WITH cash_bills AS(
   SELECT b.id,sum(t.amount_minor)::numeric AS amount_minor
   FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
   WHERE t.tenant_id=:tenantId AND t.cash_shift_id=:shiftId AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'
   GROUP BY b.id
  ), linked AS(
   SELECT b.id,b.amount_minor,j.id AS journal_id,j.status,
    COALESCE(gl.line_count,0)::int AS line_count,COALESCE(gl.debit_minor,0)::numeric AS debit_minor
   FROM cash_bills b LEFT JOIN finance.journal_entries j ON j.tenant_id=:tenantId AND j.source_type='pos_bill' AND j.source_id=b.id::text
   LEFT JOIN LATERAL(SELECT count(l.id) AS line_count,sum(l.debit_minor) AS debit_minor
    FROM finance.journal_lines l JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id AND a.code='1000'
    WHERE l.tenant_id=:tenantId AND l.journal_entry_id=j.id) gl ON true
  )
  SELECT count(*)::int AS "sourceCount",COALESCE(sum(amount_minor),0)::text AS "sourceAmountMinor",
   count(*) FILTER(WHERE status='posted')::int AS "postedJournalCount",
   count(*) FILTER(WHERE status='posted' AND line_count=1 AND debit_minor=amount_minor)::int AS "matchedCount",
   count(*) FILTER(WHERE journal_id IS NULL OR status<>'posted')::int AS "missingJournalCount",
   count(*) FILTER(WHERE status='posted' AND (line_count<>1 OR debit_minor<>amount_minor))::int AS "amountMismatchCount",
   COALESCE(sum(debit_minor) FILTER(WHERE status='posted'),0)::text AS "glCashDebitMinor"
  FROM linked`,{replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  const posCashRefunds=await sequelize.query<any>(`WITH cash_refunds AS(
   SELECT r.id,r.amount_minor::numeric AS amount_minor
   FROM billing.refund_intents r WHERE r.tenant_id=:tenantId AND r.cash_shift_id=:shiftId AND r.method='cash' AND r.status='confirmed'
  ), linked AS(
   SELECT r.id,r.amount_minor,j.id AS journal_id,j.status,
    COALESCE(gl.line_count,0)::int AS line_count,COALESCE(gl.credit_minor,0)::numeric AS credit_minor
   FROM cash_refunds r LEFT JOIN finance.journal_entries j ON j.tenant_id=:tenantId AND j.source_type='pos_refund' AND j.source_id=r.id::text
   LEFT JOIN LATERAL(SELECT count(l.id) AS line_count,sum(l.credit_minor) AS credit_minor
    FROM finance.journal_lines l JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id AND a.code='1000'
    WHERE l.tenant_id=:tenantId AND l.journal_entry_id=j.id) gl ON true
  )
  SELECT count(*)::int AS "sourceCount",COALESCE(sum(amount_minor),0)::text AS "sourceAmountMinor",
   count(*) FILTER(WHERE status='posted')::int AS "postedJournalCount",
   count(*) FILTER(WHERE status='posted' AND line_count=1 AND credit_minor=amount_minor)::int AS "matchedCount",
   count(*) FILTER(WHERE journal_id IS NULL OR status<>'posted')::int AS "missingJournalCount",
   count(*) FILTER(WHERE status='posted' AND (line_count<>1 OR credit_minor<>amount_minor))::int AS "amountMismatchCount",
   COALESCE(sum(credit_minor) FILTER(WHERE status='posted'),0)::text AS "glCashCreditMinor"
  FROM linked`,{replacements:{tenantId,shiftId},type:QueryTypes.SELECT,transaction:tx});
  return {...shifts[0],totals,items,posCashSales:posCashSales[0],posCashRefunds:posCashRefunds[0]};
 });
}
