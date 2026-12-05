import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createJournalInTransaction} from "./service.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type EventType="reserve"|"won_release"|"lost_writeoff";
const posting=(type:EventType)=>type==="reserve"?{debit:"1110",credit:"1020",description:"Reserve PSP chargeback receivable"}:type==="won_release"?{debit:"1020",credit:"1110",description:"Release won PSP chargeback reserve"}:{debit:"5800",credit:"1110",description:"Recognize lost PSP chargeback expense"};
export async function enqueueCommerceChargebackPostings(tx:any,tenantId:string,disputeId:string,status:string){
 const rows=await sequelize.query<any>('SELECT amount_minor::text AS amount_minor,currency_code FROM commerce.order_disputes WHERE tenant_id=:tenantId AND id=:disputeId FOR SHARE',{replacements:{tenantId,disputeId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)fail("ORDER_DISPUTE_NOT_FOUND",404);const d=rows[0];
 await sequelize.query("INSERT INTO finance.chargeback_posting_outbox(tenant_id,dispute_id,event_type,amount_minor,currency_code) VALUES(:tenantId,:disputeId,'reserve',:amount,:currency) ON CONFLICT(tenant_id,dispute_id,event_type) DO NOTHING",{replacements:{tenantId,disputeId,amount:d.amount_minor,currency:String(d.currency_code).trim().toUpperCase()},transaction:tx});
 if(status==="won"||status==="lost"){
  const eventType=status==="won"?"won_release":"lost_writeoff",opposite=status==="won"?"lost_writeoff":"won_release";
  const conflicts=await sequelize.query<any>('SELECT id FROM finance.chargeback_posting_outbox WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND event_type=:opposite',{replacements:{tenantId,disputeId,opposite},type:QueryTypes.SELECT,transaction:tx});
  if(conflicts.length)fail("CHARGEBACK_TERMINAL_FINANCIAL_OUTCOME_CONFLICT");
  await sequelize.query("INSERT INTO finance.chargeback_posting_outbox(tenant_id,dispute_id,event_type,amount_minor,currency_code) VALUES(:tenantId,:disputeId,:eventType,:amount,:currency) ON CONFLICT(tenant_id,dispute_id,event_type) DO NOTHING",{replacements:{tenantId,disputeId,eventType,amount:d.amount_minor,currency:String(d.currency_code).trim().toUpperCase()},transaction:tx});
 }
}
export async function processCommerceChargebackPostingOutbox(tenantId:string,limit=100){
 const ids=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM finance.chargeback_posting_outbox
  WHERE tenant_id=:tenantId AND ((status='pending' AND (next_attempt_at IS NULL OR next_attempt_at<=now()))
   OR (status='processing' AND lease_expires_at<=now()))
  ORDER BY CASE event_type WHEN 'reserve' THEN 0 ELSE 1 END,created_at,id LIMIT :limit`,
  {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
 let posted=0,blocked=0,failed=0,skipped=0;
 for(const item of ids){
  const token=randomUUID();
  const claim=await withTenantTransaction(tenantId,async tx=>{
   const rows=await sequelize.query<any>("SELECT id,status,attempts,next_attempt_at,lease_expires_at FROM finance.chargeback_posting_outbox WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",
    {replacements:{tenantId,id:item.id},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length||rows[0].status==="posted"||rows[0].status==="dead_lettered")return null;
   const row=rows[0],due=row.status==="pending"?(!row.next_attempt_at||new Date(row.next_attempt_at).getTime()<=Date.now()):row.status==="processing"&&(!row.lease_expires_at||new Date(row.lease_expires_at).getTime()<=Date.now());
   if(!due)return null;
   if(Number(row.attempts)>=10){
    await sequelize.query("UPDATE finance.chargeback_posting_outbox SET status='dead_lettered',dead_lettered_at=now(),lease_token=NULL,lease_expires_at=NULL,next_attempt_at=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
     {replacements:{tenantId,id:item.id},transaction:tx});return null;
   }
   const claimed=await sequelize.query<any>(`UPDATE finance.chargeback_posting_outbox
    SET status='processing',attempts=attempts+1,last_attempt_at=now(),next_attempt_at=NULL,
      lease_token=:token,lease_expires_at=now()+interval '2 minutes',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id
      AND ((status='pending' AND (next_attempt_at IS NULL OR next_attempt_at<=now()))
       OR (status='processing' AND lease_expires_at<=now()))
    RETURNING id`,{replacements:{tenantId,id:item.id,token},type:QueryTypes.SELECT,transaction:tx});
   return claimed.length?token:null;
  });
  if(!claim){skipped++;continue;}
  try{
   const result=await withTenantTransaction(tenantId,async tx=>{
    const rows=await sequelize.query<any>(`SELECT o.*,d.store_id,d.provider_dispute_id FROM finance.chargeback_posting_outbox o
     JOIN commerce.order_disputes d ON d.id=o.dispute_id AND d.tenant_id=o.tenant_id
     WHERE o.tenant_id=:tenantId AND o.id=:id AND o.status='processing' AND o.lease_token=:token FOR UPDATE OF o`,
     {replacements:{tenantId,id:item.id,token:claim},type:QueryTypes.SELECT,transaction:tx});
    if(!rows.length)return "skipped";const row=rows[0];
    if(row.event_type!=="reserve"){
     const prior=await sequelize.query<any>("SELECT status FROM finance.chargeback_posting_outbox WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND event_type='reserve'",
      {replacements:{tenantId,disputeId:row.dispute_id},type:QueryTypes.SELECT,transaction:tx});
     if(!prior.length||prior[0].status!=="posted"){
      await sequelize.query(`UPDATE finance.chargeback_posting_outbox SET status='pending',attempts=GREATEST(0,attempts-1),next_attempt_at=now()+interval '30 seconds',
       lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND lease_token=:token`,
       {replacements:{tenantId,id:item.id,token:claim},transaction:tx});return "blocked";
     }
    }
    const cfg=posting(row.event_type as EventType),dates=await sequelize.query<any>("SELECT CURRENT_DATE::text AS date",{type:QueryTypes.SELECT,transaction:tx});
    const journal=await createJournalInTransaction(tx,tenantId,null,{entryDate:dates[0].date,description:"Chargeback "+row.event_type+" - "+row.provider_dispute_id,reference:row.provider_dispute_id,sourceType:"commerce_chargeback",sourceId:row.id,currencyCode:String(row.currency_code).trim().toUpperCase(),post:true,lines:[{accountCode:cfg.debit,storeId:row.store_id,description:cfg.description,debitMinor:String(row.amount_minor),creditMinor:"0"},{accountCode:cfg.credit,storeId:row.store_id,description:cfg.description,debitMinor:"0",creditMinor:String(row.amount_minor)}]});
    await sequelize.query("INSERT INTO finance.chargeback_ledger(tenant_id,outbox_id,dispute_id,event_type,amount_minor,currency_code,debit_account_code,credit_account_code,journal_entry_id) VALUES(:tenantId,:outboxId,:disputeId,:eventType,:amount,:currency,:debit,:credit,:journalId)",
     {replacements:{tenantId,outboxId:row.id,disputeId:row.dispute_id,eventType:row.event_type,amount:row.amount_minor,currency:String(row.currency_code).trim().toUpperCase(),debit:cfg.debit,credit:cfg.credit,journalId:journal.id},transaction:tx});
    await sequelize.query(`UPDATE finance.chargeback_posting_outbox SET status='posted',journal_entry_id=:journalId,posted_at=now(),
     lease_token=NULL,lease_expires_at=NULL,updated_at=now(),last_error=NULL WHERE tenant_id=:tenantId AND id=:id AND lease_token=:token`,
     {replacements:{tenantId,journalId:journal.id,id:row.id,token:claim},transaction:tx});return "posted";
   });
   if(result==="posted")posted++;else if(result==="blocked")blocked++;else skipped++;
  }catch(error){
   failed++;const message=(error instanceof Error?error.message:"CHARGEBACK_POSTING_FAILED").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,240);
   await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE finance.chargeback_posting_outbox
    SET last_error=:error,status=CASE WHEN attempts>=10 THEN 'dead_lettered' ELSE 'pending' END,
      dead_lettered_at=CASE WHEN attempts>=10 THEN now() ELSE NULL END,
      next_attempt_at=CASE WHEN attempts>=10 THEN NULL ELSE now()+(LEAST(3600,30*power(2,LEAST(attempts-1,7)))::int*interval '1 second') END,
      lease_token=NULL,lease_expires_at=NULL,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id AND status='processing' AND lease_token=:token`,
    {replacements:{tenantId,id:item.id,token:claim,error:message},transaction:tx}));
  }
 }
 return {examined:ids.length,posted,blocked,failed,skipped};
}
export async function listCommerceChargebackPostings(tenantId:string,limit=100){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.dispute_id AS "disputeId",d.provider_code AS "providerCode",d.provider_dispute_id AS "providerDisputeId",d.order_id AS "orderId",d.store_id AS "storeId",o.event_type AS "eventType",o.amount_minor::text AS "amountMinor",o.currency_code AS "currencyCode",o.status,o.attempts,o.last_error AS "lastError",o.next_attempt_at AS "nextAttemptAt",o.last_attempt_at AS "lastAttemptAt",o.dead_lettered_at AS "deadLetteredAt",o.lease_expires_at AS "leaseExpiresAt",o.journal_entry_id AS "journalEntryId",o.created_at AS "createdAt",o.posted_at AS "postedAt",
  COALESCE(retry.manual_retry_count,0)::int AS "manualRetryCount",retry.last_manual_retry_at AS "lastManualRetryAt",retry.last_manual_retry_actor AS "lastManualRetryActor",retry.last_manual_retry_reason AS "lastManualRetryReason"
 FROM finance.chargeback_posting_outbox o JOIN commerce.order_disputes d ON d.id=o.dispute_id AND d.tenant_id=o.tenant_id
 LEFT JOIN LATERAL (SELECT count(*)::int AS manual_retry_count,max(e.created_at) AS last_manual_retry_at,
  (array_agg(e.actor_id::text ORDER BY e.created_at DESC))[1] AS last_manual_retry_actor,
  (array_agg(e.reason ORDER BY e.created_at DESC))[1] AS last_manual_retry_reason
  FROM finance.chargeback_posting_retry_events e WHERE e.tenant_id=o.tenant_id AND e.outbox_id=o.id) retry ON true
 WHERE o.tenant_id=:tenantId ORDER BY o.created_at DESC,o.id LIMIT :limit`,
 {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
}
export async function retryCommerceChargebackPosting(tenantId:string,outboxId:string,actorId:string,note:string){
 if(note.trim().length<8)fail("CHARGEBACK_POSTING_RETRY_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,status,dispute_id,attempts FROM finance.chargeback_posting_outbox WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id:outboxId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("CHARGEBACK_POSTING_OUTBOX_NOT_FOUND",404);
  if(rows[0].status!=="dead_lettered")fail("CHARGEBACK_POSTING_NOT_DEAD_LETTERED",409);
  const posted=await sequelize.query<any>("SELECT id FROM finance.chargeback_ledger WHERE tenant_id=:tenantId AND outbox_id=:id",{replacements:{tenantId,id:outboxId},type:QueryTypes.SELECT,transaction:tx});
  if(posted.length)fail("CHARGEBACK_POSTING_ALREADY_HAS_LEDGER",409);
  await sequelize.query("UPDATE finance.chargeback_posting_outbox SET status='pending',attempts=0,last_error=NULL,last_attempt_at=now(),next_attempt_at=now(),dead_lettered_at=NULL,lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='dead_lettered'",{replacements:{tenantId,id:outboxId},transaction:tx});
  const events=await sequelize.query<any>("INSERT INTO finance.chargeback_posting_retry_events(tenant_id,outbox_id,actor_id,previous_attempts,reason) VALUES(:tenantId,:id,:actor,:attempts,:reason) RETURNING id,created_at",{replacements:{tenantId,id:outboxId,actor:actorId,attempts:Number(rows[0].attempts),reason:note.trim()},type:QueryTypes.SELECT,transaction:tx});
  return {id:outboxId,status:"pending",queuedBy:actorId,retryEventId:events[0].id,retryEventAt:events[0].created_at};
 });
}


/** Read-only audit of chargeback outbox-to-ledger posting integrity. */
export async function listCommerceChargebackPostingIntegrity(tenantId:string,limit=100){
 const take=Number.isInteger(limit)?Math.max(1,Math.min(100,limit)):100;
 return withTenantTransaction(tenantId,async tx=>{
 const postingIssues=await sequelize.query<any>(`
 SELECT o.id AS "outboxId",o.dispute_id AS "disputeId",o.event_type AS "eventType",
   o.status AS "outboxStatus",o.amount_minor::text AS "amountMinor",o.currency_code AS "currencyCode",
   cl.id AS "chargebackLedgerId",cl.journal_entry_id AS "journalEntryId",
   je.status AS "journalStatus",je.source_type AS "journalSourceType",je.source_id::text AS "journalSourceId",
   r.status AS "reserveStatus",r.amount_minor::text AS "reserveAmountMinor",r.currency_code AS "reserveCurrencyCode",
   opposite.id AS "oppositeTerminalOutboxId",
   COALESCE(sum(jl.debit_minor) FILTER(WHERE a.code=CASE o.event_type WHEN 'reserve' THEN '1110' WHEN 'won_release' THEN '1020' ELSE '5800' END),0)::text AS "expectedDebitMinor",
   COALESCE(sum(jl.credit_minor) FILTER(WHERE a.code=CASE o.event_type WHEN 'reserve' THEN '1020' ELSE '1110' END),0)::text AS "expectedCreditMinor",
   COALESCE(sum(jl.debit_minor),0)::text AS "totalDebitMinor",
   COALESCE(sum(jl.credit_minor),0)::text AS "totalCreditMinor",
   count(jl.id)::int AS "lineCount",
   ARRAY_REMOVE(ARRAY[
    CASE WHEN o.status='posted' AND cl.id IS NULL THEN 'POSTED_OUTBOX_MISSING_CHARGEBACK_LEDGER' END,
    CASE WHEN o.status='posted' AND cl.id IS NOT NULL AND (je.id IS NULL OR je.status<>'posted' OR je.source_type IS DISTINCT FROM 'commerce_chargeback' OR je.source_id::text IS DISTINCT FROM o.id::text) THEN 'POSTED_OUTBOX_JOURNAL_REFERENCE_INVALID' END,
    CASE WHEN o.status='posted' AND cl.id IS NOT NULL AND (COALESCE(sum(jl.debit_minor) FILTER(WHERE a.code=CASE o.event_type WHEN 'reserve' THEN '1110' WHEN 'won_release' THEN '1020' ELSE '5800' END),0)<>o.amount_minor OR COALESCE(sum(jl.credit_minor) FILTER(WHERE a.code=CASE o.event_type WHEN 'reserve' THEN '1020' ELSE '1110' END),0)<>o.amount_minor OR COALESCE(sum(jl.debit_minor),0)<>COALESCE(sum(jl.credit_minor),0) OR count(jl.id)<>2) THEN 'POSTED_OUTBOX_ACCOUNT_MAPPING_INVALID' END,
    CASE WHEN o.status<>'posted' AND cl.id IS NOT NULL THEN 'UNPOSTED_OUTBOX_HAS_LEDGER_EVIDENCE' END,
    CASE WHEN o.event_type<>'reserve' AND r.id IS NULL THEN 'TERMINAL_POSTING_MISSING_RESERVE' END,
    CASE WHEN o.event_type<>'reserve' AND o.status='posted' AND r.status IS DISTINCT FROM 'posted' THEN 'TERMINAL_POSTED_WITHOUT_RESERVE' END,
    CASE WHEN o.event_type<>'reserve' AND r.id IS NOT NULL AND (r.amount_minor<>o.amount_minor OR upper(trim(r.currency_code))<>upper(trim(o.currency_code))) THEN 'RESERVE_TERMINAL_AMOUNT_CURRENCY_MISMATCH' END,
    CASE WHEN opposite.id IS NOT NULL THEN 'CONFLICTING_TERMINAL_FINANCIAL_OUTCOMES' END
   ],NULL) AS "issueCodes"
 FROM finance.chargeback_posting_outbox o
 LEFT JOIN finance.chargeback_posting_outbox r ON r.tenant_id=o.tenant_id AND r.dispute_id=o.dispute_id AND r.event_type='reserve'
 LEFT JOIN finance.chargeback_posting_outbox opposite ON opposite.tenant_id=o.tenant_id AND opposite.dispute_id=o.dispute_id
   AND opposite.event_type=CASE o.event_type WHEN 'won_release' THEN 'lost_writeoff' WHEN 'lost_writeoff' THEN 'won_release' ELSE NULL END
 LEFT JOIN finance.chargeback_ledger cl ON cl.outbox_id=o.id AND cl.tenant_id=o.tenant_id
 LEFT JOIN finance.journal_entries je ON je.id=cl.journal_entry_id AND je.tenant_id=cl.tenant_id
 LEFT JOIN finance.journal_lines jl ON jl.journal_entry_id=je.id AND jl.tenant_id=je.tenant_id
 LEFT JOIN finance.accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id
 WHERE o.tenant_id=:tenantId
 GROUP BY o.id,cl.id,je.id,r.id,opposite.id
 HAVING (o.status='posted' AND (cl.id IS NULL OR je.id IS NULL OR je.status<>'posted' OR je.source_type IS DISTINCT FROM 'commerce_chargeback' OR je.source_id::text IS DISTINCT FROM o.id::text OR COALESCE(sum(jl.debit_minor) FILTER(WHERE a.code=CASE o.event_type WHEN 'reserve' THEN '1110' WHEN 'won_release' THEN '1020' ELSE '5800' END),0)<>o.amount_minor OR COALESCE(sum(jl.credit_minor) FILTER(WHERE a.code=CASE o.event_type WHEN 'reserve' THEN '1020' ELSE '1110' END),0)<>o.amount_minor OR COALESCE(sum(jl.debit_minor),0)<>COALESCE(sum(jl.credit_minor),0) OR count(jl.id)<>2))
    OR (o.status<>'posted' AND cl.id IS NOT NULL)
    OR (o.event_type<>'reserve' AND r.id IS NULL)
    OR (o.event_type<>'reserve' AND o.status='posted' AND r.status IS DISTINCT FROM 'posted')
    OR (o.event_type<>'reserve' AND r.id IS NOT NULL AND (r.amount_minor<>o.amount_minor OR upper(trim(r.currency_code))<>upper(trim(o.currency_code))))
    OR opposite.id IS NOT NULL
 ORDER BY o.created_at DESC,o.id LIMIT :take`,
 {replacements:{tenantId,take},type:QueryTypes.SELECT,transaction:tx});
 const disputeIssues=await sequelize.query<any>(`
 SELECT NULL::uuid AS "outboxId",d.id AS "disputeId",NULL::text AS "eventType",NULL::text AS "outboxStatus",
 d.amount_minor::text AS "amountMinor",d.currency_code AS "currencyCode",
 NULL::uuid AS "chargebackLedgerId",NULL::uuid AS "journalEntryId",NULL::text AS "journalStatus",
 NULL::text AS "journalSourceType",NULL::text AS "journalSourceId",
 r.status AS "reserveStatus",r.amount_minor::text AS "reserveAmountMinor",r.currency_code AS "reserveCurrencyCode",
 NULL::uuid AS "oppositeTerminalOutboxId",NULL::text AS "expectedDebitMinor",NULL::text AS "expectedCreditMinor",
 NULL::text AS "totalDebitMinor",NULL::text AS "totalCreditMinor",0::int AS "lineCount",
 ARRAY_REMOVE(ARRAY[
 CASE WHEN d.status='won' AND w.id IS NULL THEN 'DISPUTE_WON_MISSING_RELEASE_POSTING' END,
 CASE WHEN d.status='lost' AND l.id IS NULL THEN 'DISPUTE_LOST_MISSING_WRITEOFF_POSTING' END,
 CASE WHEN d.status='won' AND w.id IS NOT NULL AND w.status<>'posted' THEN 'DISPUTE_WON_RELEASE_NOT_POSTED' END,
 CASE WHEN d.status='lost' AND l.id IS NOT NULL AND l.status<>'posted' THEN 'DISPUTE_LOST_WRITEOFF_NOT_POSTED' END,
 CASE WHEN d.status NOT IN ('won','lost') AND (w.id IS NOT NULL OR l.id IS NOT NULL) THEN 'NONTERMINAL_DISPUTE_HAS_TERMINAL_POSTING' END,
 CASE WHEN d.status='won' AND l.id IS NOT NULL THEN 'DISPUTE_OUTCOME_CONFLICTS_WITH_WRITE_OFF' END,
 CASE WHEN d.status='lost' AND w.id IS NOT NULL THEN 'DISPUTE_OUTCOME_CONFLICTS_WITH_RELEASE' END
 ],NULL) AS "issueCodes"
 FROM commerce.order_disputes d
 LEFT JOIN finance.chargeback_posting_outbox r ON r.tenant_id=d.tenant_id AND r.dispute_id=d.id AND r.event_type='reserve'
 LEFT JOIN finance.chargeback_posting_outbox w ON w.tenant_id=d.tenant_id AND w.dispute_id=d.id AND w.event_type='won_release'
 LEFT JOIN finance.chargeback_posting_outbox l ON l.tenant_id=d.tenant_id AND l.dispute_id=d.id AND l.event_type='lost_writeoff'
 WHERE d.tenant_id=:tenantId AND (
 (d.status='won' AND (w.id IS NULL OR w.status<>'posted'))
 OR (d.status='lost' AND (l.id IS NULL OR l.status<>'posted'))
 OR (d.status NOT IN ('won','lost') AND (w.id IS NOT NULL OR l.id IS NOT NULL))
 OR (d.status='won' AND l.id IS NOT NULL) OR (d.status='lost' AND w.id IS NOT NULL))
 ORDER BY d.updated_at DESC,d.id LIMIT :take
 `,{replacements:{tenantId,take},type:QueryTypes.SELECT,transaction:tx});
 return [...postingIssues,...disputeIssues].slice(0,take);
 });
}
