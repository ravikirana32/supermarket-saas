import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { reconcileProviderStatementBatch } from "../finance/service.js";

export type ProviderSettlementEntry = {
  lineNumber:number; providerReference:string; direction:"credit"|"debit";
  amountMinor:string; currencyCode:string; occurredAt?:string|null; description?:string|null;
};
export type SettlementMatchStatus="matched"|"amount_mismatch"|"currency_mismatch"|"unmatched"|"ambiguous";
export function classifySettlementMatch(entry:ProviderSettlementEntry,candidates:Array<{ownerType:"payment"|"refund";ownerId:string;amountMinor:string;currencyCode:string}>){
  const expected=entry.direction==="credit"?"payment":"refund";
  const eligible=candidates.filter(x=>x.ownerType===expected);
  if(candidates.length===0)return {status:"unmatched" as const,ownerType:null,ownerId:null};
  if(eligible.length===0)return {status:"ambiguous" as const,ownerType:null,ownerId:null};
  if(eligible.length!==1)return {status:"ambiguous" as const,ownerType:null,ownerId:null};
  const c=eligible[0];
  if(c.currencyCode.trim().toUpperCase()!==entry.currencyCode.trim().toUpperCase())return {status:"currency_mismatch" as const,ownerType:c.ownerType,ownerId:c.ownerId};
  if(BigInt(c.amountMinor)!==BigInt(entry.amountMinor))return {status:"amount_mismatch" as const,ownerType:c.ownerType,ownerId:c.ownerId};
  return {status:"matched" as const,ownerType:c.ownerType,ownerId:c.ownerId};
}


export function calculateProviderSettlementTotals(entries:ProviderSettlementEntry[],feeMinor:string,feeTaxMinor:string){
  if(!entries.length)throw new Error("SETTLEMENT_REQUIRES_MATCHED_ENTRIES");
  const currencies=new Set(entries.map(x=>x.currencyCode.trim().toUpperCase()));
  if(currencies.size!==1)throw new Error("SETTLEMENT_CURRENCY_MISMATCH");
  let gross=0n,refunds=0n;
  for(const e of entries){
    const amount=BigInt(e.amountMinor);
    if(amount<=0n)throw new Error("INVALID_SETTLEMENT_ENTRY_AMOUNT");
    if(e.direction==="credit")gross+=amount;else refunds+=amount;
  }
  const fee=BigInt(feeMinor),feeTax=BigInt(feeTaxMinor);
  if(fee<0n||feeTax<0n||refunds>gross)throw new Error("INVALID_SETTLEMENT_DEDUCTIONS");
  const net=gross-refunds-fee-feeTax;
  if(net<=0n)throw new Error("SETTLEMENT_NET_MUST_BE_POSITIVE");
  return {currencyCode:[...currencies][0]!,grossMinor:gross.toString(),refundMinor:refunds.toString(),
    feeMinor:fee.toString(),feeTaxMinor:feeTax.toString(),netMinor:net.toString()};
}

export async function reconcileProviderSettlementStatement(tenantId:string,actorId:string,batchId:string,input:{
 settlementDate:string;bankAccountCode:string;bankDepositReference:string;reportedNetPayoutMinor:string;
 bankDepositAmountMinor:string;feeMinor:string;feeTaxMinor:string;
}){
 return reconcileProviderStatementBatch(tenantId,actorId,batchId,input);
}

export async function resolveProviderSettlementEntry(tenantId:string,actorId:string,batchId:string,lineNumber:number,input:{
 ownerType:"payment"|"refund";ownerId:string;note:string;evidenceReference:string;
}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:provider-statement-line:${batchId}:${lineNumber}`},transaction:tx});
  const rows=await sequelize.query<any>(`SELECT e.id,e.direction,e.amount_minor::text amount_minor,e.currency_code,e.match_status,b.provider_code,b.reconciliation_status
   FROM billing.provider_settlement_entries e JOIN billing.provider_settlement_batches b
    ON b.id=e.batch_id AND b.tenant_id=e.tenant_id
   WHERE e.tenant_id=:tenantId AND e.batch_id=:batchId AND e.line_number=:line FOR UPDATE OF e,b`,
   {replacements:{tenantId,batchId,line:lineNumber},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("PROVIDER_STATEMENT_LINE_NOT_FOUND"),{statusCode:404});
  const e=rows[0];if(e.reconciliation_status==="reconciled")throw Object.assign(new Error("PROVIDER_STATEMENT_ALREADY_RECONCILED"),{statusCode:409});
  if(e.match_status==="matched"||e.match_status==="amount_mismatch"||e.match_status==="currency_mismatch")
   throw Object.assign(new Error("ONLY_UNMATCHED_OR_AMBIGUOUS_LINES_CAN_BE_RESOLVED"),{statusCode:409});
  const expected=e.direction==="credit"?"payment":"refund";
  if(input.ownerType!==expected)throw Object.assign(new Error("STATEMENT_DIRECTION_OWNER_TYPE_MISMATCH"),{statusCode:409});
  const sourceRows=input.ownerType==="payment"?await sequelize.query<any>(`SELECT id,provider_code,amount_minor,currency_code,status,method
   FROM billing.tenders WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,{replacements:{tenantId,id:input.ownerId},type:QueryTypes.SELECT,transaction:tx}):
   await sequelize.query<any>(`SELECT id,provider_code,amount_minor,currency_code,status
   FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,{replacements:{tenantId,id:input.ownerId},type:QueryTypes.SELECT,transaction:tx});
  const source=sourceRows[0];if(!source||source.status!=="confirmed"||(input.ownerType==="payment"&&source.method==="cash")||
   source.provider_code!==e.provider_code||String(source.amount_minor)!==String(e.amount_minor)||
   String(source.currency_code).trim().toUpperCase()!==String(e.currency_code).trim().toUpperCase())
   throw Object.assign(new Error("RESOLUTION_SOURCE_MUST_BE_CONFIRMED_EXACT_AMOUNT_CURRENCY_AND_PROVIDER"),{statusCode:409});
  const prior=await sequelize.query<any>(`SELECT id,owner_type,owner_id,decision_note,evidence_reference FROM billing.provider_settlement_entry_resolutions
   WHERE tenant_id=:tenantId AND entry_id=:entry`,{replacements:{tenantId,entry:e.id},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].owner_type===input.ownerType&&prior[0].owner_id===input.ownerId&&
    prior[0].decision_note===input.note&&prior[0].evidence_reference===input.evidenceReference)
    return {id:prior[0].id,batchId,lineNumber,status:"resolved",replayed:true};
   throw Object.assign(new Error("PROVIDER_STATEMENT_LINE_ALREADY_RESOLVED"),{statusCode:409});}
  const inserted=await sequelize.query<any>(`INSERT INTO billing.provider_settlement_entry_resolutions
   (tenant_id,batch_id,entry_id,owner_type,owner_id,decision_note,evidence_reference,resolved_by)
   VALUES(:tenantId,:batchId,:entry,:ownerType,:ownerId,:note,:reference,:actor) RETURNING id`,
   {replacements:{tenantId,batchId,entry:e.id,ownerType:input.ownerType,ownerId:input.ownerId,note:input.note,
    reference:input.evidenceReference,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  const counts=await sequelize.query<any>(`SELECT COUNT(*) FILTER(WHERE e.match_status<>'matched' AND r.id IS NOT NULL)::integer resolved,
   COUNT(*) FILTER(WHERE e.match_status<>'matched' AND r.id IS NULL)::integer remaining
   FROM billing.provider_settlement_entries e LEFT JOIN billing.provider_settlement_entry_resolutions r
    ON r.entry_id=e.id AND r.tenant_id=e.tenant_id WHERE e.tenant_id=:tenantId AND e.batch_id=:batchId`,
   {replacements:{tenantId,batchId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`UPDATE billing.provider_settlement_batches SET result_summary=result_summary ||
   jsonb_build_object('resolvedAllocations',:resolved,'remainingReview',:remaining)
   WHERE tenant_id=:tenantId AND id=:batchId`,{replacements:{tenantId,batchId,resolved:counts[0].resolved,remaining:counts[0].remaining},transaction:tx});
  return {id:inserted[0].id,batchId,lineNumber,status:"resolved",remainingReview:counts[0].remaining,replayed:false};
 });
}

export async function importProviderSettlementStatement(tenantId:string,actorId:string,input:{providerCode:string;statementReference:string;idempotencyKey:string;entries:ProviderSettlementEntry[]}){
  const fingerprint=createHash("sha256").update(JSON.stringify({providerCode:input.providerCode,statementReference:input.statementReference,entries:input.entries})).digest("hex");
  return withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:provider-statement:${input.idempotencyKey}`},transaction:tx});
    const existing=await sequelize.query<any>(`SELECT id,request_fingerprint,result_summary FROM billing.provider_settlement_batches
      WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE`,{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
    if(existing.length){if(existing[0].request_fingerprint!==fingerprint)throw Object.assign(new Error("SETTLEMENT_BATCH_IDEMPOTENCY_CONFLICT"),{statusCode:409});return {...existing[0].result_summary,batchId:existing[0].id,replayed:true};}
    const batch=await sequelize.query<any>(`INSERT INTO billing.provider_settlement_batches
      (tenant_id,provider_code,statement_reference,idempotency_key,request_fingerprint,entry_count,imported_by)
      VALUES(:tenantId,:provider,:reference,:key,:fingerprint,:count,:actor) RETURNING id`,
      {replacements:{tenantId,provider:input.providerCode,reference:input.statementReference,key:input.idempotencyKey,fingerprint,count:input.entries.length,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
    const counts:Record<SettlementMatchStatus,number>={matched:0,amount_mismatch:0,currency_mismatch:0,unmatched:0,ambiguous:0};
    for(const entry of input.entries){
      const candidates=await sequelize.query<any>(`SELECT 'payment'::text owner_type,t.id::text owner_id,t.amount_minor::text amount_minor,t.currency_code::text currency_code
        FROM billing.tenders t WHERE t.tenant_id=:tenantId AND t.provider_code=:provider AND t.provider_reference=:reference AND t.status='confirmed'
        UNION ALL
        SELECT 'refund'::text,r.id::text,r.amount_minor::text,r.currency_code::text FROM billing.refund_intents r
        WHERE r.tenant_id=:tenantId AND r.provider_code=:provider AND r.provider_reference=:reference AND r.status='confirmed'`,
        {replacements:{tenantId,provider:input.providerCode,reference:entry.providerReference},type:QueryTypes.SELECT,transaction:tx});
      const result=classifySettlementMatch(entry,candidates);
      counts[result.status]++;
      await sequelize.query(`INSERT INTO billing.provider_settlement_entries
        (tenant_id,batch_id,line_number,provider_reference,direction,amount_minor,currency_code,occurred_at,description,match_status,owner_type,owner_id)
        VALUES(:tenantId,:batch,:line,:reference,:direction,:amount,:currency,:occurredAt,:description,:status,:ownerType,:ownerId)`,
        {replacements:{tenantId,batch:batch[0].id,line:entry.lineNumber,reference:entry.providerReference,direction:entry.direction,amount:entry.amountMinor,currency:entry.currencyCode.toUpperCase(),occurredAt:entry.occurredAt??null,description:entry.description??null,status:result.status,ownerType:result.ownerType,ownerId:result.ownerId},transaction:tx});
    }
    const summary={entryCount:input.entries.length,...counts,reviewRequired:counts.amount_mismatch+counts.currency_mismatch+counts.unmatched+counts.ambiguous};
    await sequelize.query(`UPDATE billing.provider_settlement_batches SET result_summary=CAST(:summary AS jsonb),completed_at=now() WHERE tenant_id=:tenantId AND id=:id`,
      {replacements:{summary:JSON.stringify(summary),tenantId,id:batch[0].id},transaction:tx});
    return {...summary,batchId:batch[0].id,replayed:false};
  });
}

export async function getProviderSettlementBatch(tenantId:string,batchId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const batches=await sequelize.query<any>(`SELECT id,provider_code AS "providerCode",statement_reference AS "statementReference",entry_count AS "entryCount",result_summary AS summary,created_at AS "createdAt",completed_at AS "completedAt",reconciliation_status AS "reconciliationStatus",settlement_date AS "settlementDate",bank_account_code AS "bankAccountCode",bank_deposit_reference AS "bankDepositReference",reported_net_payout_minor::text AS "reportedNetPayoutMinor",bank_deposit_amount_minor::text AS "bankDepositAmountMinor",calculated_net_payout_minor::text AS "calculatedNetPayoutMinor",fee_minor::text AS "feeMinor",fee_tax_minor::text AS "feeTaxMinor",finance_settlement_batch_id AS "financeSettlementBatchId",functional_currency_code AS "functionalCurrencyCode",fx_rate::text AS "fxRate",fx_rate_id AS "fxRateId",fx_source AS "fxSource",functional_gross_minor::text AS "functionalGrossMinor",functional_refund_minor::text AS "functionalRefundMinor",functional_fee_minor::text AS "functionalFeeMinor",functional_fee_tax_minor::text AS "functionalFeeTaxMinor",functional_net_minor::text AS "functionalNetMinor",functional_fx_adjustment_minor::text AS "functionalFxAdjustmentMinor"
   FROM billing.provider_settlement_batches WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:batchId},type:QueryTypes.SELECT,transaction:tx});
  if(!batches.length)throw Object.assign(new Error("SETTLEMENT_BATCH_NOT_FOUND"),{statusCode:404});
  const entries=await sequelize.query<any>(`SELECT e.line_number AS "lineNumber",e.provider_reference AS "providerReference",e.direction,
   e.amount_minor::text AS "amountMinor",e.currency_code AS "currencyCode",e.match_status AS "matchStatus",
   COALESCE(r.owner_type,e.owner_type) AS "ownerType",COALESCE(r.owner_id,e.owner_id) AS "ownerId",
   CASE WHEN r.id IS NOT NULL THEN 'resolved' ELSE e.match_status END AS "effectiveMatchStatus",
   r.decision_note AS "resolutionNote",r.evidence_reference AS "resolutionEvidenceReference",r.resolved_by AS "resolvedBy",e.description
   FROM billing.provider_settlement_entries e LEFT JOIN billing.provider_settlement_entry_resolutions r
    ON r.entry_id=e.id AND r.tenant_id=e.tenant_id
   WHERE e.tenant_id=:tenantId AND e.batch_id=:id ORDER BY e.line_number`,{replacements:{tenantId,id:batchId},type:QueryTypes.SELECT,transaction:tx});
  return {...batches[0],entries};
 });
}
