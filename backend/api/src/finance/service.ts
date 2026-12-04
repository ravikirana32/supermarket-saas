import {randomUUID,createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {calculateCommissionMinor,calculateValuationMinor,quantityToMilli,assertBalancedJournal} from "./calculations.js";
import {reconcileOrderExchangeSettlementPayment,dispatchOrderExchangeSettlementRefund,reopenOrderExchangeSettlementRefundAfterReview,listExchangeSettlementRefundReopenRequests,listExchangeSettlementRefundReopenHistory,reviewExchangeSettlementRefundReopenRequest} from "../commerce/exchange-settlement-payment-service.js";
import {evaluatePosSettlementJournal} from "./pos-settlement-journal-contract.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
const DEFAULT_ACCOUNTS=[
 ["1000","Cash on hand","asset","debit"],["1010","Bank accounts","asset","debit"],
 ["1020","Payment processor clearing","asset","debit"],["1030","Cash-on-delivery clearing","asset","debit"],["1100","Trade receivables","asset","debit"],["1110","Chargeback receivable","asset","debit"],["1200","Inventory asset","asset","debit"],
 ["1300","Input GST credit","asset","debit"],["1310","Input CGST credit","asset","debit"],
 ["1320","Input SGST credit","asset","debit"],["1330","Input IGST credit","asset","debit"],["1340","Input cess credit","asset","debit"],
 ["1400","Supplier advances","asset","debit"],
 ["2000","Trade payables","liability","credit"],["2100","Output GST payable","liability","credit"],
 ["2110","Output CGST payable","liability","credit"],["2120","Output SGST payable","liability","credit"],
 ["2130","Output IGST payable","liability","credit"],["2140","Output cess payable","liability","credit"],
 ["2200","Marketplace commission payable","liability","credit"],["2300","Customer refunds payable","liability","credit"],["2310","Customer store credit liability","liability","credit"],
 ["3000","Owner capital","equity","credit"],["3100","Retained earnings","equity","credit"],
 ["4000","Retail sales revenue","revenue","credit"],["4010","Delivery revenue","revenue","credit"],
 ["4100","Marketplace commission income","revenue","credit"],["4200","Sales returns and allowances","revenue","debit"],
 ["5000","Cost of goods sold","expense","debit"],["5100","Purchases and stock adjustments","expense","debit"],["5800","Chargeback loss expense","expense","debit"],
 ["5200","Payment processing fees","expense","debit"],["5300","Delivery operating expense","expense","debit"],
 ["5400","Inventory shrinkage","expense","debit"],["5500","General operating expenses","expense","debit"],
 ["5600","Marketplace commission expense","expense","debit"],["5700","Realized foreign exchange loss","expense","debit"],["4210","Realized foreign exchange gain","revenue","credit"]
] as const;

function rateParts283(rate:string){const v=String(rate).trim();if(!/^\d{1,12}(\.\d{1,12})?$/.test(v)||Number(v)<=0)throw fail("INVALID_EXCHANGE_RATE",400);const [w,f=""]=v.split(".");const d=10n**BigInt(f.length);return{n:BigInt(w)*d+BigInt(f||"0"),d};}
function convertMinor283(amount:string,rate:string){const {n,d}=rateParts283(rate),a=BigInt(amount);if(a<0n)throw fail("INVALID_FX_AMOUNT",400);return((a*n+d/2n)/d).toString();}
async function fxRate283(tx:any,tenantId:string,base:string,quote:string,date:string){if(base===quote)return{rate:"1",rateId:null};const rows=await sequelize.query<any>(`SELECT id,rate::text FROM finance.exchange_rates WHERE tenant_id=:tenantId AND base_currency_code=:base AND quote_currency_code=:quote AND effective_on<=:date::date ORDER BY effective_on DESC,created_at DESC LIMIT 1`,{replacements:{tenantId,base,quote,date},type:QueryTypes.SELECT,transaction:tx});if(!rows.length)throw fail("EXCHANGE_RATE_NOT_FOUND_FOR_DATE",409);return{rate:String(rows[0].rate),rateId:rows[0].id};}

type JournalLine={accountCode:string;storeId?:string|null;warehouseId?:string|null;description?:string|null;debitMinor:string;creditMinor:string};
async function accountMap(tx:any,tenantId:string){
 const rows=await sequelize.query<any>(`SELECT id,code FROM finance.accounts WHERE tenant_id=:tenantId AND is_active=true`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
 return new Map(rows.map((x:any)=>[x.code,x.id] as const));
}
async function ensurePeriod(tx:any,tenantId:string,date:string){
 const rows=await sequelize.query<any>(`SELECT id,status FROM finance.fiscal_periods WHERE tenant_id=:tenantId
  AND :entryDate::date BETWEEN starts_on AND ends_on FOR SHARE`,
  {replacements:{tenantId,entryDate:date},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("FISCAL_PERIOD_NOT_CONFIGURED",409);
 if(rows[0].status!=="open")throw fail("FISCAL_PERIOD_CLOSED",409);
 return rows[0];
}
async function nextJournalNumber(tx:any,tenantId:string,date:string){
 const year=Number(date.slice(0,4));
 const rows=await sequelize.query<any>(`INSERT INTO finance.journal_sequences(tenant_id,business_year,last_value)
  VALUES(:tenantId,:year,1) ON CONFLICT(tenant_id,business_year)
  DO UPDATE SET last_value=finance.journal_sequences.last_value+1
  RETURNING last_value`,{replacements:{tenantId,year},type:QueryTypes.SELECT,transaction:tx});
 return `JV-${year}-${String(rows[0].last_value).padStart(8,"0")}`;
}
export async function createJournalInTransaction(tx:any,tenantId:string,userId:string|null,input:{
 entryDate:string;description:string;reference?:string|null;currencyCode?:string;
 sourceType?:string|null;sourceId?:string|null;reversalOfId?:string|null;lines:JournalLine[];post?:boolean;
}){
 await ensurePeriod(tx,tenantId,input.entryDate);
 const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
 if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
 if(String(settings[0].functional_currency_code).trim()!==(input.currencyCode??"INR"))throw fail("JOURNAL_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY",409);
 if(input.lines.length<2)throw fail("JOURNAL_REQUIRES_TWO_LINES",400);
 const map=await accountMap(tx,tenantId);
 for(const line of input.lines){
  const id=map.get(line.accountCode);if(!id)throw fail(`FINANCE_ACCOUNT_NOT_FOUND:${line.accountCode}`,404);
 }
 let debit=0n;
 try{debit=BigInt(assertBalancedJournal(input.lines));}catch(e:any){throw fail(e.message,400);}
 const credit=debit;
 const number=await nextJournalNumber(tx,tenantId,input.entryDate);
 const heads=await sequelize.query<any>(`INSERT INTO finance.journal_entries
  (tenant_id,journal_number,entry_date,description,reference,source_type,source_id,reversal_of_id,currency_code,created_by)
  VALUES(:tenantId,:number,:date,:description,:reference,:sourceType,:sourceId,:reversalOfId,:currency,:userId)
  RETURNING id,journal_number AS "journalNumber",status`,
  {replacements:{tenantId,number,date:input.entryDate,description:input.description,reference:input.reference??null,
   sourceType:input.sourceType??null,sourceId:input.sourceId??null,reversalOfId:input.reversalOfId??null,
   currency:input.currencyCode??"INR",userId},
   type:QueryTypes.SELECT,transaction:tx});
 const entry=heads[0];
 for(let i=0;i<input.lines.length;i++){
  const l=input.lines[i];
  await sequelize.query(`INSERT INTO finance.journal_lines
   (tenant_id,journal_entry_id,line_number,account_id,store_id,warehouse_id,description,debit_minor,credit_minor,currency_code)
   VALUES(:tenantId,:entryId,:line,:accountId,:storeId,:warehouseId,:description,:debit,:credit,:currency)`,
   {replacements:{tenantId,entryId:entry.id,line:i+1,accountId:map.get(l.accountCode),storeId:l.storeId??null,warehouseId:l.warehouseId??null,
    description:l.description??null,debit:l.debitMinor,credit:l.creditMinor,currency:input.currencyCode??"INR"},transaction:tx});
 }
 if(input.post){
  await sequelize.query(`UPDATE finance.journal_entries SET status='posted',posted_by=:userId,posted_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,userId,id:entry.id},transaction:tx});
  entry.status="posted";
 }
 return {...entry,debitMinor:debit.toString(),creditMinor:credit.toString()};
}
export async function initializeFinance(tenantId:string,currencyCode="INR"){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`INSERT INTO finance.tenant_settings(tenant_id,functional_currency_code)
   VALUES(:tenantId,:currency) ON CONFLICT(tenant_id) DO NOTHING`,
   {replacements:{tenantId,currency:currencyCode},transaction:tx});
  const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings
   WHERE tenant_id=:tenantId FOR UPDATE`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(String(settings[0].functional_currency_code).trim()!==currencyCode)throw fail("FINANCE_FUNCTIONAL_CURRENCY_ALREADY_CONFIGURED",409);
  for(const [code,name,type,normal] of DEFAULT_ACCOUNTS){
   await sequelize.query(`INSERT INTO finance.accounts(tenant_id,code,name,account_type,normal_balance,is_system)
    VALUES(:tenantId,:code,:name,:type,:normal,true) ON CONFLICT(tenant_id,code) DO NOTHING`,
    {replacements:{tenantId,code,name,type,normal},transaction:tx});
  }
  const today=new Date();
  const startYear=today.getUTCMonth()>=3?today.getUTCFullYear():today.getUTCFullYear()-1;
  const start=`${startYear}-04-01`,end=`${startYear+1}-03-31`,name=`FY${startYear}-${String(startYear+1).slice(-2)}`;
  await sequelize.query(`INSERT INTO finance.fiscal_periods(tenant_id,name,starts_on,ends_on)
   VALUES(:tenantId,:name,:start,:end) ON CONFLICT(tenant_id,name) DO NOTHING`,
   {replacements:{tenantId,name,start,end},transaction:tx});
  const accounts=await sequelize.query<any>(`SELECT id,code,name,account_type AS "accountType",normal_balance AS "normalBalance",is_system AS "isSystem"
   FROM finance.accounts WHERE tenant_id=:tenantId ORDER BY code`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  return {functionalCurrencyCode:currencyCode,accounts,fiscalPeriod:{name,startsOn:start,endsOn:end}};
 });
}
export async function getFinanceSettings(tenantId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT functional_currency_code AS "functionalCurrencyCode",
   fiscal_year_start_month AS "fiscalYearStartMonth" FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??null;
 });
}
export async function listAccounts(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,code,name,account_type AS "accountType",
  normal_balance AS "normalBalance",is_system AS "isSystem",is_active AS "isActive"
  FROM finance.accounts WHERE tenant_id=:tenantId ORDER BY code`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function createAccount(tenantId:string,input:{code:string;name:string;accountType:string;normalBalance:string;parentAccountId?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO finance.accounts(tenant_id,code,name,account_type,normal_balance,parent_account_id)
   VALUES(:tenantId,:code,:name,:type,:normal,:parent) RETURNING id,code,name,account_type AS "accountType"`,
   {replacements:{tenantId,...input,type:input.accountType,normal:input.normalBalance,parent:input.parentAccountId??null},
    type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function createFiscalPeriod(tenantId:string,input:{name:string;startsOn:string;endsOn:string}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:finance:fiscal-periods`},transaction:tx});
  const overlap=await sequelize.query<any>(`SELECT id FROM finance.fiscal_periods WHERE tenant_id=:tenantId
   AND daterange(starts_on,ends_on,'[]') && daterange(:start::date,:end::date,'[]') FOR UPDATE`,
   {replacements:{tenantId,start:input.startsOn,end:input.endsOn},type:QueryTypes.SELECT,transaction:tx});
  if(overlap.length)throw fail("FISCAL_PERIOD_OVERLAPS_EXISTING_PERIOD",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.fiscal_periods(tenant_id,name,starts_on,ends_on)
   VALUES(:tenantId,:name,:start,:end) RETURNING id,name,starts_on AS "startsOn",ends_on AS "endsOn",status`,
   {replacements:{tenantId,name:input.name,start:input.startsOn,end:input.endsOn},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function listFiscalPeriods(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,name,starts_on AS "startsOn",ends_on AS "endsOn",
  status,closed_at AS "closedAt" FROM finance.fiscal_periods WHERE tenant_id=:tenantId ORDER BY starts_on DESC`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function closeFiscalPeriod(tenantId:string,userId:string,periodId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const periods=await sequelize.query<any>(`SELECT id,name,starts_on::text,ends_on::text,status FROM finance.fiscal_periods WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:periodId},type:QueryTypes.SELECT,transaction:tx});
  if(!periods.length||periods[0].status!=="open")throw fail("OPEN_FISCAL_PERIOD_NOT_FOUND",404);
  const p=periods[0],drafts=await sequelize.query<any>(`SELECT COUNT(*)::integer count FROM finance.journal_entries WHERE tenant_id=:tenantId AND status='draft' AND entry_date BETWEEN :start::date AND :end::date`,{replacements:{tenantId,start:p.starts_on,end:p.ends_on},type:QueryTypes.SELECT,transaction:tx});
  if(Number(drafts[0].count)>0)throw fail("FISCAL_PERIOD_HAS_DRAFT_JOURNALS",409);
  const reconciliation=await sequelize.query<any>(`SELECT
   (SELECT count(*)::int FROM finance.bank_statement_lines l WHERE l.tenant_id=:tenantId AND l.status='unmatched' AND l.transaction_date BETWEEN :start::date AND :end::date) AS bank_unmatched,
   (SELECT count(*)::int FROM finance.settlement_batches b WHERE b.tenant_id=:tenantId AND b.settlement_date BETWEEN :start::date AND :end::date AND b.status<>'reconciled') AS psp_unreconciled,
   (SELECT count(*)::int FROM cash.shifts s WHERE s.tenant_id=:tenantId AND s.status='open' AND s.opened_at::date<=:end::date AND COALESCE(s.closed_at,now())::date>=:start::date) AS open_cash_shifts,
   (SELECT count(*)::int FROM cash.movements m WHERE m.tenant_id=:tenantId AND m.created_at::date BETWEEN :start::date AND :end::date
     AND NOT EXISTS(SELECT 1 FROM cash.movement_gl_matches g WHERE g.tenant_id=m.tenant_id AND g.movement_id=m.id)) AS unmatched_cash_movements,
   (SELECT count(*)::int FROM cash.safe_custody_drops d WHERE d.tenant_id=:tenantId AND d.status='pending' AND d.created_at::date BETWEEN :start::date AND :end::date) AS pending_safe_drops,
   (SELECT count(*)::int FROM cash.bank_deposits d WHERE d.tenant_id=:tenantId AND d.status='recorded' AND d.created_at::date BETWEEN :start::date AND :end::date) AS unmatched_cash_deposits,
   (SELECT count(*)::int FROM (
    SELECT b.id,sum(t.amount_minor)::numeric AS cash_amount,j.id AS journal_id,j.status,
     COALESCE(gl.cash_debit,0)::numeric AS gl_cash_debit,COALESCE(gl.line_count,0)::int AS line_count
    FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
    LEFT JOIN finance.journal_entries j ON j.tenant_id=b.tenant_id AND j.source_type='pos_bill' AND j.source_id=b.id::text
    LEFT JOIN LATERAL(SELECT sum(l.debit_minor) cash_debit,count(l.id) line_count FROM finance.journal_lines l
     JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id AND a.code='1000'
     WHERE l.tenant_id=b.tenant_id AND l.journal_entry_id=j.id) gl ON true
    WHERE t.tenant_id=:tenantId AND t.method='cash' AND t.status='confirmed' AND b.status<>'cancelled'
     AND b.posted_at::date BETWEEN :start::date AND :end::date
    GROUP BY b.id,j.id,j.status,gl.cash_debit,gl.line_count
    HAVING j.id IS NULL OR j.status<>'posted' OR gl.line_count<>1 OR gl.cash_debit<>sum(t.amount_minor)
   ) unmatched) AS pos_cash_sales_unmatched,
   (SELECT count(*)::int FROM (
    SELECT r.id,j.id AS journal_id,j.status,COALESCE(gl.cash_credit,0)::numeric AS gl_cash_credit,
     COALESCE(gl.line_count,0)::int AS line_count,r.amount_minor::numeric AS amount_minor
    FROM billing.refund_intents r
    LEFT JOIN finance.journal_entries j ON j.tenant_id=r.tenant_id AND j.source_type='pos_refund' AND j.source_id=r.id::text
    LEFT JOIN LATERAL(SELECT sum(l.credit_minor) cash_credit,count(l.id) line_count FROM finance.journal_lines l
     JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id AND a.code='1000'
     WHERE l.tenant_id=r.tenant_id AND l.journal_entry_id=j.id) gl ON true
    WHERE r.tenant_id=:tenantId AND r.method='cash' AND r.status='confirmed'
     AND r.created_at::date BETWEEN :start::date AND :end::date
     AND (j.id IS NULL OR j.status<>'posted' OR gl.line_count<>1 OR gl.cash_credit<>r.amount_minor)
   ) unmatched) AS pos_cash_refunds_unmatched`,
   {replacements:{tenantId,start:p.starts_on,end:p.ends_on},type:QueryTypes.SELECT,transaction:tx});
  const blockers=[{code:"BANK_STATEMENT_LINES_UNMATCHED",count:Number(reconciliation[0].bank_unmatched)},
   {code:"PSP_SETTLEMENT_BATCHES_UNRECONCILED",count:Number(reconciliation[0].psp_unreconciled)},
   {code:"CASH_SHIFTS_STILL_OPEN",count:Number(reconciliation[0].open_cash_shifts)},
   {code:"CASH_MOVEMENTS_NOT_MATCHED_TO_GL",count:Number(reconciliation[0].unmatched_cash_movements)},
   {code:"SAFE_CUSTODY_DROPS_PENDING",count:Number(reconciliation[0].pending_safe_drops)},
   {code:"CASH_BANK_DEPOSITS_NOT_MATCHED",count:Number(reconciliation[0].unmatched_cash_deposits)},
   {code:"POS_CASH_SALES_GL_MISMATCHED",count:Number(reconciliation[0].pos_cash_sales_unmatched)},
   {code:"POS_CASH_REFUNDS_GL_MISMATCHED",count:Number(reconciliation[0].pos_cash_refunds_unmatched)}].filter(x=>x.count>0);
  if(blockers.length)throw Object.assign(new Error("FISCAL_PERIOD_RECONCILIATION_REQUIRED"),{statusCode:409,details:blockers});
  const settings=await sequelize.query<any>("SELECT functional_currency_code,fiscal_year_start_month FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const start=new Date(String(p.starts_on).slice(0,10)+"T00:00:00Z"),expected=new Date(start);expected.setUTCFullYear(expected.getUTCFullYear()+1);expected.setUTCDate(expected.getUTCDate()-1);
  const annual=start.getUTCDate()===1&&start.getUTCMonth()+1===Number(settings[0]?.fiscal_year_start_month)&&expected.toISOString().slice(0,10)===String(p.ends_on).slice(0,10);
  let closingJournal:any=null;
  if(annual){
   const prior=await sequelize.query<any>("SELECT id,journal_number,status FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='fiscal_year_close' AND source_id=:periodId",{replacements:{tenantId,periodId},type:QueryTypes.SELECT,transaction:tx});
   if(prior.length)closingJournal=prior[0];else{
    const balances=await sequelize.query<any>(`SELECT a.code,a.account_type,COALESCE(sum(l.debit_minor),0)::text debit_minor,COALESCE(sum(l.credit_minor),0)::text credit_minor FROM finance.accounts a JOIN finance.journal_lines l ON l.account_id=a.id AND l.tenant_id=a.tenant_id JOIN finance.journal_entries j ON j.id=l.journal_entry_id AND j.tenant_id=l.tenant_id WHERE a.tenant_id=:tenantId AND j.status='posted' AND j.entry_date BETWEEN :start::date AND :end::date AND a.account_type IN ('revenue','expense') GROUP BY a.code,a.account_type ORDER BY a.code`,{replacements:{tenantId,start:p.starts_on,end:p.ends_on},type:QueryTypes.SELECT,transaction:tx});
    const lines:JournalLine[]=[];let revenue=0n,expenses=0n;
    for(const r of balances){const d=BigInt(r.debit_minor),c=BigInt(r.credit_minor);if(r.account_type==="revenue"){const v=c-d;if(v>0n){revenue+=v;lines.push({accountCode:r.code,debitMinor:v.toString(),creditMinor:"0",description:"Year-end revenue close"});}}else{const v=d-c;if(v>0n){expenses+=v;lines.push({accountCode:r.code,debitMinor:"0",creditMinor:v.toString(),description:"Year-end expense close"});}}}
    const profit=revenue-expenses;if(profit>0n)lines.push({accountCode:"3100",debitMinor:"0",creditMinor:profit.toString(),description:"Transfer net profit to retained earnings"});else if(profit<0n)lines.push({accountCode:"3100",debitMinor:(-profit).toString(),creditMinor:"0",description:"Transfer net loss to retained earnings"});
    if(lines.length>=2)closingJournal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(p.ends_on).slice(0,10),description:"Fiscal year closing journal "+p.name,reference:p.name,sourceType:"fiscal_year_close",sourceId:periodId,currencyCode:String(settings[0].functional_currency_code).trim(),lines,post:true});
   }
  }
  const closed=await sequelize.query<any>("UPDATE finance.fiscal_periods SET status='closed',closed_at=now(),closed_by=:userId WHERE tenant_id=:tenantId AND id=:id AND status='open' RETURNING id,name,status",{replacements:{tenantId,userId,id:periodId},type:QueryTypes.SELECT,transaction:tx});
  if(!closed.length)throw fail("OPEN_FISCAL_PERIOD_NOT_FOUND",404);return{...closed[0],isFiscalYear:annual,closingJournal};
 });
}
export async function createManualJournal(tenantId:string,userId:string,input:{entryDate:string;description:string;reference?:string|null;currencyCode:string;lines:JournalLine[]}){
 return withTenantTransaction(tenantId,tx=>createJournalInTransaction(tx,tenantId,userId,{...input,post:false}));
}
export async function updateDraftJournal(tenantId:string,userId:string,entryId:string,input:{
 entryDate:string;description:string;reference?:string|null;currencyCode:string;lines:JournalLine[];
}){
 return withTenantTransaction(tenantId,async tx=>{
  const heads=await sequelize.query<any>(`SELECT id,status FROM finance.journal_entries
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:entryId},type:QueryTypes.SELECT,transaction:tx});
  if(!heads.length)throw fail("JOURNAL_NOT_FOUND",404);
  if(heads[0].status!=="draft")throw fail("ONLY_DRAFT_JOURNALS_CAN_BE_EDITED",409);
  await ensurePeriod(tx,tenantId,input.entryDate);
  const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length||String(settings[0].functional_currency_code).trim()!==input.currencyCode)
   throw fail("JOURNAL_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY",409);
  const map=await accountMap(tx,tenantId);
  for(const line of input.lines)if(!map.has(line.accountCode))throw fail(`FINANCE_ACCOUNT_NOT_FOUND:${line.accountCode}`,404);
  try{assertBalancedJournal(input.lines);}catch(e:any){throw fail(e.message,400);}
  await sequelize.query(`DELETE FROM finance.journal_lines WHERE tenant_id=:tenantId AND journal_entry_id=:id`,
   {replacements:{tenantId,id:entryId},transaction:tx});
  for(let i=0;i<input.lines.length;i++){
   const l=input.lines[i];
   await sequelize.query(`INSERT INTO finance.journal_lines
    (tenant_id,journal_entry_id,line_number,account_id,store_id,warehouse_id,description,debit_minor,credit_minor,currency_code)
    VALUES(:tenantId,:entryId,:line,:account,:store,:warehouse,:description,:debit,:credit,:currency)`,
    {replacements:{tenantId,entryId,line:i+1,account:map.get(l.accountCode),store:l.storeId??null,
     warehouse:l.warehouseId??null,description:l.description??null,debit:l.debitMinor,credit:l.creditMinor,
     currency:input.currencyCode},transaction:tx});
  }
  await sequelize.query(`UPDATE finance.journal_entries SET entry_date=:date,description=:description,
   reference=:reference,currency_code=:currency,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:entryId,date:input.entryDate,description:input.description,
    reference:input.reference??null,currency:input.currencyCode},transaction:tx});
  return {id:entryId,status:"draft",lineCount:input.lines.length};
 });
}

export async function postJournal(tenantId:string,userId:string,entryId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,entry_date::text AS "entryDate",status FROM finance.journal_entries
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:entryId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("JOURNAL_NOT_FOUND",404);
  if(rows[0].status==="posted")return rows[0];
  if(rows[0].status!=="draft")throw fail("JOURNAL_NOT_POSTABLE",409);
  await ensurePeriod(tx,tenantId,rows[0].entryDate);
  await sequelize.query(`UPDATE finance.journal_entries SET status='posted',posted_by=:userId,posted_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,userId,id:entryId},transaction:tx});
  return {id:entryId,status:"posted"};
 });
}

export type FinancePostingSourceType="pos_bill"|"commerce_order"|"pos_refund"|"commerce_refund"|"commerce_return_cogs";
export async function enqueueFinancePostingInTransaction(tx:any,tenantId:string,sourceType:FinancePostingSourceType,
 sourceId:string,storeId:string){
 const key="finance:"+sourceType+":"+sourceId;
 const fingerprint=createHash("sha256").update(JSON.stringify({tenantId,sourceType,sourceId,storeId})).digest("hex");
 await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
  {replacements:{key:tenantId+":finance-posting-outbox:"+sourceType+":"+sourceId},transaction:tx});
 const prior=await sequelize.query<any>(`SELECT id,request_fingerprint,status FROM finance.posting_outbox
  WHERE tenant_id=:tenantId AND idempotency_key=:key`,
  {replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
 if(prior.length){
  if(String(prior[0].request_fingerprint).trim()!==fingerprint)throw fail("FINANCE_POSTING_OUTBOX_IDEMPOTENCY_CONFLICT",409);
  return {id:prior[0].id,replayed:true,status:prior[0].status};
 }
 const rows=await sequelize.query<any>(`INSERT INTO finance.posting_outbox
  (tenant_id,store_id,source_type,source_id,idempotency_key,request_fingerprint,payload)
  VALUES(:tenantId,:storeId,:sourceType,:sourceId,:key,:fingerprint,:payload::jsonb)
  ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id,status`,
  {replacements:{tenantId,storeId,sourceType,sourceId,key,fingerprint,
   payload:JSON.stringify({sourceType,sourceId})},type:QueryTypes.SELECT,transaction:tx});
 if(rows.length)return {id:rows[0].id,replayed:false,status:rows[0].status};
 const replay=await sequelize.query<any>(`SELECT id,request_fingerprint,status FROM finance.posting_outbox
  WHERE tenant_id=:tenantId AND idempotency_key=:key`,
  {replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
 if(!replay.length||String(replay[0].request_fingerprint).trim()!==fingerprint)
  throw fail("FINANCE_POSTING_OUTBOX_IDEMPOTENCY_CONFLICT",409);
 return {id:replay[0].id,replayed:true,status:replay[0].status};
}


async function createJournalWithSavepoint(tx:any,tenantId:string,userId:string|null,input:any){
 try{return await sequelize.transaction({transaction:tx},async savepoint=>createJournalInTransaction(savepoint,tenantId,userId,input));}
 catch(error:any){return {skipped:true,reason:"JOURNAL_POST_DEFERRED",error:String(error?.message??error).slice(0,500)};}
}

async function getInventoryIssueCostInTransaction(tx:any,tenantId:string,referenceType:string,referenceId:string,currencyCode:string,entryDate:string,variantId?:string|null){
 const rows=await sequelize.query<any>(`WITH movements AS(SELECT id,abs(quantity_delta) quantity FROM inventory.stock_movements
  WHERE tenant_id=:tenantId AND reference_type=:referenceType AND reference_id=:referenceId AND movement_type='issue' AND (:variantId IS NULL OR variant_id=:variantId)),
 costs AS(
  SELECT c.stock_movement_id,c.quantity,c.extended_cost_minor+COALESCE(a.adjusted_minor,0) extended_cost_minor,c.costed,l.currency_code
   FROM inventory.batch_cost_consumptions c LEFT JOIN inventory.batch_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
   LEFT JOIN (SELECT consumption_id,SUM(allocated_value_minor)::bigint adjusted_minor FROM inventory.batch_cost_consumption_adjustments WHERE tenant_id=:tenantId GROUP BY consumption_id) a ON a.consumption_id=c.id WHERE c.tenant_id=:tenantId
  UNION ALL SELECT c.stock_movement_id,c.quantity,c.extended_cost_minor+COALESCE(a.adjusted_minor,0),c.costed,l.currency_code
   FROM inventory.stock_cost_consumptions c LEFT JOIN inventory.stock_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id
   LEFT JOIN (SELECT consumption_id,SUM(allocated_value_minor)::bigint adjusted_minor FROM inventory.stock_cost_consumption_adjustments WHERE tenant_id=:tenantId GROUP BY consumption_id) a ON a.consumption_id=c.id WHERE c.tenant_id=:tenantId),
 grouped AS(SELECT stock_movement_id,SUM(quantity) FILTER(WHERE costed) costed_qty,SUM(quantity) FILTER(WHERE NOT costed) uncosted_qty,
  SUM(extended_cost_minor) FILTER(WHERE costed) cost_minor,COUNT(DISTINCT currency_code) FILTER(WHERE costed) currency_count,
  MIN(currency_code) FILTER(WHERE costed) currency_code FROM costs GROUP BY stock_movement_id)
 SELECT COUNT(*)::int movement_count,round(COALESCE(SUM(m.quantity),0)*1000)::bigint::text issued_milli,
  round(COALESCE(SUM(g.costed_qty),0)*1000)::bigint::text costed_milli,
  round(COALESCE(SUM(g.uncosted_qty),0)*1000)::bigint::text uncosted_milli,
  COALESCE(SUM(g.cost_minor),0)::text cost_minor,
  GREATEST(COALESCE(MAX(g.currency_count),0),COUNT(DISTINCT g.currency_code))::int currency_count,
  MIN(g.currency_code) currency_code
 FROM movements m LEFT JOIN grouped g ON g.stock_movement_id=m.id`,
 {replacements:{tenantId,referenceType,referenceId,variantId:variantId??null},type:QueryTypes.SELECT,transaction:tx});
 const r=rows[0],count=Number(r?.movement_count??0);if(!count)return {movementCount:0,costMinor:"0",issuedMilli:"0"};
 if(BigInt(r.issued_milli)!==BigInt(r.costed_milli)||BigInt(r.uncosted_milli)>0n||Number(r.currency_count)!==1)
  throw fail("INVENTORY_COSTING_INCOMPLETE_OR_CURRENCY_MISMATCH",409);
 const costCurrency=String(r.currency_code??"").trim();let costMinor=String(r.cost_minor);
 if(costCurrency!==currencyCode){const fx=await fxRate283(tx,tenantId,costCurrency,currencyCode,entryDate);costMinor=convertMinor283(costMinor,fx.rate);}
 return {movementCount:count,costMinor,currencyCode,issuedMilli:String(r.issued_milli)};
}

export async function postSalesSource(tenantId:string,userId:string|null,input:{sourceType:"pos_bill"|"commerce_order";sourceId:string}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:finance-source:${input.sourceType}:${input.sourceId}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
   WHERE tenant_id=:tenantId AND source_type=:type AND source_id=:sourceId`,
   {replacements:{tenantId,type:input.sourceType,sourceId:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);return {...prior[0],replayed:true};}
  let storeId:string,currency:string,date:string,total:bigint,tax:bigint,revenue:bigint,deliveryRevenue=0n,description:string,debitLines:JournalLine[],taxComponents:{cgst:bigint;sgst:bigint;igst:bigint;cess:bigint}|null=null;
  if(input.sourceType==="pos_bill"){
   const rows=await sequelize.query<any>(`SELECT id,store_id,currency_code,subtotal_minor,taxable_minor,tax_minor,total_minor,status,posted_at::date AS entry_date
    FROM billing.bills WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,
    {replacements:{tenantId,id:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length)throw fail("POS_BILL_NOT_FOUND",404);
   const b=rows[0];if(!["posted","partially_refunded","refunded"].includes(b.status))throw fail("POS_BILL_MUST_BE_POSTED",409);
   storeId=b.store_id;currency=String(b.currency_code).trim();date=String(b.entry_date).slice(0,10);
   total=BigInt(b.total_minor);tax=BigInt(b.tax_minor);revenue=BigInt(b.taxable_minor);description=`POS bill ${input.sourceId}`;
   const taxes=await sequelize.query<any>(`SELECT COALESCE(SUM(cgst_minor),0)::text cgst,COALESCE(SUM(sgst_minor),0)::text sgst,
    COALESCE(SUM(igst_minor),0)::text igst,COALESCE(SUM(cess_minor),0)::text cess
    FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:id`,
    {replacements:{tenantId,id:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
   taxComponents={cgst:BigInt(taxes[0].cgst),sgst:BigInt(taxes[0].sgst),igst:BigInt(taxes[0].igst),cess:BigInt(taxes[0].cess)};
   const tenders=await sequelize.query<any>(`SELECT method,SUM(amount_minor)::text AS amount
    FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:id AND status='confirmed' GROUP BY method`,
    {replacements:{tenantId,id:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
   const exchangeCredits=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount FROM billing.exchange_bill_credits
    WHERE tenant_id=:tenantId AND bill_id=:id`,{replacements:{tenantId,id:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
   debitLines=[];
   for(const t of tenders)debitLines.push({accountCode:t.method==="cash"?"1000":t.method==="store_credit"?"2310":"1020",storeId,debitMinor:String(t.amount),creditMinor:"0",description:`Tender ${t.method}`});
   const exchangeCredit=BigInt(exchangeCredits[0].amount);
   if(exchangeCredit>0n)debitLines.push({accountCode:"2300",storeId,debitMinor:exchangeCredit.toString(),creditMinor:"0",description:"Applied POS exchange credit"});
   if(debitLines.reduce((a,l)=>a+BigInt(l.debitMinor),0n)!==total)throw fail("POS_TENDER_TOTAL_MISMATCH",409);
  }else{
   const rows=await sequelize.query<any>(`SELECT id,store_id,currency_code,subtotal_minor,tax_minor,delivery_fee_minor,delivery_tax_minor,
    delivery_cgst_minor,delivery_sgst_minor,delivery_igst_minor,delivery_cess_minor,total_minor,
    status,payment_status,payment_method,placed_at,
    COALESCE((SELECT max(e.created_at)::date FROM commerce.order_events e WHERE e.tenant_id=o.tenant_id
     AND e.order_id=o.id AND e.to_status='completed'),o.updated_at::date) AS completed_date FROM commerce.orders WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,
    {replacements:{tenantId,id:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length)throw fail("COMMERCE_ORDER_NOT_FOUND",404);
   const o=rows[0];if(o.status!=="completed"||!["paid","partially_refunded","refunded"].includes(o.payment_status))throw fail("COMMERCE_ORDER_MUST_BE_COMPLETED_AND_PAID",409);
   storeId=o.store_id;currency=String(o.currency_code).trim();date=String(o.completed_date).slice(0,10);
   total=BigInt(o.total_minor);tax=BigInt(o.tax_minor)+BigInt(o.delivery_tax_minor);
   revenue=BigInt(o.subtotal_minor);deliveryRevenue=BigInt(o.delivery_fee_minor);
   description=`Commerce order ${input.sourceId}`;
   const taxes=await sequelize.query<any>(`SELECT COALESCE(SUM(cgst_minor),0)::text cgst,COALESCE(SUM(sgst_minor),0)::text sgst,
    COALESCE(SUM(igst_minor),0)::text igst,COALESCE(SUM(cess_minor),0)::text cess
    FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:id`,
    {replacements:{tenantId,id:input.sourceId},type:QueryTypes.SELECT,transaction:tx});
   taxComponents={cgst:BigInt(taxes[0].cgst)+BigInt(o.delivery_cgst_minor),
    sgst:BigInt(taxes[0].sgst)+BigInt(o.delivery_sgst_minor),
    igst:BigInt(taxes[0].igst)+BigInt(o.delivery_igst_minor),
    cess:BigInt(taxes[0].cess)+BigInt(o.delivery_cess_minor)};
   debitLines=[{accountCode:o.payment_method==="cash_on_delivery"?"1030":"1020",storeId,debitMinor:total.toString(),creditMinor:"0"}];
  }
  const lines:JournalLine[]=[...debitLines];
  if(revenue>0n)lines.push({accountCode:"4000",storeId,debitMinor:"0",creditMinor:revenue.toString(),description:"Net merchandise sales"});
  if(deliveryRevenue>0n)lines.push({accountCode:"4010",storeId,debitMinor:"0",creditMinor:deliveryRevenue.toString(),description:"Delivery service revenue"});
  if(taxComponents){
   const componentTotal=taxComponents.cgst+taxComponents.sgst+taxComponents.igst+taxComponents.cess;
   if(componentTotal!==tax)throw fail("SOURCE_GST_COMPONENTS_DO_NOT_MATCH_TOTAL",409);
   for(const [code,amount,label] of [["2110",taxComponents.cgst,"Output CGST"],["2120",taxComponents.sgst,"Output SGST"],
    ["2130",taxComponents.igst,"Output IGST"],["2140",taxComponents.cess,"Output cess"]] as [string,bigint,string][]){
    if(amount>0n)lines.push({accountCode:code,storeId,debitMinor:"0",creditMinor:amount.toString(),description:label});
   }
  }else if(tax>0n)lines.push({accountCode:"2100",storeId,debitMinor:"0",creditMinor:tax.toString(),description:"Output GST payable"});
  const issueCost=await getInventoryIssueCostInTransaction(tx,tenantId,input.sourceType==="pos_bill"?"bill":"ecommerce_order",input.sourceId,currency,date);
  if(issueCost.movementCount>0&&BigInt(issueCost.costMinor)>0n){
   lines.push({accountCode:"5000",storeId,debitMinor:issueCost.costMinor,creditMinor:"0",description:"FIFO inventory cost of goods sold"});
   lines.push({accountCode:"1200",storeId,debitMinor:"0",creditMinor:issueCost.costMinor,description:"FIFO inventory cost release"});
  }
  const sumD=lines.reduce((a,l)=>a+BigInt(l.debitMinor),0n),sumC=lines.reduce((a,l)=>a+BigInt(l.creditMinor),0n);
  if(sumD!==sumC)throw fail("SOURCE_TOTALS_DO_NOT_BALANCE",409);
  await enqueueFinancePostingInTransaction(tx,tenantId,input.sourceType,input.sourceId,storeId);
  const settings=await sequelize.query<any>(`SELECT id FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)return {queued:true,skipped:true,reason:"FINANCE_NOT_INITIALIZED",sourceType:input.sourceType,sourceId:input.sourceId};
  const entry=await createJournalWithSavepoint(tx,tenantId,userId,{entryDate:date,description,sourceType:input.sourceType,sourceId:input.sourceId,currencyCode:currency,lines,post:true});
  if(entry.skipped)return {queued:true,skipped:true,reason:entry.reason,error:entry.error,sourceType:input.sourceType,sourceId:input.sourceId};
  return {...entry,replayed:false};
 });
}
/**
 * Post the POS sales journal in the caller's payment-settlement transaction.
 * The source uniqueness key makes callback replay and the existing manual
 * postSalesSource endpoint converge on the same journal entry.
 */
export async function postPosBillSalesJournalInTransaction(tx:any,tenantId:string,userId:string|null,billId:string){
 const source=await sequelize.query<any>(`SELECT store_id FROM billing.bills WHERE tenant_id=:tenantId AND id=:billId`,
  {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction:tx});
 if(!source.length)throw fail("POS_BILL_NOT_FOUND",404);
 await enqueueFinancePostingInTransaction(tx,tenantId,"pos_bill",billId,source[0].store_id);
 const existing=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='pos_bill' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:billId},type:QueryTypes.SELECT,transaction:tx});
 if(existing.length){if(existing[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);return {...existing[0],replayed:true};}
 await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
  {replacements:{key:`${tenantId}:finance-source:pos_bill:${billId}`},transaction:tx});
 const concurrent=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='pos_bill' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:billId},type:QueryTypes.SELECT,transaction:tx});
 if(concurrent.length){if(concurrent[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);return {...concurrent[0],replayed:true};}
 const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
 // Finance may not yet be initialized for an existing tenant. Do not make a
 // payment callback depend on optional finance bootstrap; the existing
 // postSalesSource endpoint can post this same source after initialization.
 if(!settings.length)return {skipped:true,reason:"FINANCE_NOT_INITIALIZED"};
 const rows=await sequelize.query<any>(`SELECT id,store_id,currency_code,subtotal_minor,taxable_minor,tax_minor,total_minor,status,
  posted_at::date AS entry_date FROM billing.bills WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,
  {replacements:{tenantId,id:billId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("POS_BILL_NOT_FOUND",404);
 const b=rows[0];if(b.status!=="posted")throw fail("POS_BILL_MUST_BE_POSTED",409);
 const taxes=await sequelize.query<any>(`SELECT COALESCE(SUM(cgst_minor),0)::text cgst,COALESCE(SUM(sgst_minor),0)::text sgst,
  COALESCE(SUM(igst_minor),0)::text igst,COALESCE(SUM(cess_minor),0)::text cess
  FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:id`,
  {replacements:{tenantId,id:billId},type:QueryTypes.SELECT,transaction:tx});
 const tenders=await sequelize.query<any>(`SELECT method,SUM(amount_minor)::text AS amount FROM billing.tenders
  WHERE tenant_id=:tenantId AND bill_id=:id AND status='confirmed' GROUP BY method`,
  {replacements:{tenantId,id:billId},type:QueryTypes.SELECT,transaction:tx});
 const credits=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount FROM billing.exchange_bill_credits
  WHERE tenant_id=:tenantId AND bill_id=:id`,{replacements:{tenantId,id:billId},type:QueryTypes.SELECT,transaction:tx});
 const exchangeCredit=BigInt(credits[0].amount);
 const taxComponents=[ ["2110",BigInt(taxes[0].cgst),"Output CGST"], ["2120",BigInt(taxes[0].sgst),"Output SGST"],
  ["2130",BigInt(taxes[0].igst),"Output IGST"], ["2140",BigInt(taxes[0].cess),"Output cess"] ] as [string,bigint,string][];
 const guard=evaluatePosSettlementJournal({currencyCode:String(b.currency_code).trim(),
  functionalCurrencyCode:String(settings[0].functional_currency_code).trim(),totalMinor:String(b.total_minor),
  taxableMinor:String(b.taxable_minor),taxMinor:String(b.tax_minor),confirmedTenderMinor:tenders.map((t:any)=>String(t.amount)),
  exchangeCreditMinor:exchangeCredit.toString(),taxComponentsMinor:taxComponents.map(x=>x[1].toString())});
 if(!guard.allowed)throw fail(guard.reason,409);
 const lines:JournalLine[]=[];
 for(const t of tenders)lines.push({accountCode:t.method==="cash"?"1000":t.method==="store_credit"?"2310":"1020",
  storeId:b.store_id,debitMinor:String(t.amount),creditMinor:"0",description:`Tender ${t.method}`});
 if(exchangeCredit>0n)lines.push({accountCode:"2300",storeId:b.store_id,debitMinor:exchangeCredit.toString(),creditMinor:"0",description:"Applied POS exchange credit"});
 if(BigInt(b.taxable_minor)>0n)lines.push({accountCode:"4000",storeId:b.store_id,debitMinor:"0",creditMinor:String(b.taxable_minor),description:"Net merchandise sales"});
 for(const [code,amount,label] of taxComponents)if(amount>0n)lines.push({accountCode:code,storeId:b.store_id,
  debitMinor:"0",creditMinor:amount.toString(),description:label});
 let issueCost:{movementCount:number;costMinor:string};
 try{issueCost=await getInventoryIssueCostInTransaction(tx,tenantId,"bill",billId,String(b.currency_code).trim(),String(b.entry_date).slice(0,10));}
 catch(error:any){return {queued:true,skipped:true,reason:"INVENTORY_COSTING_PENDING",error:String(error?.message??error).slice(0,300),sourceType:"pos_bill",sourceId:billId};}
 if(issueCost.movementCount>0&&BigInt(issueCost.costMinor)>0n){
  lines.push({accountCode:"5000",storeId:b.store_id,debitMinor:issueCost.costMinor,creditMinor:"0",description:"FIFO inventory cost of goods sold"});
  lines.push({accountCode:"1200",storeId:b.store_id,debitMinor:"0",creditMinor:issueCost.costMinor,description:"FIFO inventory cost release"});
 }
 const entry=await createJournalWithSavepoint(tx,tenantId,userId,{entryDate:String(b.entry_date).slice(0,10),
  description:`POS bill ${billId}`,reference:billId,sourceType:"pos_bill",sourceId:billId,
  currencyCode:String(b.currency_code).trim(),lines,post:true});
 if(entry.skipped)return {queued:true,skipped:true,reason:entry.reason,error:entry.error,sourceType:"pos_bill",sourceId:billId};
 return {...entry,replayed:false};
}

async function postReturnCogsReversalInTransaction(tx:any,tenantId:string,userId:string|null,adjustmentId:string){
 const movements=await sequelize.query<any>("SELECT m.id return_movement_id,abs(m.quantity_delta)::text return_quantity,m.warehouse_id,w.store_id,a.original_bill_id,bl.line_number,m.variant_id,m.batch_id,b.currency_code bill_currency_code,b.entry_date::text bill_date,sm.id source_movement_id,abs(sm.quantity_delta)::text sold_quantity FROM inventory.stock_movements m JOIN billing.bill_adjustments a ON a.id::text=m.reference_id AND a.tenant_id=m.tenant_id JOIN billing.adjustment_lines al ON al.adjustment_id=a.id AND al.tenant_id=a.tenant_id JOIN billing.bill_lines bl ON bl.id=al.original_bill_line_id AND bl.tenant_id=al.tenant_id JOIN inventory.stock_movements sm ON sm.tenant_id=m.tenant_id AND sm.reference_type='bill' AND sm.reference_id=a.original_bill_id::text AND sm.movement_type='issue' AND sm.variant_id=m.variant_id AND sm.batch_id IS NOT DISTINCT FROM m.batch_id AND sm.idempotency_key LIKE ('bill:'||a.original_bill_id::text||':line:'||bl.line_number::text||'%') JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id JOIN store.warehouses w ON w.id=m.warehouse_id AND w.tenant_id=m.tenant_id WHERE m.tenant_id=:tenantId AND m.reference_type='bill_adjustment' AND m.reference_id=:adjustmentId AND m.movement_type='receipt' AND al.variant_id=m.variant_id AND al.batch_id IS NOT DISTINCT FROM m.batch_id AND al.quantity=abs(m.quantity_delta)",{replacements:{tenantId,adjustmentId},type:QueryTypes.SELECT,transaction:tx});
 const totals=new Map<string,any>();
 for(const m of movements){
  const costs=await sequelize.query<any>("SELECT quantity::text,costed,extended_cost_minor::text,currency_code,COALESCE((SELECT SUM(allocated_value_minor) FROM inventory.batch_cost_consumption_adjustments a WHERE a.tenant_id=c.tenant_id AND a.consumption_id=c.id),0)::text landed_minor FROM inventory.batch_cost_consumptions c JOIN inventory.batch_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id WHERE c.tenant_id=:tenantId AND c.stock_movement_id=:movement UNION ALL SELECT quantity::text,costed,extended_cost_minor::text,currency_code,COALESCE((SELECT SUM(allocated_value_minor) FROM inventory.stock_cost_consumption_adjustments a WHERE a.tenant_id=c.tenant_id AND a.consumption_id=c.id),0)::text landed_minor FROM inventory.stock_cost_consumptions c JOIN inventory.stock_cost_layers l ON l.id=c.cost_layer_id AND l.tenant_id=c.tenant_id WHERE c.tenant_id=:tenantId AND c.stock_movement_id=:movement",{replacements:{tenantId,movement:m.source_movement_id},type:QueryTypes.SELECT,transaction:tx});
  const costed=costs.filter((x:any)=>x.costed),costedQty=costed.reduce((a:number,x:any)=>a+Number(x.quantity),0),uncosted=costs.filter((x:any)=>!x.costed).reduce((a:number,x:any)=>a+Number(x.quantity),0);
  if(costed.length===0||Math.abs(costedQty-Number(m.sold_quantity))>0.0005||uncosted>0)continue;
  const currencies=[...new Set(costed.map((x:any)=>String(x.currency_code).trim()))];if(currencies.length!==1)throw fail("RETURN_COGS_CURRENCY_MISMATCH",409);
  let total=costed.reduce((a:bigint,x:any)=>a+BigInt(x.extended_cost_minor)+BigInt(x.landed_minor),0n);const costCurrency=currencies[0],billCurrency=String(m.bill_currency_code).trim();if(costCurrency!==billCurrency){const fx=await fxRate283(tx,tenantId,costCurrency,billCurrency,String(m.bill_date).slice(0,10));total=BigInt(convertMinor283(total.toString(),fx.rate));}
  const returnQty=BigInt(Math.round(Number(m.return_quantity)*1000)),soldQty=BigInt(Math.round(Number(m.sold_quantity)*1000));
  const amount=(total*returnQty+soldQty/2n)/soldQty;if(amount<=0n)continue;
  const key=String(m.warehouse_id)+":"+billCurrency,old=totals.get(key)??{warehouseId:m.warehouse_id,storeId:m.store_id,currencyCode:billCurrency,amount:0n};
  old.amount+=amount;totals.set(key,old);
 }
 const posted=[];
 for(const [key,v] of totals){
  const sourceId=adjustmentId+":"+key;
  const prior=await sequelize.query<any>("SELECT id,journal_number,status FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='pos_return_cogs' AND source_id=:sourceId",{replacements:{tenantId,sourceId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){posted.push({...prior[0],replayed:true});continue;}
  const amount=v.amount.toString();
  const entry=await createJournalInTransaction(tx,tenantId,userId,{entryDate:new Date().toISOString().slice(0,10),description:"POS return COGS reversal "+adjustmentId,reference:adjustmentId,sourceType:"pos_return_cogs",sourceId,currencyCode:v.currencyCode,lines:[{accountCode:"1200",storeId:v.storeId,warehouseId:v.warehouseId,debitMinor:amount,creditMinor:"0",description:"Returned inventory at original cost"},{accountCode:"5000",storeId:v.storeId,warehouseId:v.warehouseId,debitMinor:"0",creditMinor:amount,description:"Reverse original cost of goods sold"}],post:true});
  posted.push({...entry,replayed:false});
 }
 return posted;
}

export async function postExchangeReturnJournalInTransaction(tx:any,tenantId:string,userId:string|null,adjustmentId:string){
 const existing=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='pos_exchange_return' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:adjustmentId},type:QueryTypes.SELECT,transaction:tx});
 if(existing.length)return {...existing[0],replayed:true};
 const rows=await sequelize.query<any>(`SELECT a.id,a.store_id,a.currency_code,a.subtotal_minor::text net,a.tax_minor::text tax,
  a.total_minor::text total,CURRENT_DATE AS entry_date
  FROM billing.bill_adjustments a WHERE a.tenant_id=:tenantId AND a.id=:id AND a.adjustment_type='exchange' AND a.status='posted'
  FOR SHARE`,{replacements:{tenantId,id:adjustmentId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("POSTED_EXCHANGE_ADJUSTMENT_NOT_FOUND",404);
 const a=rows[0],net=BigInt(a.net),tax=BigInt(a.tax),total=BigInt(a.total);
 if(net+tax!==total)throw fail("EXCHANGE_RETURN_TOTAL_MISMATCH",409);
 const lines:JournalLine[]=[];
 if(net>0n)lines.push({accountCode:"4200",storeId:a.store_id,debitMinor:net.toString(),creditMinor:"0",description:"POS exchange sales return"});
 if(tax>0n)lines.push({accountCode:"2100",storeId:a.store_id,debitMinor:tax.toString(),creditMinor:"0",description:"Output GST reversal on POS exchange"});
 if(total>0n)lines.push({accountCode:"2300",storeId:a.store_id,debitMinor:"0",creditMinor:total.toString(),description:"Customer exchange credit payable"});
 const entry=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(a.entry_date).slice(0,10),
  description:`POS exchange return ${adjustmentId}`,reference:adjustmentId,sourceType:"pos_exchange_return",sourceId:adjustmentId,
  currencyCode:String(a.currency_code).trim(),lines,post:true});
 const cogsReversal=await postReturnCogsReversalInTransaction(tx,tenantId,userId,adjustmentId);
 return {...entry,replayed:false,cogsReversal};
}

export async function postCustomerCreditNoteJournalInTransaction(tx:any,tenantId:string,userId:string|null,creditNoteId:string){
 const existing=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='pos_customer_credit_note' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:creditNoteId},type:QueryTypes.SELECT,transaction:tx});
 if(existing.length)return {...existing[0],replayed:true};
 const rows=await sequelize.query<any>(`SELECT n.id,a.id AS adjustment_id,n.amount_minor::text amount,n.currency_code,a.total_minor::text adjustment_total,
   a.subtotal_minor::text adjustment_net,a.tax_minor::text adjustment_tax,b.store_id
  FROM billing.customer_credit_notes n
  JOIN billing.bill_adjustments a ON a.id=n.adjustment_id AND a.tenant_id=n.tenant_id
  JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
  WHERE n.tenant_id=:tenantId AND n.id=:id AND n.status IN ('issued','partially_redeemed','redeemed')
  FOR SHARE OF n,a,b`,
  {replacements:{tenantId,id:creditNoteId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("CUSTOMER_CREDIT_NOTE_NOT_FOUND",404);
 await postReturnCogsReversalInTransaction(tx,tenantId,userId,rows[0].adjustment_id);
 const n=rows[0],amount=BigInt(n.amount),adjustmentTotal=BigInt(n.adjustment_total);
 if(adjustmentTotal<=0n||amount<=0n||amount>adjustmentTotal)throw fail("CUSTOMER_CREDIT_NOTE_ALLOCATION_INVALID",409);
 const tax=(amount*BigInt(n.adjustment_tax)+adjustmentTotal/2n)/adjustmentTotal;
 const net=amount-tax;
 const lines:JournalLine[]=[];
 if(net>0n)lines.push({accountCode:"4200",storeId:n.store_id,debitMinor:net.toString(),creditMinor:"0",description:"Customer credit note sales return"});
 if(tax>0n)lines.push({accountCode:"2100",storeId:n.store_id,debitMinor:tax.toString(),creditMinor:"0",description:"Customer credit note output GST reversal"});
 lines.push({accountCode:"2310",storeId:n.store_id,debitMinor:"0",creditMinor:amount.toString(),description:"Customer store credit liability"});
 return {...await createJournalInTransaction(tx,tenantId,userId,{entryDate:new Date().toISOString().slice(0,10),
  description:`POS customer credit note ${creditNoteId}`,reference:creditNoteId,sourceType:"pos_customer_credit_note",
  sourceId:creditNoteId,currencyCode:String(n.currency_code).trim(),lines,post:true}),replayed:false};
}

export async function postRefundJournalInTransaction(tx:any,tenantId:string,userId:string|null,refundIntentId:string){
 const existing=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='pos_refund' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:refundIntentId},type:QueryTypes.SELECT,transaction:tx});
 if(existing.length){if(existing[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);return {...existing[0],replayed:true};}
 const rows=await sequelize.query<any>(`SELECT r.id,a.id AS adjustment_id,r.amount_minor::text amount,r.currency_code,r.method,
   a.total_minor::text adjustment_total,a.subtotal_minor::text adjustment_net,a.tax_minor::text adjustment_tax,
   a.adjustment_type,a.original_bill_id AS bill_id,b.store_id,CURRENT_DATE AS entry_date
  FROM billing.refund_intents r
  JOIN billing.bill_adjustments a ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
  JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
  WHERE r.tenant_id=:tenantId AND r.id=:id AND r.status='confirmed'
  FOR SHARE OF r,a,b`,
  {replacements:{tenantId,id:refundIntentId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("CONFIRMED_REFUND_NOT_FOUND",404);
 const r=rows[0];
 await enqueueFinancePostingInTransaction(tx,tenantId,"pos_refund",refundIntentId,r.store_id);
 const settings=await sequelize.query<any>(`SELECT id FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
 if(!settings.length)return {queued:true,skipped:true,reason:"FINANCE_NOT_INITIALIZED",sourceType:"pos_refund",sourceId:refundIntentId};
 const saleJournal=await sequelize.query<any>(`SELECT status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='pos_bill' AND source_id=:billId`,
  {replacements:{tenantId,billId:r.bill_id},type:QueryTypes.SELECT,transaction:tx});
 if(!saleJournal.length)return {queued:true,skipped:true,reason:"SOURCE_SALES_JOURNAL_PENDING",sourceType:"pos_refund",sourceId:refundIntentId};
 if(saleJournal[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);
 const returnCogsReversals=await postCommerceReturnCogsReversalInTransaction(tx,tenantId,userId,refundId);
 await postReturnCogsReversalInTransaction(tx,tenantId,userId,r.adjustment_id);
 const amount=BigInt(r.amount),adjustmentTotal=BigInt(r.adjustment_total);
 if(adjustmentTotal<=0n||amount>adjustmentTotal)throw fail("REFUND_ACCOUNTING_ALLOCATION_INVALID",409);
 const tax=(amount*BigInt(r.adjustment_tax)+adjustmentTotal/2n)/adjustmentTotal;
 const net=amount-tax;
 const lines:JournalLine[]=[];
 if(r.adjustment_type==="exchange"){
  lines.push({accountCode:"2300",storeId:r.store_id,debitMinor:amount.toString(),creditMinor:"0",description:"Settlement of POS exchange refund payable"});
 }else{
  if(net>0n)lines.push({accountCode:"4200",storeId:r.store_id,debitMinor:net.toString(),creditMinor:"0",description:"POS sales returns and allowances"});
  if(tax>0n)lines.push({accountCode:"2100",storeId:r.store_id,debitMinor:tax.toString(),creditMinor:"0",description:"Output GST reversal on POS refund"});
 }
 lines.push({accountCode:r.method==="cash"?"1000":"1020",storeId:r.store_id,debitMinor:"0",creditMinor:amount.toString(),description:`Refund settlement ${r.method}`});
 const entry=await createJournalWithSavepoint(tx,tenantId,userId,{
  entryDate:String(r.entry_date).slice(0,10),description:`POS refund ${refundIntentId}`,reference:refundIntentId,
  sourceType:"pos_refund",sourceId:refundIntentId,currencyCode:String(r.currency_code).trim(),lines,post:true
 });
 if(entry.skipped)return {queued:true,skipped:true,reason:entry.reason,error:entry.error,sourceType:"pos_refund",sourceId:refundIntentId};
 return {...entry,replayed:false};
}

async function postCommerceReturnCogsReversalInTransaction(tx:any,tenantId:string,userId:string|null,refundId:string){
 const returns=await sequelize.query<any>(`SELECT rl.id,rl.order_id AS "orderId",rl.variant_id AS "variantId",rl.quantity::text AS quantity,rl.disposition,
  o.store_id AS "storeId",o.currency_code AS "currencyCode",rl.processed_at AS "processedAt",rl.processed_at::date AS "entryDate"
  FROM commerce.order_return_lines rl
  JOIN commerce.order_cancellation_requests r ON r.id=rl.request_id AND r.tenant_id=rl.tenant_id
  JOIN commerce.orders o ON o.id=rl.order_id AND o.tenant_id=rl.tenant_id
  WHERE rl.tenant_id=:tenantId AND r.refund_id=:refundId AND r.request_type='return'
   AND rl.status IN ('restocked','disposed') AND ((rl.disposition='restock' AND rl.stock_movement_id IS NOT NULL) OR (rl.disposition='dispose' AND rl.stock_movement_id IS NULL))
  ORDER BY rl.processed_at,rl.id FOR SHARE OF rl,r,o`,
  {replacements:{tenantId,refundId},type:QueryTypes.SELECT,transaction:tx});
 const posted:any[]=[];
 for(const line of returns){
  const priorEntry=await sequelize.query<any>(`SELECT id,status FROM finance.journal_entries
   WHERE tenant_id=:tenantId AND source_type=:sourceType AND source_id=:sourceId`,
   {replacements:{tenantId,sourceType:line.disposition==='restock'?'commerce_return_cogs':'commerce_return_disposal_loss',sourceId:line.id},type:QueryTypes.SELECT,transaction:tx});
  if(priorEntry.length){if(priorEntry[0].status!=="posted")throw fail("COMMERCE_RETURN_COGS_JOURNAL_REQUIRES_REVIEW",409);continue;}
  const earlierUnconfirmed=await sequelize.query<any>(`SELECT rl.id FROM commerce.order_return_lines rl
   JOIN commerce.order_cancellation_requests rr ON rr.id=rl.request_id AND rr.tenant_id=rl.tenant_id
   LEFT JOIN commerce.order_refunds f ON f.id=rr.refund_id AND f.tenant_id=rr.tenant_id
   WHERE rl.tenant_id=:tenantId AND rl.order_id=:orderId AND rl.variant_id=:variantId
    AND rl.status IN ('restocked','disposed')
    AND (rl.processed_at<:processedAt OR (rl.processed_at=:processedAt AND rl.id<:lineId))
    AND (f.id IS NULL OR f.status<>'confirmed') LIMIT 1`,
   {replacements:{tenantId,orderId:line.orderId,variantId:line.variantId,processedAt:line.processedAt,lineId:line.id},type:QueryTypes.SELECT,transaction:tx});
  if(earlierUnconfirmed.length)throw fail("COMMERCE_RETURN_COGS_EARLIER_REFUND_PENDING_REQUIRES_REVIEW",409);
  const issue=await getInventoryIssueCostInTransaction(tx,tenantId,"ecommerce_order",line.orderId,
   String(line.currencyCode).trim(),String(line.entryDate).slice(0,10),line.variantId);
  if(!issue.movementCount||BigInt(issue.issuedMilli)<=0n)throw fail("COMMERCE_RETURN_ORIGINAL_STOCK_ISSUE_NOT_FOUND",409);
  const [whole,frac=""]=String(line.quantity).split(".");
  const returnMilli=BigInt(whole)*1000n+BigInt((frac+"000").slice(0,3));
  if(returnMilli<=0n||returnMilli>BigInt(issue.issuedMilli))throw fail("COMMERCE_RETURN_COGS_QUANTITY_EXCEEDS_ISSUED_STOCK",409);
  const prior=await sequelize.query<any>(`SELECT ROUND(COALESCE(SUM(rl.quantity),0)*1000)::bigint::text AS prior_milli,
   COALESCE((SELECT SUM(jl.credit_minor) FROM commerce.order_return_lines prior_rl
    JOIN commerce.order_cancellation_requests prior_rr ON prior_rr.id=prior_rl.request_id AND prior_rr.tenant_id=prior_rl.tenant_id
    JOIN finance.journal_entries j ON j.tenant_id=prior_rl.tenant_id AND j.source_type IN ('commerce_return_cogs','commerce_return_disposal_loss') AND j.source_id=prior_rl.id::text AND j.status='posted'
    JOIN finance.journal_lines jl ON jl.journal_entry_id=j.id AND jl.tenant_id=j.tenant_id
    JOIN finance.accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id AND a.code='5000'
    WHERE prior_rl.tenant_id=:tenantId AND prior_rl.order_id=:orderId AND prior_rl.variant_id=:variantId
      AND prior_rl.status IN ('restocked','disposed')
      AND (prior_rl.processed_at<:processedAt OR (prior_rl.processed_at=:processedAt AND prior_rl.id<:lineId))),0)::text AS prior_cost
   FROM commerce.order_return_lines rl
   JOIN commerce.order_cancellation_requests rr ON rr.id=rl.request_id AND rr.tenant_id=rl.tenant_id
   JOIN commerce.order_refunds rf ON rf.id=rr.refund_id AND rf.tenant_id=rr.tenant_id AND rf.status='confirmed'
   WHERE rl.tenant_id=:tenantId AND rl.order_id=:orderId AND rl.variant_id=:variantId
    AND rl.status IN ('restocked','disposed')
    AND (rl.processed_at<:processedAt OR (rl.processed_at=:processedAt AND rl.id<:lineId))`,
   {replacements:{tenantId,orderId:line.orderId,variantId:line.variantId,processedAt:line.processedAt,lineId:line.id},type:QueryTypes.SELECT,transaction:tx});
  const priorQty=BigInt(prior[0]?.prior_milli??"0");
  const cumulativeQty=priorQty+returnMilli;if(cumulativeQty>BigInt(issue.issuedMilli))throw fail("COMMERCE_RETURN_COGS_CUMULATIVE_QUANTITY_EXCEEDED",409);
  const targetCost=(BigInt(issue.costMinor)*cumulativeQty+BigInt(issue.issuedMilli)/2n)/BigInt(issue.issuedMilli);
  const delta=targetCost-BigInt(prior[0]?.prior_cost??"0");if(delta<0n)throw fail("COMMERCE_RETURN_COGS_ALLOCATION_INVALID",409);
  if(delta===0n)continue;
  const entry=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(line.entryDate).slice(0,10),
   description:(line.disposition==='restock'?'Ecommerce returned inventory COGS reversal ':'Ecommerce return disposal loss reclassification ')+line.id,reference:line.id,sourceType:line.disposition==='restock'?'commerce_return_cogs':'commerce_return_disposal_loss',sourceId:line.id,
   currencyCode:String(line.currencyCode).trim(),lines:[
    {accountCode:line.disposition==='restock'?'1200':'5400',storeId:line.storeId,debitMinor:delta.toString(),creditMinor:"0",description:line.disposition==='restock'?'Returned ecommerce inventory at original weighted cost':'Non-saleable returned goods disposal loss at original weighted cost'},
    {accountCode:"5000",storeId:line.storeId,debitMinor:"0",creditMinor:delta.toString(),description:"Reclassify original ecommerce cost of goods sold"}
   ],post:true});
  posted.push({...entry,replayed:false,returnLineId:line.id,cogsReversalMinor:delta.toString()});
 }
 return posted;
}

export async function postCommerceRefundJournalInTransaction(tx:any,tenantId:string,userId:string|null,refundId:string){
 const existing=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='commerce_refund' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:refundId},type:QueryTypes.SELECT,transaction:tx});
 if(existing.length){if(existing[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);const returnCogsReversals=await postCommerceReturnCogsReversalInTransaction(tx,tenantId,userId,refundId);return {...existing[0],replayed:true,returnCogsReversals};}
 const rows=await sequelize.query<any>(`SELECT f.id,f.amount_minor::text AS amount,f.currency_code,f.confirmed_at::date AS entry_date,
  o.id AS order_id,o.store_id,o.total_minor::text AS order_total,o.payment_method,o.tax_minor::text AS merchandise_tax,
  o.delivery_tax_minor::text AS delivery_tax,o.delivery_cgst_minor::text AS delivery_cgst,
  o.delivery_sgst_minor::text AS delivery_sgst,o.delivery_igst_minor::text AS delivery_igst,
  o.delivery_cess_minor::text AS delivery_cess
  FROM commerce.order_refunds f JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
  WHERE f.tenant_id=:tenantId AND f.id=:refundId AND f.status='confirmed'
  FOR UPDATE OF f,o`,
  {replacements:{tenantId,refundId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)throw fail("CONFIRMED_COMMERCE_REFUND_NOT_FOUND",404);
 const r=rows[0],amount=BigInt(r.amount),orderTotal=BigInt(r.order_total);
 if(orderTotal<=0n||amount<=0n||amount>orderTotal)throw fail("COMMERCE_REFUND_ACCOUNTING_ALLOCATION_INVALID",409);
 await enqueueFinancePostingInTransaction(tx,tenantId,"commerce_refund",refundId,r.store_id);
 const saleJournal=await sequelize.query<any>(`SELECT status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='commerce_order' AND source_id=:orderId`,
  {replacements:{tenantId,orderId:r.order_id},type:QueryTypes.SELECT,transaction:tx});
 if(!saleJournal.length)throw fail("COMMERCE_SALES_JOURNAL_PENDING",409);
 if(saleJournal[0].status!=="posted")throw fail("SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW",409);
 const sums=await sequelize.query<any>(`SELECT
  COALESCE(SUM(f2.amount_minor) FILTER(WHERE j.id IS NOT NULL),0)::text AS prior,
  COALESCE(SUM(f2.amount_minor),0)::text AS confirmed_total
  FROM commerce.order_refunds f2
  LEFT JOIN finance.journal_entries j ON j.tenant_id=f2.tenant_id
   AND j.source_type='commerce_refund' AND j.source_id=f2.id::text AND j.status='posted'
  WHERE f2.tenant_id=:tenantId AND f2.order_id=:orderId AND f2.status='confirmed'`,
  {replacements:{tenantId,orderId:r.order_id},type:QueryTypes.SELECT,transaction:tx});
 const prior=BigInt(sums[0]?.prior??"0"),cumulative=prior+amount,confirmedTotal=BigInt(sums[0]?.confirmed_total??"0");
 if(cumulative<=0n||confirmedTotal>orderTotal||cumulative>confirmedTotal)throw fail("COMMERCE_CONFIRMED_REFUNDS_EXCEED_ORDER_TOTAL",409);
 const taxes=await sequelize.query<any>(`SELECT COALESCE(SUM(cgst_minor),0)::text AS cgst,
  COALESCE(SUM(sgst_minor),0)::text AS sgst,COALESCE(SUM(igst_minor),0)::text AS igst,
  COALESCE(SUM(cess_minor),0)::text AS cess
  FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:orderId`,
  {replacements:{tenantId,orderId:r.order_id},type:QueryTypes.SELECT,transaction:tx});
 const components:[string,bigint,string][]=[
  ["2110",BigInt(taxes[0].cgst)+BigInt(r.delivery_cgst),"Output CGST reversal"],
  ["2120",BigInt(taxes[0].sgst)+BigInt(r.delivery_sgst),"Output SGST reversal"],
  ["2130",BigInt(taxes[0].igst)+BigInt(r.delivery_igst),"Output IGST reversal"],
  ["2140",BigInt(taxes[0].cess)+BigInt(r.delivery_cess),"Output cess reversal"]
 ];
 const totalTax=components.reduce((sum,x)=>sum+x[1],0n);
 if(totalTax!==BigInt(r.merchandise_tax)+BigInt(r.delivery_tax))throw fail("COMMERCE_REFUND_GST_COMPONENTS_MISMATCH",409);
 const priorCumulative=cumulative-amount;
 let tax=0n;
 const taxLines:JournalLine[]=[];
 for(const [code,component,label] of components){
  const target=(cumulative*component+orderTotal/2n)/orderTotal;
  const before=(priorCumulative*component+orderTotal/2n)/orderTotal;
  const delta=target-before;
  if(delta<0n)throw fail("COMMERCE_REFUND_TAX_ALLOCATION_INVALID",409);
  if(delta>0n){tax+=delta;taxLines.push({accountCode:code,storeId:r.store_id,debitMinor:delta.toString(),creditMinor:"0",description:label});}
 }
 const net=amount-tax;
 if(net<0n)throw fail("COMMERCE_REFUND_NET_ALLOCATION_INVALID",409);
 const lines:JournalLine[]=[];
 if(net>0n)lines.push({accountCode:"4200",storeId:r.store_id,debitMinor:net.toString(),creditMinor:"0",description:"Ecommerce sales returns and allowances"});
 lines.push(...taxLines);
 lines.push({accountCode:r.payment_method==="cash_on_delivery"?"1030":"1020",storeId:r.store_id,
  debitMinor:"0",creditMinor:amount.toString(),description:"Ecommerce refund settlement"});
 const entry=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(r.entry_date).slice(0,10),
  description:`Ecommerce refund ${refundId}`,reference:refundId,sourceType:"commerce_refund",sourceId:refundId,
  currencyCode:String(r.currency_code).trim(),lines,post:true});
 return {...entry,replayed:false,returnCogsReversals};
}


export async function reconcileFinancePostingSources(tenantId:string,input:{from:string;to:string;limit:number}){
 return withTenantTransaction(tenantId,async tx=>{
  const sources=await sequelize.query<any>(`SELECT source_type,source_id,store_id FROM (
   SELECT 'commerce_order'::text source_type,o.id source_id,o.store_id,
     COALESCE((SELECT max(e.created_at) FROM commerce.order_events e WHERE e.tenant_id=o.tenant_id
      AND e.order_id=o.id AND e.to_status='completed'),o.updated_at) source_date
    FROM commerce.orders o WHERE o.tenant_id=:tenantId AND o.status='completed'
     AND o.payment_status IN ('paid','partially_refunded','refunded')
     AND COALESCE((SELECT max(e.created_at) FROM commerce.order_events e WHERE e.tenant_id=o.tenant_id
      AND e.order_id=o.id AND e.to_status='completed'),o.updated_at)::date
      BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND NOT EXISTS(SELECT 1 FROM finance.journal_entries j WHERE j.tenant_id=o.tenant_id
      AND j.source_type='commerce_order' AND j.source_id=o.id::text AND j.status='posted')
   UNION ALL
   SELECT 'pos_bill'::text,b.id,b.store_id,b.posted_at FROM billing.bills b
    WHERE b.tenant_id=:tenantId AND b.status IN ('posted','partially_refunded','refunded')
     AND b.posted_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND NOT EXISTS(SELECT 1 FROM finance.journal_entries j WHERE j.tenant_id=b.tenant_id
      AND j.source_type='pos_bill' AND j.source_id=b.id::text AND j.status='posted')
   UNION ALL
   SELECT 'pos_refund'::text,r.id,b.store_id,r.confirmed_at FROM billing.refund_intents r
    JOIN billing.bill_adjustments a ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
    JOIN billing.bills b ON b.id=a.original_bill_id AND b.tenant_id=a.tenant_id
    WHERE r.tenant_id=:tenantId AND r.status='confirmed' AND r.confirmed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND NOT EXISTS(SELECT 1 FROM finance.journal_entries j WHERE j.tenant_id=r.tenant_id
      AND j.source_type='pos_refund' AND j.source_id=r.id::text AND j.status='posted')
   UNION ALL
   SELECT 'commerce_refund'::text,f.id,o.store_id,f.confirmed_at FROM commerce.order_refunds f
    JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
    WHERE f.tenant_id=:tenantId AND f.status='confirmed' AND f.confirmed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND NOT EXISTS(SELECT 1 FROM finance.journal_entries j WHERE j.tenant_id=f.tenant_id
      AND j.source_type='commerce_refund' AND j.source_id=f.id::text AND j.status='posted')
   UNION ALL
   SELECT 'commerce_return_cogs'::text,r.refund_id,o.store_id,MAX(rl.processed_at) FROM commerce.order_return_lines rl
    JOIN commerce.order_cancellation_requests r ON r.id=rl.request_id AND r.tenant_id=rl.tenant_id
    JOIN commerce.order_refunds f ON f.id=r.refund_id AND f.tenant_id=r.tenant_id
    JOIN commerce.orders o ON o.id=rl.order_id AND o.tenant_id=rl.tenant_id
    WHERE rl.tenant_id=:tenantId AND rl.status='restocked' AND rl.disposition='restock'
     AND rl.stock_movement_id IS NOT NULL AND r.request_type='return' AND f.status='confirmed'
     AND rl.processed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND NOT EXISTS(SELECT 1 FROM finance.journal_entries j WHERE j.tenant_id=rl.tenant_id
      AND j.source_type='commerce_return_cogs' AND j.source_id=rl.id::text AND j.status='posted')
    GROUP BY r.refund_id,o.store_id
  ) candidates ORDER BY source_date,source_type,source_id LIMIT :limit`,
  {replacements:{tenantId,fromDate:input.from,toDate:input.to,limit:Math.min(Math.max(Math.floor(input.limit),1),500)},
   type:QueryTypes.SELECT,transaction:tx});
  let queued=0,alreadyQueued=0;
  for(const source of sources){
   const result=await enqueueFinancePostingInTransaction(tx,tenantId,source.source_type,source.source_id,source.store_id);
   if(result.replayed)alreadyQueued++;else queued++;
  }
  return {candidateCount:sources.length,queued,alreadyQueued,from:input.from,to:input.to};
 });
}

export async function processFinancePostingOutboxItem(tenantId:string,workerId="finance-outbox-worker",outboxId?:string){
 const event=await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`WITH exhausted AS (
   UPDATE finance.posting_outbox SET status='dead_letter',locked_at=NULL,locked_by=NULL,
    last_error=COALESCE(last_error,'Worker lease expired after maximum attempts'),updated_at=now()
   WHERE tenant_id=:tenantId AND status='processing' AND attempts>=max_attempts
    AND locked_at<now()-interval '5 minutes' RETURNING id,attempts)
   INSERT INTO finance.posting_outbox_attempts(tenant_id,outbox_id,attempt_number,outcome,error_message,worker_id)
   SELECT :tenantId,id,attempts,'dead_letter','Worker lease expired after maximum attempts',:workerId
    FROM exhausted ON CONFLICT(tenant_id,outbox_id,attempt_number,outcome) DO NOTHING`,
   {replacements:{tenantId,workerId},transaction:tx});
  const rows=await sequelize.query<any>(`WITH candidate AS (
   SELECT id FROM finance.posting_outbox WHERE tenant_id=:tenantId AND attempts<max_attempts
    AND (:outboxId::uuid IS NULL OR id=:outboxId)
    AND ((status='pending' AND available_at<=now()) OR (status='processing' AND locked_at<now()-interval '5 minutes'))
   ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
  ) UPDATE finance.posting_outbox o SET status='processing',attempts=o.attempts+1,
   locked_at=now(),locked_by=:workerId,updated_at=now()
   FROM candidate c WHERE o.id=c.id AND o.tenant_id=:tenantId RETURNING o.*`,
   {replacements:{tenantId,workerId,outboxId:outboxId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)return null;
  const e=rows[0];
  await sequelize.query(`INSERT INTO finance.posting_outbox_attempts(tenant_id,outbox_id,attempt_number,outcome,worker_id)
   VALUES(:tenantId,:id,:attempt,'started',:workerId)`,
   {replacements:{tenantId,id:e.id,attempt:e.attempts,workerId},transaction:tx});
  return e;
 });
 if(!event)return {processed:false};
 try{
  let result:any;
  if(event.source_type==="pos_bill"||event.source_type==="commerce_order"){
   result=await postSalesSource(tenantId,null,{sourceType:event.source_type,sourceId:event.source_id});
  }else if(event.source_type==="pos_refund"){
   result=await withTenantTransaction(tenantId,tx=>postRefundJournalInTransaction(tx,tenantId,null,event.source_id));
  }else if(event.source_type==="commerce_refund"){
   result=await withTenantTransaction(tenantId,tx=>postCommerceRefundJournalInTransaction(tx,tenantId,null,event.source_id));
  }else if(event.source_type==="commerce_return_cogs"){
   result=await withTenantTransaction(tenantId,async tx=>{
    const rows=await sequelize.query<any>("SELECT r.refund_id AS \"refundId\" FROM commerce.order_cancellation_requests r JOIN commerce.order_refunds f ON f.id=r.refund_id AND f.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId AND r.refund_id=:refundId AND f.status='confirmed' AND EXISTS(SELECT 1 FROM commerce.order_return_lines rl WHERE rl.request_id=r.id AND rl.tenant_id=r.tenant_id AND rl.status='restocked' AND rl.disposition='restock' AND rl.stock_movement_id IS NOT NULL) LIMIT 1",
     {replacements:{tenantId,refundId:event.source_id},type:QueryTypes.SELECT,transaction:tx});
    if(!rows.length)throw fail("CONFIRMED_COMMERCE_RETURN_REFUND_NOT_FOUND",409);
    return postCommerceReturnCogsReversalInTransaction(tx,tenantId,null,rows[0].refundId);
   });
  }else throw fail("FINANCE_POSTING_OUTBOX_SOURCE_TYPE_UNSUPPORTED",409);
  if(result?.skipped)throw fail(String(result.reason??"FINANCE_NOT_INITIALIZED")+(result.error?": "+String(result.error):""),409);
  await withTenantTransaction(tenantId,async tx=>{
   const lease=await sequelize.query<any>(`SELECT id FROM finance.posting_outbox
    WHERE id=:id AND tenant_id=:tenantId AND status='processing' AND locked_by=:workerId AND attempts=:attempts FOR UPDATE`,
    {replacements:{tenantId,id:event.id,workerId,attempts:event.attempts},type:QueryTypes.SELECT,transaction:tx});
   if(!lease.length)throw fail("FINANCE_POSTING_OUTBOX_LEASE_LOST",409);
   const updated=await sequelize.query<any>(`UPDATE finance.posting_outbox SET status='completed',completed_at=now(),
    locked_at=NULL,locked_by=NULL,last_error=NULL,updated_at=now()
    WHERE id=:id AND tenant_id=:tenantId AND status='processing' AND locked_by=:workerId AND attempts=:attempts RETURNING id`,
    {replacements:{tenantId,id:event.id,workerId,attempts:event.attempts},type:QueryTypes.SELECT,transaction:tx});
   if(!updated.length)throw fail("FINANCE_POSTING_OUTBOX_LEASE_LOST",409);
   await sequelize.query(`INSERT INTO finance.posting_outbox_attempts(tenant_id,outbox_id,attempt_number,outcome,worker_id)
    VALUES(:tenantId,:id,:attempt,'succeeded',:workerId)`,
    {replacements:{tenantId,id:event.id,attempt:event.attempts,workerId},transaction:tx});
  });
  return {processed:true,id:event.id,status:"completed"};
 }catch(error:any){
  const message=String(error?.message??error).replace(/(password|token|secret|authorization)\s*[:=]\s*[^\s,;]+/gi,"$1=[redacted]").split("\n")[0].slice(0,1000);let retained=false;
  await withTenantTransaction(tenantId,async tx=>{
   const rows=await sequelize.query<any>(`UPDATE finance.posting_outbox SET
    status=CASE WHEN attempts>=max_attempts THEN 'dead_letter' ELSE 'pending' END,
    available_at=now()+make_interval(secs=>LEAST(3600,POWER(2,LEAST(attempts,10))::int)),
    locked_at=NULL,locked_by=NULL,last_error=:message,updated_at=now()
    WHERE id=:id AND tenant_id=:tenantId AND status='processing' AND locked_by=:workerId AND attempts=:attempts RETURNING id`,
    {replacements:{tenantId,id:event.id,message,workerId,attempts:event.attempts},type:QueryTypes.SELECT,transaction:tx});
   retained=rows.length>0;
   if(retained)await sequelize.query(`INSERT INTO finance.posting_outbox_attempts
    (tenant_id,outbox_id,attempt_number,outcome,error_message,worker_id)
    VALUES(:tenantId,:id,:attempt,:outcome,:message,:workerId)`,
    {replacements:{tenantId,id:event.id,attempt:event.attempts,outcome:event.attempts>=event.max_attempts?"dead_letter":"retry",
     message,workerId},transaction:tx});
  });
  return {processed:true,id:event.id,status:retained?(event.attempts>=event.max_attempts?"dead_letter":"retry"):"lease_lost",
   error:retained?message:"FINANCE_POSTING_OUTBOX_LEASE_LOST"};
 }
}
export async function processFinancePostingOutboxBatch(tenantId:string,limit=50,workerId="finance-outbox-worker"){
 const max=Math.min(Math.max(Math.floor(limit),1),200);let processed=0,completed=0,retried=0;
 for(let i=0;i<max;i++){const result=await processFinancePostingOutboxItem(tenantId,workerId);
  if(!result.processed)break;processed++;if(result.status==="completed")completed++;else retried++;}
 return {processed,completed,retried};
}
export async function getFinancePostingOutboxSummary(tenantId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const [counts,dead,stale,pending,recentAttempts]=await Promise.all([
   sequelize.query<any>(`SELECT status,count(*)::int AS count FROM finance.posting_outbox WHERE tenant_id=:tenantId GROUP BY status`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,store_id,source_type,source_id,idempotency_key,attempts,max_attempts,last_error,created_at,updated_at
    FROM finance.posting_outbox WHERE tenant_id=:tenantId AND status='dead_letter' ORDER BY updated_at DESC LIMIT 50`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,source_type,source_id,attempts,locked_at,created_at FROM finance.posting_outbox
    WHERE tenant_id=:tenantId AND status='processing' AND locked_at<now()-interval '5 minutes' ORDER BY locked_at LIMIT 50`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,store_id,source_type,source_id,status,attempts,available_at,last_error,created_at
    FROM finance.posting_outbox WHERE tenant_id=:tenantId AND status IN ('pending','processing')
    ORDER BY available_at,created_at LIMIT 100`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT id,outbox_id AS "outboxId",attempt_number AS "attemptNumber",outcome,error_message AS "errorMessage",
    worker_id AS "workerId",created_at AS "createdAt" FROM finance.posting_outbox_attempts
    WHERE tenant_id=:tenantId ORDER BY created_at DESC LIMIT 100`,
    {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx})
  ]);
  return {counts,deadLetters:dead,staleProcessing:stale,pendingItems:pending,recentAttempts};
 });
}
export async function retryFinancePostingOutboxItem(tenantId:string,userId:string,outboxId:string,reason:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE finance.posting_outbox SET status='pending',max_attempts=LEAST(1000,max_attempts+12),
   available_at=now(),locked_at=NULL,locked_by=NULL,last_error=NULL,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='dead_letter' RETURNING id,status,attempts,max_attempts`,
   {replacements:{tenantId,id:outboxId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("FINANCE_OUTBOX_ITEM_NOT_DEAD_LETTER",409);
  await sequelize.query(`INSERT INTO finance.posting_outbox_attempts
   (tenant_id,outbox_id,attempt_number,outcome,error_message,worker_id)
   VALUES(:tenantId,:id,:attempt,'operator_retry',:reason,:userId)`,
   {replacements:{tenantId,id:outboxId,attempt:rows[0].attempts,userId,reason:"Operator requeue: "+reason.trim().slice(0,450)},transaction:tx});
  return rows[0];
 });
}

export async function trialBalance(tenantId:string,input:{from:string;to:string;storeId?:string|null}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT a.code,a.name,a.account_type AS "accountType",
  COALESCE(SUM(CASE WHEN j.id IS NOT NULL THEN l.debit_minor ELSE 0 END),0)::text AS "debitMinor",
  COALESCE(SUM(CASE WHEN j.id IS NOT NULL THEN l.credit_minor ELSE 0 END),0)::text AS "creditMinor",
  (COALESCE(SUM(CASE WHEN j.id IS NOT NULL THEN l.debit_minor ELSE 0 END),0)-
   COALESCE(SUM(CASE WHEN j.id IS NOT NULL THEN l.credit_minor ELSE 0 END),0))::text AS "netDebitMinor"
  FROM finance.accounts a LEFT JOIN finance.journal_lines l ON l.account_id=a.id AND l.tenant_id=a.tenant_id
   LEFT JOIN finance.journal_entries j ON j.id=l.journal_entry_id AND j.tenant_id=l.tenant_id
    AND j.status='posted' AND j.entry_date BETWEEN :from::date AND :to::date
  WHERE a.tenant_id=:tenantId AND (:storeId IS NULL OR l.store_id=:storeId)
  GROUP BY a.id,a.code,a.name,a.account_type ORDER BY a.code`,
  {replacements:{tenantId,...input,storeId:input.storeId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function financialStatement(tenantId:string,input:{from:string;to:string;storeId?:string|null}){
 const period=await trialBalance(tenantId,input);
 const asOf=await trialBalance(tenantId,{from:"1900-01-01",to:input.to,storeId:input.storeId??null});
 const sum=(rows:any[],type:string)=>rows.filter((r:any)=>r.accountType===type)
  .reduce((a:bigint,r:any)=>a+BigInt(r.netDebitMinor),0n);
 const revenueFor=(rows:any[])=>rows.filter((r:any)=>r.accountType==="revenue")
  .reduce((a:bigint,r:any)=>a+BigInt(r.creditMinor)-BigInt(r.debitMinor),0n);
 const expenseFor=(rows:any[])=>sum(rows,"expense");
 const periodRevenue=revenueFor(period),periodExpenses=expenseFor(period);
 const cumulativeEarnings=revenueFor(asOf)-expenseFor(asOf);
 const assets=sum(asOf,"asset");
 const liabilities=asOf.filter((r:any)=>r.accountType==="liability")
  .reduce((a:bigint,r:any)=>a+BigInt(r.creditMinor)-BigInt(r.debitMinor),0n);
 const equity=asOf.filter((r:any)=>r.accountType==="equity")
  .reduce((a:bigint,r:any)=>a+BigInt(r.creditMinor)-BigInt(r.debitMinor),0n);
 const balanceSheetEquity=equity+cumulativeEarnings;
 return {from:input.from,to:input.to,profitAndLoss:{revenueMinor:periodRevenue.toString(),
   expensesMinor:periodExpenses.toString(),netProfitMinor:(periodRevenue-periodExpenses).toString()},
  balanceSheet:{asOf:input.to,assetsMinor:assets.toString(),liabilitiesMinor:liabilities.toString(),
   equityMinor:balanceSheetEquity.toString(),balanced:assets===liabilities+balanceSheetEquity},
  trialBalance:period};
}
export async function createSupplierInvoice(tenantId:string,userId:string,input:{
 supplierId:string;warehouseId?:string|null;invoiceNumber:string;invoiceDate:string;dueDate?:string|null;currencyCode:string;
 lines:{description:string;accountCode:string;taxableMinor:string;taxMinor:string;cgstMinor?:string;sgstMinor?:string;igstMinor?:string;cessMinor?:string;hsnSacCode?:string|null;uqcCode?:string|null;reverseCharge?:boolean}[];notes?:string|null;
}){
 for(const line of input.lines){const code=line.hsnSacCode?.trim();if(code&&!/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(code))throw fail("SUPPLIER_INVOICE_HSN_SAC_CODE_INVALID",400);const uqc=line.uqcCode?.trim().toUpperCase();if(uqc&&!/^[A-Z0-9]{2,12}$/.test(uqc))throw fail("SUPPLIER_INVOICE_UQC_CODE_INVALID",400);}
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:supplier-invoice:${input.supplierId}:${input.invoiceNumber}`},transaction:tx});
  if(!input.lines.length)throw fail("SUPPLIER_INVOICE_REQUIRES_LINES",400);
  if(input.dueDate&&input.dueDate<input.invoiceDate)throw fail("SUPPLIER_INVOICE_DUE_DATE_BEFORE_INVOICE_DATE",400);
  const suppliers=await sequelize.query<any>(`SELECT status,currency_code FROM procurement.suppliers
   WHERE tenant_id=:tenantId AND id=:supplierId FOR SHARE`,
   {replacements:{tenantId,supplierId:input.supplierId},type:QueryTypes.SELECT,transaction:tx});
  if(!suppliers.length||suppliers[0].status!=="active")throw fail("ACTIVE_SUPPLIER_REQUIRED",409);
  if(String(suppliers[0].currency_code).trim()!==input.currencyCode)throw fail("SUPPLIER_INVOICE_CURRENCY_MISMATCH",409);
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);const functionalCurrency=String(settings[0].functional_currency_code).trim();
  const fx=await fxRate283(tx,tenantId,input.currencyCode,functionalCurrency,input.invoiceDate);
  const map=await accountMap(tx,tenantId);let subtotal=0n,tax=0n,functionalSubtotal=0n,functionalTax=0n;let storeId:string|null=null;
  if(input.warehouseId){
   const wh=await sequelize.query<any>(`SELECT store_id FROM store.warehouses WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
   if(!wh.length)throw fail("SUPPLIER_INVOICE_WAREHOUSE_NOT_FOUND",404);
   storeId=wh[0].store_id;
  }
  const accountRows=await sequelize.query<any>(`SELECT id,account_type FROM finance.accounts
   WHERE tenant_id=:tenantId AND is_active=true`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const accountTypes=new Map(accountRows.map((x:any)=>[x.id,x.account_type] as const));
  for(const l of input.lines){const accountId=map.get(l.accountCode);
   if(!accountId)throw fail(`FINANCE_ACCOUNT_NOT_FOUND:${l.accountCode}`,404);
   if(!["asset","expense"].includes(String(accountTypes.get(accountId))))throw fail("SUPPLIER_INVOICE_LINE_ACCOUNT_MUST_BE_ASSET_OR_EXPENSE",400);
   const a=BigInt(l.taxableMinor),b=BigInt(l.taxMinor);if(a<=0n||b<0n)throw fail("INVALID_INVOICE_AMOUNT",400);
   const component=[l.cgstMinor,l.sgstMinor,l.igstMinor,l.cessMinor].reduce((sum,x)=>sum+BigInt(x??"0"),0n);
   if(component>0n&&component!==b)throw fail("SUPPLIER_INVOICE_TAX_COMPONENTS_MISMATCH",400);
   subtotal+=a;tax+=b;functionalSubtotal+=BigInt(convertMinor283(a.toString(),fx.rate));functionalTax+=BigInt(convertMinor283(b.toString(),fx.rate));}
  const head=await sequelize.query<any>(`INSERT INTO finance.supplier_invoices
   (tenant_id,supplier_id,warehouse_id,invoice_number,invoice_date,due_date,currency_code,subtotal_minor,input_tax_minor,total_minor,functional_currency_code,exchange_rate,exchange_rate_id,functional_subtotal_minor,functional_input_tax_minor,functional_total_minor,notes,created_by,approval_status)
   VALUES(:tenantId,:supplierId,:warehouse,:number,:date,:due,:currency,:subtotal,:tax,:total,:functionalCurrency,:rate,:rateId,:functionalSubtotal,:functionalTax,:functionalTotal,:notes,:userId,'pending')
   RETURNING id,invoice_number AS "invoiceNumber",total_minor AS "totalMinor",status`,
   {replacements:{tenantId,supplierId:input.supplierId,warehouse:input.warehouseId??null,number:input.invoiceNumber,date:input.invoiceDate,due:input.dueDate??null,
    currency:input.currencyCode,subtotal:subtotal.toString(),tax:tax.toString(),total:(subtotal+tax).toString(),
    functionalCurrency,rate:fx.rate,rateId:fx.rateId,functionalSubtotal:functionalSubtotal.toString(),functionalTax:functionalTax.toString(),
    functionalTotal:(functionalSubtotal+functionalTax).toString(),notes:input.notes??null,userId},type:QueryTypes.SELECT,transaction:tx});
  for(let i=0;i<input.lines.length;i++){const l=input.lines[i];
   await sequelize.query(`INSERT INTO finance.supplier_invoice_lines(tenant_id,invoice_id,line_number,description,account_id,taxable_minor,tax_minor,cgst_minor,sgst_minor,igst_minor,cess_minor,hsn_sac_code,uqc_code,reverse_charge)
    VALUES(:tenantId,:invoiceId,:line,:description,:account,:taxable,:tax,:cgst,:sgst,:igst,:cess,:hsnSacCode,:uqcCode,:reverseCharge)`,
    {replacements:{tenantId,invoiceId:head[0].id,line:i+1,description:l.description,account:map.get(l.accountCode),
     taxable:l.taxableMinor,tax:l.taxMinor,cgst:l.cgstMinor??"0",sgst:l.sgstMinor??"0",
     igst:l.igstMinor??"0",cess:l.cessMinor??"0",hsnSacCode:l.hsnSacCode?.trim()||null,uqcCode:l.uqcCode?.trim().toUpperCase()||null,reverseCharge:l.reverseCharge??false},transaction:tx});
  }
  const journalLines:JournalLine[]=[];
  for(const l of input.lines)journalLines.push({accountCode:l.accountCode,storeId,warehouseId:input.warehouseId??null,
   debitMinor:convertMinor283(l.taxableMinor,fx.rate),creditMinor:"0",description:l.description});
  if(tax>0n){
   const components=input.lines.reduce((a,l)=>({cgst:a.cgst+BigInt(convertMinor283(l.cgstMinor??"0",fx.rate)),sgst:a.sgst+BigInt(convertMinor283(l.sgstMinor??"0",fx.rate)),
    igst:a.igst+BigInt(convertMinor283(l.igstMinor??"0",fx.rate)),cess:a.cess+BigInt(convertMinor283(l.cessMinor??"0",fx.rate))}),
    {cgst:0n,sgst:0n,igst:0n,cess:0n});
   const componentTotal=components.cgst+components.sgst+components.igst+components.cess;
   if(componentTotal===tax){
    for(const [code,amount,label] of [["1310",components.cgst,"Input CGST"],["1320",components.sgst,"Input SGST"],
     ["1330",components.igst,"Input IGST"],["1340",components.cess,"Input cess"]] as [string,bigint,string][]){
     if(amount>0n)journalLines.push({accountCode:code,storeId,warehouseId:input.warehouseId??null,
      debitMinor:amount.toString(),creditMinor:"0",description:label});
    }
   }else journalLines.push({accountCode:"1300",storeId,warehouseId:input.warehouseId??null,
    debitMinor:functionalTax.toString(),creditMinor:"0",description:"Recoverable input GST"});
  }
  journalLines.push({accountCode:"2000",storeId,warehouseId:input.warehouseId??null,
   debitMinor:"0",creditMinor:(functionalSubtotal+functionalTax).toString(),description:"Supplier payable"});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.invoiceDate,description:`Supplier invoice ${input.invoiceNumber}`,
   reference:input.invoiceNumber,sourceType:"supplier_invoice",sourceId:head[0].id,currencyCode:functionalCurrency,lines:journalLines,post:true});
  await sequelize.query(`UPDATE finance.supplier_invoices SET status='posted',journal_entry_id=:journal,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,journal:journal.id,id:head[0].id},transaction:tx});
  return {...head[0],status:"posted",functionalCurrencyCode:functionalCurrency,exchangeRate:fx.rate,exchangeRateId:fx.rateId,functionalTotalMinor:(functionalSubtotal+functionalTax).toString(),journal};
 });
}
export async function reviewSupplierInvoice(tenantId:string,userId:string,invoiceId:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5||note.length>500)throw fail("SUPPLIER_INVOICE_APPROVAL_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,created_by AS "createdBy",approval_status AS "approvalStatus",approval_reviewed_by AS "approvalReviewedBy" FROM finance.supplier_invoices WHERE tenant_id=:tenantId AND id=:invoiceId FOR UPDATE`,{replacements:{tenantId,invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_INVOICE_NOT_FOUND",404);
  const invoice=rows[0];if(invoice.status!=="posted")throw fail("SUPPLIER_INVOICE_MUST_BE_POSTED_BEFORE_REVIEW",409);
  if(invoice.createdBy===userId)throw fail("SUPPLIER_INVOICE_MAKER_CANNOT_APPROVE_OWN_INVOICE",403);
  if(invoice.approvalStatus!=="pending"){if(invoice.approvalStatus===input.decision&&invoice.approvalReviewedBy===userId)return {invoiceId,approvalStatus:invoice.approvalStatus,replayed:true};throw fail("SUPPLIER_INVOICE_ALREADY_REVIEWED",409);}
  await sequelize.query(`UPDATE finance.supplier_invoices SET approval_status=:decision,approval_reviewed_by=:userId,approval_reviewed_at=now(),approval_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:invoiceId`,{replacements:{tenantId,invoiceId,userId,decision:input.decision,note},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_approval_events(tenant_id,invoice_id,actor_user_id,decision,note) VALUES(:tenantId,:invoiceId,:userId,:decision,:note)`,{replacements:{tenantId,invoiceId,userId,decision:input.decision,note},transaction:tx});
  return {invoiceId,approvalStatus:input.decision,replayed:false};
 });
}

export async function listSupplierInvoices(tenantId:string,input:{status?:string;limit?:number}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT i.id,i.invoice_number AS "invoiceNumber",
  i.invoice_date AS "invoiceDate",i.due_date AS "dueDate",i.currency_code AS "currencyCode",
  i.subtotal_minor AS "subtotalMinor",i.input_tax_minor AS "inputTaxMinor",i.total_minor AS "totalMinor",
  i.status,i.approval_status AS "approvalStatus",i.approval_reviewed_at AS "approvalReviewedAt",s.name AS "supplierName",i.warehouse_id AS "warehouseId",
  COALESCE(SUM(p.amount_minor),0)::text AS "paidMinor",
  (i.total_minor-COALESCE(SUM(p.amount_minor),0))::text AS "outstandingMinor"
  FROM finance.supplier_invoices i JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
  LEFT JOIN finance.supplier_payments p ON p.invoice_id=i.id AND p.tenant_id=i.tenant_id
  WHERE i.tenant_id=:tenantId AND (:status IS NULL OR i.status=:status)
  GROUP BY i.id,s.name ORDER BY i.invoice_date DESC,i.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,status:input.status??null,limit:input.limit??100},type:QueryTypes.SELECT,transaction:tx}));
}

export async function paySupplierInvoice(tenantId:string,userId:string,input:{
 invoiceId:string;paymentDate:string;amountMinor:string;paymentAccountCode:string;reference?:string|null;idempotencyKey:string;
 tdsBaseMinor?:string;tdsSection?:string;tdsRateBasisPoints?:number;tdsAccountCode?:string;tdsCertificateNumber?:string;tdsRuleId?:string;tdsRuleSnapshot?:Record<string,unknown>;
}){
 const tdsBase=BigInt(input.tdsBaseMinor??"0"),tdsRate=BigInt(input.tdsRateBasisPoints??0);
 const tdsSection=String(input.tdsSection??"").trim(),tdsCertificate=String(input.tdsCertificateNumber??"").trim();
 if(tdsBase<0n||tdsBase>BigInt(input.amountMinor)||tdsRate<0n||tdsRate>10000n)throw fail("SUPPLIER_TDS_INPUT_INVALID",400);
 if(tdsBase===0n&&(tdsRate!==0n||tdsSection||tdsCertificate))throw fail("SUPPLIER_TDS_METADATA_WITHOUT_BASE",400);
 if(tdsBase>0n&&(!tdsSection||tdsRate<=0n)&&!(input.tdsRuleId&&input.tdsCertificateNumber&&tdsRate===0n))throw fail("SUPPLIER_TDS_SECTION_AND_RATE_REQUIRED",400);
 const tdsMinor=(tdsBase*tdsRate+5000n)/10000n;
 if(tdsBase>0n&&tdsMinor===0n&&!(input.tdsRuleId&&input.tdsCertificateNumber&&tdsRate===0n))throw fail("SUPPLIER_TDS_ROUNDS_TO_ZERO",400);
 if(tdsMinor>=BigInt(input.amountMinor))throw fail("SUPPLIER_TDS_MUST_BE_LESS_THAN_GROSS_PAYMENT",400);
 const requestFingerprint=createHash("sha256").update(JSON.stringify({invoiceId:input.invoiceId,paymentDate:input.paymentDate,
  amountMinor:input.amountMinor,paymentAccountCode:input.paymentAccountCode,reference:input.reference??null,
  tdsBaseMinor:tdsBase.toString(),tdsRateBasisPoints:tdsRate.toString(),tdsSection,tdsCertificateNumber:tdsCertificate})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const prior=await sequelize.query<any>(`SELECT id,journal_entry_id AS "journalEntryId",request_fingerprint AS "requestFingerprint"
   FROM finance.supplier_payments
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].requestFingerprint&&prior[0].requestFingerprint!==requestFingerprint)throw fail("SUPPLIER_PAYMENT_IDEMPOTENCY_CONFLICT",409);return {...prior[0],replayed:true};}
  const invoices=await sequelize.query<any>(`SELECT * FROM finance.supplier_invoices
   WHERE tenant_id=:tenantId AND id=:id AND status IN ('posted','partially_paid') FOR UPDATE`,
   {replacements:{tenantId,id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!invoices.length)throw fail("POSTED_SUPPLIER_INVOICE_NOT_FOUND",404);
  const invoice=invoices[0];
  if(invoice.approval_status!=="approved")throw fail("SUPPLIER_INVOICE_APPROVAL_REQUIRED",409);
  const openMatchExceptions=await sequelize.query<any>("SELECT id FROM finance.supplier_invoice_match_exceptions WHERE tenant_id=:tenantId AND invoice_id=:id AND status<>'accepted' LIMIT 1",{replacements:{tenantId,id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(openMatchExceptions.length)throw fail("SUPPLIER_INVOICE_MATCH_EXCEPTIONS_UNRESOLVED",409);
  const incompleteThreeWay=await sequelize.query<any>("SELECT l.id FROM finance.supplier_invoice_lines l LEFT JOIN LATERAL(SELECT sum(m.matched_quantity) AS matched_quantity FROM procurement.supplier_invoice_receipt_matches m WHERE m.tenant_id=l.tenant_id AND m.invoice_line_id=l.id) grn ON true WHERE l.tenant_id=:tenantId AND l.invoice_id=:id AND ((l.purchase_order_line_id IS NOT NULL AND COALESCE(l.matched_quantity,0)<COALESCE(l.invoice_quantity,0)) OR (grn.matched_quantity IS NOT NULL AND COALESCE(grn.matched_quantity,0)<COALESCE(l.invoice_quantity,0))) LIMIT 1",{replacements:{tenantId,id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(incompleteThreeWay.length)throw fail("SUPPLIER_INVOICE_THREE_WAY_MATCH_INCOMPLETE",409);
  const unappliedVariance=await sequelize.query<any>("SELECT id FROM finance.supplier_invoice_lines WHERE tenant_id=:tenantId AND invoice_id=:id AND COALESCE(variance_minor,0)<>0 AND variance_status<>'applied' LIMIT 1",{replacements:{tenantId,id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(unappliedVariance.length)throw fail("SUPPLIER_INVOICE_COST_VARIANCE_MUST_BE_APPLIED_BEFORE_PAYMENT",409);

  const paid=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text AS paid,
   COALESCE(SUM(carrying_ap_minor),0)::text AS carrying_paid,
   (SELECT COALESCE(SUM(total_minor),0)::text FROM finance.supplier_credit_notes
    WHERE tenant_id=:tenantId AND supplier_invoice_id=:id AND status='posted') AS credited,
   (SELECT COALESCE(SUM(functional_total_minor),0)::text FROM finance.supplier_credit_notes
    WHERE tenant_id=:tenantId AND supplier_invoice_id=:id AND status='posted') AS carrying_credited
   FROM finance.supplier_payments WHERE tenant_id=:tenantId AND invoice_id=:id`,{replacements:{tenantId,id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  const amount=BigInt(input.amountMinor),remaining=BigInt(invoice.total_minor)-BigInt(paid[0].paid)-BigInt(paid[0].credited);
  if(amount<=0n||amount>remaining)throw fail("SUPPLIER_PAYMENT_EXCEEDS_OUTSTANDING",409);
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const functionalCurrency=String(settings[0]?.functional_currency_code??"").trim();if(!functionalCurrency)throw fail("FINANCE_NOT_INITIALIZED",409);
  const fx=await fxRate283(tx,tenantId,String(invoice.currency_code).trim(),functionalCurrency,input.paymentDate);
  const functionalAmount=BigInt(convertMinor283(input.amountMinor,fx.rate)),functionalTotal=BigInt(invoice.functional_total_minor??invoice.total_minor);
  const carryingRemaining=functionalTotal-BigInt(paid[0].carrying_paid)-BigInt(paid[0].carrying_credited);
  const prorated=(functionalTotal*amount+BigInt(invoice.total_minor)/2n)/BigInt(invoice.total_minor);
  const carryingAp=amount===remaining?carryingRemaining:(prorated>carryingRemaining?carryingRemaining:prorated);
  const fxDifference=functionalAmount-carryingAp;if(functionalAmount<=0n||carryingAp<=0n)throw fail("INVALID_FUNCTIONAL_PAYMENT_AMOUNT",400);
  const map=await accountMap(tx,tenantId);const paymentAccount=map.get(input.paymentAccountCode);
  if(!paymentAccount)throw fail("PAYMENT_ACCOUNT_NOT_FOUND",404);
  const accountRows=await sequelize.query<any>(`SELECT account_type FROM finance.accounts
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:paymentAccount},type:QueryTypes.SELECT,transaction:tx});
  if(accountRows[0]?.account_type!=="asset")throw fail("SUPPLIER_PAYMENT_ACCOUNT_MUST_BE_ASSET",400);
  const tdsAccountCode=input.tdsAccountCode??null;
  let tdsAccountId:string|null=null;
  if(tdsMinor>0n){
   const account=map.get(String(tdsAccountCode??""));
   if(!account)throw fail("SUPPLIER_TDS_LIABILITY_ACCOUNT_REQUIRED",400);
   const tdsAccountRows=await sequelize.query<any>(`SELECT account_type FROM finance.accounts
    WHERE tenant_id=:tenantId AND id=:id AND is_active=true`,
    {replacements:{tenantId,id:account},type:QueryTypes.SELECT,transaction:tx});
   if(tdsAccountRows[0]?.account_type!=="liability")throw fail("SUPPLIER_TDS_ACCOUNT_MUST_BE_LIABILITY",400);
   tdsAccountId=account;
  }else if(tdsAccountCode)throw fail("SUPPLIER_TDS_ACCOUNT_WITHOUT_TDS",400);
  const functionalTds=BigInt(convertMinor283(tdsMinor.toString(),fx.rate));
  const bankNet=functionalAmount-functionalTds;
  if(tdsMinor>0n&&functionalTds<=0n)throw fail("SUPPLIER_TDS_FUNCTIONAL_AMOUNT_ROUNDS_TO_ZERO",409);
  if(bankNet<0n)throw fail("SUPPLIER_TDS_EXCEEDS_FUNCTIONAL_PAYMENT",409);
  const number=await sequelize.query<any>(`INSERT INTO finance.supplier_payments
   (tenant_id,invoice_id,payment_date,amount_minor,currency_code,payment_account_id,reference,idempotency_key,
    functional_amount_minor,exchange_rate,exchange_rate_id,carrying_ap_minor,realized_fx_minor,created_by,
    request_fingerprint,tds_section,tds_rate_basis_points,tds_base_minor,tds_amount_minor,tds_functional_minor,
    tds_account_id,tds_certificate_number,tds_rule_id,tds_rule_snapshot)
   VALUES(:tenantId,:invoice,:date,:amount,:currency,:account,:reference,:key,
    :functionalAmount,:rate,:rateId,:carryingAp,:fxDifference,:userId,
    :fingerprint,:tdsSection,:tdsRate,:tdsBase,:tdsAmount,:tdsFunctional,:tdsAccount,:tdsCertificate,:tdsRuleId,CAST(:tdsRuleSnapshot AS jsonb))
   RETURNING id`,{replacements:{tenantId,invoice:input.invoiceId,date:input.paymentDate,amount:input.amountMinor,
    currency:invoice.currency_code,account:paymentAccount,reference:input.reference??null,key:input.idempotencyKey,functionalAmount:functionalAmount.toString(),rate:fx.rate,rateId:fx.rateId,carryingAp:carryingAp.toString(),fxDifference:fxDifference.toString(),userId,
    fingerprint:requestFingerprint,tdsSection:tdsBase>0n?tdsSection:null,tdsRate:tdsBase>0n?tdsRate.toString():null,
    tdsBase:tdsBase.toString(),tdsAmount:tdsMinor.toString(),tdsFunctional:functionalTds.toString(),
    tdsAccount:tdsAccountId,tdsCertificate:tdsCertificate||null,tdsRuleId:input.tdsRuleId??null,tdsRuleSnapshot:JSON.stringify(input.tdsRuleSnapshot??{})},
    type:QueryTypes.SELECT,transaction:tx});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.paymentDate,
   description:`Supplier payment ${input.invoiceId}`,reference:input.reference??null,currencyCode:functionalCurrency,
   sourceType:"supplier_payment",sourceId:number[0].id,lines:[
    {accountCode:"2000",debitMinor:carryingAp.toString(),creditMinor:"0",description:"Reduce supplier payable at carrying value"},
    ...(fxDifference>0n?[{accountCode:"5700",debitMinor:fxDifference.toString(),creditMinor:"0",description:"Realized foreign exchange loss"}]:[]),
    ...(fxDifference<0n?[{accountCode:"4210",debitMinor:"0",creditMinor:(-fxDifference).toString(),description:"Realized foreign exchange gain"}]:[]),
    {accountCode:input.paymentAccountCode,debitMinor:"0",creditMinor:bankNet.toString(),description:"Net supplier payment from bank/cash"},
    ...(functionalTds>0n?[{accountCode:String(tdsAccountCode),debitMinor:"0",creditMinor:functionalTds.toString(),description:"TDS withheld and payable to tax authority"}]:[])
   ],post:true});
  await sequelize.query(`UPDATE finance.supplier_payments SET journal_entry_id=:journal WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,journal:journal.id,id:number[0].id},transaction:tx});
  await sequelize.query(`UPDATE finance.supplier_invoices SET status=:status,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,status:amount+BigInt(paid[0].paid)+BigInt(paid[0].credited)===BigInt(invoice.total_minor)?"paid":"partially_paid",
    id:input.invoiceId},transaction:tx});
  return {id:number[0].id,journal,replayed:false};
 });
}
export async function createSettlement(tenantId:string,userId:string,input:{
 providerCode:string;settlementReference:string;settlementDate:string;currencyCode:string;
 grossMinor:string;refundMinor?:string;feeMinor:string;feeTaxMinor:string;bankAccountCode:string;
 items:{sourceType:"pos_tender"|"commerce_payment"|"pos_refund";sourceId:string;amountMinor?:string}[];
}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:settlement:${input.providerCode}:${input.settlementReference}`},transaction:tx});
  const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length||String(settings[0].functional_currency_code).trim()!==input.currencyCode)throw fail("SETTLEMENT_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY",409);
  const refundMinor=BigInt(input.refundMinor??"0");
  const clearingMinor=BigInt(input.grossMinor)-refundMinor;
  const net=clearingMinor-BigInt(input.feeMinor)-BigInt(input.feeTaxMinor);
  if(refundMinor<0n||refundMinor>BigInt(input.grossMinor))throw fail("SETTLEMENT_REFUNDS_EXCEED_GROSS",400);
  if(net<=0n)throw fail("SETTLEMENT_NET_MUST_BE_POSITIVE",400);
  if(!input.items.length)throw fail("SETTLEMENT_REQUIRES_SOURCE_ALLOCATIONS",400);
  const replayBatch=await sequelize.query<any>(`SELECT id FROM finance.settlement_batches
   WHERE tenant_id=:tenantId AND provider_code=:provider AND settlement_reference=:reference`,
   {replacements:{tenantId,provider:input.providerCode,reference:input.settlementReference},type:QueryTypes.SELECT,transaction:tx});
  const replayBatchId=replayBatch[0]?.id??null;
  let allocatedGross=0n,allocatedRefund=0n;const verified:any[]=[];const sourceKeys=new Set<string>();
  for(const item of input.items){
   const sourceKey=`${item.sourceType}:${item.sourceId}`;
   if(sourceKeys.has(sourceKey))throw fail("DUPLICATE_SETTLEMENT_SOURCE",400);
   sourceKeys.add(sourceKey);
   let source:any;
   if(item.sourceType==="pos_tender"){
    const rows=await sequelize.query<any>(`SELECT id,provider_code,provider_reference,amount_minor,currency_code,status,method
     FROM billing.tenders WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,
     {replacements:{tenantId,id:item.sourceId},type:QueryTypes.SELECT,transaction:tx});
    source=rows[0];if(!source||source.status!=="confirmed"||source.method==="cash")throw fail("CONFIRMED_NONCASH_POS_TENDER_REQUIRED",409);
   }else if(item.sourceType==="commerce_payment"){
    const rows=await sequelize.query<any>(`SELECT id,provider_code,provider_reference,amount_minor,currency_code,status
     FROM commerce.order_payments WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,
     {replacements:{tenantId,id:item.sourceId},type:QueryTypes.SELECT,transaction:tx});
    source=rows[0];if(!source||source.status!=="confirmed")throw fail("CONFIRMED_COMMERCE_PAYMENT_REQUIRED",409);
   }else{
    const rows=await sequelize.query<any>(`SELECT id,provider_code,provider_reference,amount_minor,currency_code,status
     FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,
     {replacements:{tenantId,id:item.sourceId},type:QueryTypes.SELECT,transaction:tx});
    source=rows[0];if(!source||source.status!=="confirmed")throw fail("CONFIRMED_PROVIDER_REFUND_REQUIRED",409);
   }
   if(source.provider_code!==input.providerCode||String(source.currency_code).trim()!==input.currencyCode)
    throw fail("SETTLEMENT_SOURCE_PROVIDER_OR_CURRENCY_MISMATCH",409);
   const sourceAmount=BigInt(source.amount_minor);
   const priorAllocations=await sequelize.query<any>(`SELECT COALESCE(sum(si.gross_minor),0)::text allocated
    FROM finance.settlement_items si
    WHERE si.tenant_id=:tenantId AND si.source_type=:sourceType AND si.source_id=:sourceId
     AND (:replayBatchId::uuid IS NULL OR si.batch_id<>:replayBatchId)`,
    {replacements:{tenantId,sourceType:item.sourceType,sourceId:item.sourceId,replayBatchId},type:QueryTypes.SELECT,transaction:tx});
   const alreadyAllocated=BigInt(priorAllocations[0].allocated);
   const allocation=item.amountMinor===undefined?sourceAmount-alreadyAllocated:BigInt(item.amountMinor);
   if(!/^\d{1,14}$/.test(String(allocation))||allocation<=0n||alreadyAllocated+allocation>sourceAmount)
    throw fail("SETTLEMENT_SOURCE_ALLOCATION_EXCEEDS_UNSETTLED_BALANCE",409);
   if(item.sourceType==="pos_refund")allocatedRefund+=allocation;else allocatedGross+=allocation;
   verified.push({sourceType:item.sourceType,sourceId:item.sourceId,amount:allocation.toString(),reference:source.provider_reference??null});
  }
  if(allocatedGross!==BigInt(input.grossMinor))throw fail("SETTLEMENT_GROSS_DOES_NOT_MATCH_ALLOCATED_PAYMENTS",409);
  if(allocatedRefund!==refundMinor)throw fail("SETTLEMENT_REFUNDS_DO_NOT_MATCH_ALLOCATED_REFUNDS",409);
  const map=await accountMap(tx,tenantId),bank=map.get(input.bankAccountCode);
  if(!bank)throw fail("BANK_ACCOUNT_NOT_FOUND",404);
  const bankRows=await sequelize.query<any>(`SELECT account_type,code FROM finance.accounts
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:bank},type:QueryTypes.SELECT,transaction:tx});
  if(bankRows[0]?.account_type!=="asset"||["1000","1020"].includes(bankRows[0]?.code))
   throw fail("SETTLEMENT_DESTINATION_MUST_BE_BANK_ACCOUNT",400);
  const existing=await sequelize.query<any>(`SELECT id,gross_minor,refund_minor,fee_minor,fee_tax_minor,net_minor,status,currency_code,bank_account_id
   FROM finance.settlement_batches WHERE tenant_id=:tenantId AND provider_code=:provider AND settlement_reference=:reference`,
   {replacements:{tenantId,provider:input.providerCode,reference:input.settlementReference},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){
   const b=existing[0];
   if(String(b.gross_minor)!==input.grossMinor||String(b.refund_minor)!==refundMinor.toString()||String(b.fee_minor)!==input.feeMinor||
    String(b.fee_tax_minor)!==input.feeTaxMinor||String(b.currency_code).trim()!==input.currencyCode||
    b.bank_account_id!==bank)
    throw fail("SETTLEMENT_REFERENCE_ALREADY_USED",409);
   const priorItems=await sequelize.query<any>(`SELECT source_type,source_id,gross_minor::text AS amount FROM finance.settlement_items
    WHERE tenant_id=:tenantId AND batch_id=:batch`,{replacements:{tenantId,batch:b.id},type:QueryTypes.SELECT,transaction:tx});
   const expected=verified.map(x=>`${x.sourceType}:${x.sourceId}:${x.amount}`).sort();
   const actual=priorItems.map(x=>`${x.source_type}:${x.source_id}:${x.amount}`).sort();
   if(expected.length!==actual.length||expected.some((x,i)=>x!==actual[i]))throw fail("SETTLEMENT_REFERENCE_ALREADY_USED",409);
   return {id:b.id,status:b.status,netMinor:String(b.net_minor),replayed:true};
  }
  const rows=await sequelize.query<any>(`INSERT INTO finance.settlement_batches
   (tenant_id,provider_code,settlement_reference,settlement_date,currency_code,gross_minor,refund_minor,fee_minor,fee_tax_minor,net_minor,bank_account_id,created_by)
   VALUES(:tenantId,:provider,:reference,:date,:currency,:gross,:refund,:fee,:feeTax,:net,:bank,:userId)
   RETURNING id,status,net_minor AS "netMinor"`,
   {replacements:{tenantId,provider:input.providerCode,reference:input.settlementReference,date:input.settlementDate,
    currency:input.currencyCode,gross:input.grossMinor,refund:refundMinor.toString(),fee:input.feeMinor,feeTax:input.feeTaxMinor,net:net.toString(),bank,userId},
    type:QueryTypes.SELECT,transaction:tx});
  for(const item of verified)await sequelize.query(`INSERT INTO finance.settlement_items
   (tenant_id,batch_id,source_type,source_id,gross_minor,provider_reference)
   VALUES(:tenantId,:batch,:type,:source,:amount,:reference)`,
   {replacements:{tenantId,batch:rows[0].id,type:item.sourceType,source:item.sourceId,amount:item.amount,reference:item.reference},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listSettlements(tenantId:string,input:{status?:string;limit?:number}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT b.id,b.provider_code AS "providerCode",
  b.settlement_reference AS "settlementReference",b.settlement_date AS "settlementDate",
  b.currency_code AS "currencyCode",b.gross_minor AS "grossMinor",b.refund_minor AS "refundMinor",b.fee_minor AS "feeMinor",
  b.fee_tax_minor AS "feeTaxMinor",b.net_minor AS "netMinor",b.status,
  COUNT(si.id)::integer AS "paymentCount",b.journal_entry_id AS "journalEntryId"
  FROM finance.settlement_batches b LEFT JOIN finance.settlement_items si
   ON si.batch_id=b.id AND si.tenant_id=b.tenant_id
  WHERE b.tenant_id=:tenantId AND (:status IS NULL OR b.status=:status)
  GROUP BY b.id ORDER BY b.settlement_date DESC,b.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,status:input.status??null,limit:input.limit??100},type:QueryTypes.SELECT,transaction:tx}));
}

export async function reconcileSettlement(tenantId:string,userId:string,batchId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT * FROM finance.settlement_batches
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:batchId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SETTLEMENT_BATCH_NOT_FOUND",404);
  if(rows[0].status==="reconciled")return {id:batchId,status:"reconciled",replayed:true};
  const b=rows[0];
  const accounts=await sequelize.query<any>(`SELECT code FROM finance.accounts WHERE tenant_id=:tenantId AND id=:bank`,
   {replacements:{tenantId,bank:b.bank_account_id},type:QueryTypes.SELECT,transaction:tx});
  const bankCode=accounts[0]?.code;if(!bankCode)throw fail("SETTLEMENT_BANK_ACCOUNT_NOT_FOUND",404);
  const clearingMinor=(BigInt(b.gross_minor)-BigInt(b.refund_minor??0)).toString();
  const lines:JournalLine[]=[
   {accountCode:bankCode,debitMinor:b.net_minor,creditMinor:"0",description:"Net provider settlement"}
  ];
  if(BigInt(b.fee_minor)>0n)lines.push({accountCode:"5200",debitMinor:b.fee_minor,creditMinor:"0",description:"Payment processing fee"});
  if(BigInt(b.fee_tax_minor)>0n)lines.push({accountCode:"1300",debitMinor:b.fee_tax_minor,creditMinor:"0",description:"GST on processing fee"});
  lines.push({accountCode:"1020",debitMinor:"0",creditMinor:clearingMinor,description:"Clear net PSP receivable after provider refunds"});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(b.settlement_date).slice(0,10),
   description:`PSP settlement ${b.provider_code} ${b.settlement_reference}`,reference:b.settlement_reference,
   sourceType:"settlement",sourceId:batchId,currencyCode:b.currency_code,lines,post:true});
  await sequelize.query(`UPDATE finance.settlement_batches SET status='reconciled',journal_entry_id=:journal
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,journal:journal.id,id:batchId},transaction:tx});
  return {id:batchId,status:"reconciled",journal,replayed:false};
 });
}
export async function reconcileProviderStatementBatch(tenantId:string,userId:string,batchId:string,input:{
 settlementDate:string;bankAccountCode:string;bankDepositReference:string;reportedNetPayoutMinor:string;
 bankDepositAmountMinor:string;feeMinor:string;feeTaxMinor:string;
}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:provider-statement-reconcile:${batchId}`},transaction:tx});
  const batches=await sequelize.query<any>(`SELECT * FROM billing.provider_settlement_batches
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:batchId},type:QueryTypes.SELECT,transaction:tx});
  if(!batches.length)throw fail("SETTLEMENT_BATCH_NOT_FOUND",404);
  const sourceBatch=batches[0];
  if(sourceBatch.reconciliation_status==="reconciled"){
   const same=String(sourceBatch.bank_account_code)===input.bankAccountCode&&String(sourceBatch.bank_deposit_reference)===input.bankDepositReference&&
    String(sourceBatch.reported_net_payout_minor)===input.reportedNetPayoutMinor&&String(sourceBatch.settlement_date).slice(0,10)===input.settlementDate&&
    String(sourceBatch.fee_minor)===BigInt(input.feeMinor).toString()&&String(sourceBatch.fee_tax_minor)===BigInt(input.feeTaxMinor).toString()&&
    String(sourceBatch.bank_deposit_amount_minor)===input.bankDepositAmountMinor;
   if(!same)throw fail("PROVIDER_SETTLEMENT_ALREADY_RECONCILED_WITH_DIFFERENT_EVIDENCE",409);
   return {batchId,financeSettlementBatchId:sourceBatch.finance_settlement_batch_id,status:"reconciled",netMinor:String(sourceBatch.calculated_net_payout_minor),replayed:true,bankEvidence:"operator_attested_reference"};
  }
  const entries=await sequelize.query<any>(`SELECT e.line_number,e.provider_reference,e.direction,e.amount_minor,e.currency_code,
   CASE WHEN r.id IS NOT NULL THEN 'resolved' ELSE e.match_status END AS effective_match_status,
   COALESCE(r.owner_type,e.owner_type) AS owner_type,COALESCE(r.owner_id,e.owner_id) AS owner_id,
   r.id AS resolution_id,r.decision_note AS resolution_note,r.evidence_reference AS resolution_evidence_reference
   FROM billing.provider_settlement_entries e LEFT JOIN billing.provider_settlement_entry_resolutions r
    ON r.entry_id=e.id AND r.tenant_id=e.tenant_id
   WHERE e.tenant_id=:tenantId AND e.batch_id=:id ORDER BY e.line_number FOR SHARE OF e`,
   {replacements:{tenantId,id:batchId},type:QueryTypes.SELECT,transaction:tx});
  if(!entries.length||entries.some((e:any)=>!(e.effective_match_status==="matched"||e.effective_match_status==="resolved")||!e.owner_id||!e.owner_type))throw fail("PROVIDER_STATEMENT_HAS_UNRESOLVED_LINES",409);
  const currencies=new Set(entries.map((e:any)=>String(e.currency_code).trim().toUpperCase()));
  if(currencies.size!==1)throw fail("SETTLEMENT_CURRENCY_MISMATCH",409);
  const currencyCode=[...currencies][0]!;let gross=0n,refunds=0n;const allocations:any[]=[];const allocationKeys=new Set<string>();
  for(const e of entries){
   const isRefund=e.owner_type==="refund";
   if((e.direction==="debit")!==isRefund)throw fail("PROVIDER_STATEMENT_DIRECTION_OWNER_MISMATCH",409);
   const sourceRows=isRefund?await sequelize.query<any>(`SELECT id,provider_code,provider_reference,amount_minor,currency_code,status
    FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,{replacements:{tenantId,id:e.owner_id},type:QueryTypes.SELECT,transaction:tx}):
    await sequelize.query<any>(`SELECT id,provider_code,provider_reference,amount_minor,currency_code,status,method
    FROM billing.tenders WHERE tenant_id=:tenantId AND id=:id FOR SHARE`,{replacements:{tenantId,id:e.owner_id},type:QueryTypes.SELECT,transaction:tx});
   const source=sourceRows[0];
   if(!source||source.status!=="confirmed"||(!isRefund&&source.method==="cash")||source.provider_code!==sourceBatch.provider_code||
    (!e.resolution_id&&String(source.provider_reference??"")!==String(e.provider_reference))||
    (e.resolution_id&&(!e.resolution_note||!e.resolution_evidence_reference))||String(source.amount_minor)!==String(e.amount_minor)||
    String(source.currency_code).trim().toUpperCase()!==currencyCode)throw fail("PROVIDER_STATEMENT_SOURCE_CHANGED_SINCE_IMPORT",409);
   const amount=BigInt(source.amount_minor);const allocationKey=`${isRefund?"pos_refund":"pos_tender"}:${source.id}`;
   if(allocationKeys.has(allocationKey))throw fail("DUPLICATE_PROVIDER_SETTLEMENT_ALLOCATION",409);
   allocationKeys.add(allocationKey);if(isRefund)refunds+=amount;else gross+=amount;
   allocations.push({sourceType:isRefund?"pos_refund":"pos_tender",sourceId:source.id,amount:amount.toString(),reference:source.provider_reference??null});
  }
  const fee=BigInt(input.feeMinor),feeTax=BigInt(input.feeTaxMinor);
  if(fee<0n||feeTax<0n||refunds>gross)throw fail("INVALID_SETTLEMENT_DEDUCTIONS",400);
  const clearing=gross-refunds,net=clearing-fee-feeTax;
  if(net<=0n)throw fail("SETTLEMENT_NET_MUST_BE_POSITIVE",400);
  if(BigInt(input.reportedNetPayoutMinor)!==net||BigInt(input.bankDepositAmountMinor)!==net)
   throw fail("BANK_AND_PROVIDER_PAYOUT_MUST_MATCH_CALCULATED_NET",409);
  const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
  const functionalCurrencyCode=String(settings[0].functional_currency_code).trim().toUpperCase();
  let fxRate="1",fxRateId:string|null=null,fxSource="identity";
  if(currencyCode!==functionalCurrencyCode){
   const rates=await sequelize.query<any>(`SELECT id,rate::text,source FROM finance.exchange_rates
    WHERE tenant_id=:tenantId AND base_currency_code=:base AND quote_currency_code=:quote
     AND effective_on<=:date::date ORDER BY effective_on DESC,created_at DESC LIMIT 1`,
    {replacements:{tenantId,base:currencyCode,quote:functionalCurrencyCode,date:input.settlementDate},type:QueryTypes.SELECT,transaction:tx});
   if(!rates.length)throw fail("SETTLEMENT_FX_RATE_NOT_FOUND_FOR_DATE",409);
   fxRate=String(rates[0].rate);fxRateId=String(rates[0].id);fxSource=String(rates[0].source);
  }
  const functionalGross=BigInt(convertMinor283(gross.toString(),fxRate));
  const functionalRefunds=BigInt(convertMinor283(refunds.toString(),fxRate));
  const functionalFee=BigInt(convertMinor283(fee.toString(),fxRate));
  const functionalFeeTax=BigInt(convertMinor283(feeTax.toString(),fxRate));
  const functionalBank=BigInt(convertMinor283(input.bankDepositAmountMinor,fxRate));
  const functionalClearing=functionalGross-functionalRefunds;
  if(functionalClearing<=0n||functionalBank<=0n)throw fail("SETTLEMENT_FUNCTIONAL_NET_MUST_BE_POSITIVE",409);
  // Balance independent minor-unit rounding explicitly through realized FX gain/loss.
  const functionalFxAdjustment=functionalClearing-(functionalBank+functionalFee+functionalFeeTax);
  const map=await accountMap(tx,tenantId),bank=map.get(input.bankAccountCode);if(!bank)throw fail("BANK_ACCOUNT_NOT_FOUND",404);
  const bankRows=await sequelize.query<any>(`SELECT account_type,code FROM finance.accounts WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:bank},type:QueryTypes.SELECT,transaction:tx});
  if(bankRows[0]?.account_type!=="asset"||["1000","1020"].includes(bankRows[0]?.code))throw fail("SETTLEMENT_DESTINATION_MUST_BE_BANK_ACCOUNT",400);
  const prior=await sequelize.query<any>(`SELECT * FROM finance.settlement_batches WHERE tenant_id=:tenantId AND provider_code=:provider
   AND settlement_reference=:reference FOR UPDATE`,{replacements:{tenantId,provider:sourceBatch.provider_code,reference:sourceBatch.statement_reference},type:QueryTypes.SELECT,transaction:tx});
  let financeBatchId:string;
  if(prior.length){
   const b=prior[0];if(String(b.gross_minor)!==gross.toString()||String(b.refund_minor??0)!==refunds.toString()||
    String(b.fee_minor)!==fee.toString()||String(b.fee_tax_minor)!==feeTax.toString()||String(b.net_minor)!==net.toString()||
    String(b.currency_code).trim().toUpperCase()!==currencyCode||b.bank_account_id!==bank||String(b.settlement_date).slice(0,10)!==input.settlementDate)throw fail("SETTLEMENT_REFERENCE_ALREADY_USED",409);
   const priorItems=await sequelize.query<any>(`SELECT source_type,source_id FROM finance.settlement_items WHERE tenant_id=:tenantId AND batch_id=:batch`,
    {replacements:{tenantId,batch:b.id},type:QueryTypes.SELECT,transaction:tx});
   const expected=allocations.map(x=>`${x.sourceType}:${x.sourceId}`).sort(),actual=priorItems.map(x=>`${x.source_type}:${x.source_id}`).sort();
   if(expected.length!==actual.length||expected.some((x,i)=>x!==actual[i]))throw fail("SETTLEMENT_REFERENCE_ALREADY_USED",409);
   financeBatchId=b.id;
   if(b.status==="reconciled"){
    if(currencyCode!==functionalCurrencyCode)throw fail("SETTLEMENT_REFERENCE_ALREADY_RECONCILED_WITHOUT_FX_SNAPSHOT",409);
    await sequelize.query(`UPDATE billing.provider_settlement_batches SET functional_currency_code=:functionalCurrency,fx_rate=:fxRate,fx_rate_id=:fxRateId,fx_source=:fxSource,functional_gross_minor=:functionalGross,functional_refund_minor=:functionalRefunds,functional_fee_minor=:functionalFee,functional_fee_tax_minor=:functionalFeeTax,functional_net_minor=:functionalNet,functional_fx_adjustment_minor=:functionalFxAdjustment,reconciliation_status='reconciled',settlement_date=:date,
     bank_account_code=:bankCode,bank_deposit_reference=:deposit,reported_net_payout_minor=:reported,bank_deposit_amount_minor=:bankAmount,calculated_net_payout_minor=:calculated,
     fee_minor=:fee,fee_tax_minor=:feeTax,finance_settlement_batch_id=:financeBatch,reconciled_by=:actor,reconciled_at=now()
     WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:batchId,date:input.settlementDate,bankCode:input.bankAccountCode,
      deposit:input.bankDepositReference,reported:input.reportedNetPayoutMinor,bankAmount:input.bankDepositAmountMinor,calculated:net.toString(),fee:fee.toString(),feeTax:feeTax.toString(),functionalCurrency:functionalCurrencyCode,fxRate,fxRateId,fxSource,functionalGross:functionalGross.toString(),functionalRefunds:functionalRefunds.toString(),functionalFee:functionalFee.toString(),functionalFeeTax:functionalFeeTax.toString(),functionalNet:functionalBank.toString(),functionalFxAdjustment:functionalFxAdjustment.toString(),financeBatch:financeBatchId,actor:userId},transaction:tx});
    return {batchId,financeSettlementBatchId:financeBatchId,status:"reconciled",netMinor:net.toString(),replayed:true};
   }
  }else{
   const created=await sequelize.query<any>(`INSERT INTO finance.settlement_batches
    (tenant_id,provider_code,settlement_reference,settlement_date,currency_code,gross_minor,refund_minor,fee_minor,fee_tax_minor,net_minor,bank_account_id,created_by)
    VALUES(:tenantId,:provider,:reference,:date,:currency,:gross,:refund,:fee,:feeTax,:net,:bank,:actor) RETURNING id`,
    {replacements:{tenantId,provider:sourceBatch.provider_code,reference:sourceBatch.statement_reference,date:input.settlementDate,currency:currencyCode,
     gross:gross.toString(),refund:refunds.toString(),fee:fee.toString(),feeTax:feeTax.toString(),net:net.toString(),bank,actor:userId},type:QueryTypes.SELECT,transaction:tx});
   financeBatchId=created[0].id;
   for(const a of allocations)await sequelize.query(`INSERT INTO finance.settlement_items
    (tenant_id,batch_id,source_type,source_id,gross_minor,provider_reference)
    VALUES(:tenantId,:batch,:type,:source,:amount,:reference)`,{replacements:{tenantId,batch:financeBatchId,type:a.sourceType,source:a.sourceId,amount:a.amount,reference:a.reference},transaction:tx});
  }
  const lines:JournalLine[]=[{accountCode:input.bankAccountCode,debitMinor:functionalBank.toString(),creditMinor:"0",description:"Verified net provider bank payout in functional currency"}];
  if(functionalFee>0n)lines.push({accountCode:"5200",debitMinor:functionalFee.toString(),creditMinor:"0",description:"Provider processing fee in functional currency"});
  if(functionalFeeTax>0n)lines.push({accountCode:"1300",debitMinor:functionalFeeTax.toString(),creditMinor:"0",description:"GST on provider processing fee in functional currency"});
  if(functionalFxAdjustment>0n)lines.push({accountCode:"5700",debitMinor:functionalFxAdjustment.toString(),creditMinor:"0",description:"Realized FX loss on provider settlement rounding"});
  if(functionalFxAdjustment<0n)lines.push({accountCode:"4210",debitMinor:"0",creditMinor:(-functionalFxAdjustment).toString(),description:"Realized FX gain on provider settlement rounding"});
  lines.push({accountCode:"1020",debitMinor:"0",creditMinor:functionalClearing.toString(),description:"Clear PSP receivable net of confirmed refunds"});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.settlementDate,
   description:`Provider settlement ${sourceBatch.provider_code} ${sourceBatch.statement_reference}`,reference:sourceBatch.statement_reference,
   sourceType:"settlement",sourceId:financeBatchId,currencyCode:functionalCurrencyCode,lines,post:true});
  await sequelize.query(`UPDATE finance.settlement_batches SET status='reconciled',journal_entry_id=:journal WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,journal:journal.id,id:financeBatchId},transaction:tx});
  await sequelize.query(`UPDATE billing.provider_settlement_batches SET functional_currency_code=:functionalCurrency,fx_rate=:fxRate,fx_rate_id=:fxRateId,fx_source=:fxSource,functional_gross_minor=:functionalGross,functional_refund_minor=:functionalRefunds,functional_fee_minor=:functionalFee,functional_fee_tax_minor=:functionalFeeTax,functional_net_minor=:functionalNet,functional_fx_adjustment_minor=:functionalFxAdjustment,reconciliation_status='reconciled',settlement_date=:date,
   bank_account_code=:bankCode,bank_deposit_reference=:deposit,reported_net_payout_minor=:reported,bank_deposit_amount_minor=:bankAmount,calculated_net_payout_minor=:calculated,
   fee_minor=:fee,fee_tax_minor=:feeTax,finance_settlement_batch_id=:financeBatch,reconciled_by=:actor,reconciled_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:batchId,date:input.settlementDate,bankCode:input.bankAccountCode,
    deposit:input.bankDepositReference,reported:input.reportedNetPayoutMinor,bankAmount:input.bankDepositAmountMinor,calculated:net.toString(),fee:fee.toString(),feeTax:feeTax.toString(),functionalCurrency:functionalCurrencyCode,fxRate,fxRateId,fxSource,functionalGross:functionalGross.toString(),functionalRefunds:functionalRefunds.toString(),functionalFee:functionalFee.toString(),functionalFeeTax:functionalFeeTax.toString(),functionalNet:functionalBank.toString(),functionalFxAdjustment:functionalFxAdjustment.toString(),financeBatch:financeBatchId,actor:userId},transaction:tx});
  return {batchId,financeSettlementBatchId:financeBatchId,status:"reconciled",netMinor:net.toString(),currencyCode,journal,replayed:false,
   bankEvidence:"operator_attested_reference"};
 });
}

export async function postInventoryValuation(tenantId:string,userId:string,input:{
 warehouseId:string;valuationDate:string;method:"weighted_average"|"fifo_import"|"manual";
 currencyCode:string;lines:{variantId:string;quantity:string;unitCostMinor:string}[];
}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:inventory-valuation:${input.warehouseId}:${input.valuationDate}`},transaction:tx});
  if(!input.lines.length)throw fail("VALUATION_REQUIRES_LINES",400);
  const wh=await sequelize.query<any>(`SELECT w.id,w.store_id,s.currency_code FROM store.warehouses w
   JOIN store.stores s ON s.id=w.store_id AND s.tenant_id=w.tenant_id
   WHERE w.tenant_id=:tenantId AND w.id=:id`,
   {replacements:{tenantId,id:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
  if(!wh.length)throw fail("WAREHOUSE_NOT_FOUND",404);
  if(String(wh[0].currency_code).trim()!==input.currencyCode)throw fail("VALUATION_CURRENCY_MUST_MATCH_STORE",409);
  const settings=await sequelize.query<any>(`SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length||String(settings[0].functional_currency_code).trim()!==input.currencyCode)
   throw fail("VALUATION_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY",409);
  const stock=await sequelize.query<any>(`SELECT variant_id,COALESCE(SUM(on_hand),0)::numeric(18,3)::text quantity
   FROM inventory.stock_balances WHERE tenant_id=:tenantId AND warehouse_id=:warehouse
   GROUP BY variant_id HAVING SUM(on_hand)>0`,{replacements:{tenantId,warehouse:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
  const stockMap=new Map(stock.map((x:any)=>[x.variant_id,quantityToMilli(String(x.quantity))] as const));
  const seen=new Set<string>();
  for(const line of input.lines){
   if(seen.has(line.variantId))throw fail("DUPLICATE_VALUATION_VARIANT",400);
   seen.add(line.variantId);
   const expected=stockMap.get(line.variantId);
   if(expected===undefined||expected!==quantityToMilli(line.quantity))throw fail("VALUATION_QUANTITY_MUST_MATCH_WAREHOUSE_STOCK",409);
  }
  if(seen.size!==stockMap.size)throw fail("VALUATION_MUST_INCLUDE_EVERY_STOCK_VARIANT",409);
  let total=0n;const values=input.lines.map(l=>{
   if(!/^\d{1,12}(\.\d{1,3})?$/.test(l.quantity))throw fail("INVALID_VALUATION_QUANTITY",400);
   const value=BigInt(calculateValuationMinor(l.quantity,l.unitCostMinor));
   const max=9223372036854775807n;
   if(value>max||total+value>max)throw fail("INVENTORY_VALUATION_EXCEEDS_LEDGER_LIMIT",400);
   total+=value;return {...l,value:value.toString()};
  });
  const snapshot=await sequelize.query<any>(`INSERT INTO finance.inventory_valuation_snapshots
   (tenant_id,warehouse_id,valuation_date,method,currency_code,total_value_minor,created_by)
   VALUES(:tenantId,:warehouse,:date,:method,:currency,:total,:userId)
   RETURNING id,status,total_value_minor AS "totalValueMinor"`,
   {replacements:{tenantId,warehouse:input.warehouseId,date:input.valuationDate,method:input.method,currency:input.currencyCode,total:total.toString(),userId},
    type:QueryTypes.SELECT,transaction:tx});
  for(const l of values)await sequelize.query(`INSERT INTO finance.inventory_valuation_lines
   (tenant_id,snapshot_id,variant_id,quantity,unit_cost_minor,value_minor)
   VALUES(:tenantId,:snapshot,:variant,:quantity,:unit,:value)`,
   {replacements:{tenantId,snapshot:snapshot[0].id,variant:l.variantId,quantity:l.quantity,unit:l.unitCostMinor,value:l.value},transaction:tx});
  const map=await accountMap(tx,tenantId),inventory=map.get("1200"),adjustment=map.get("5100");
  const current=await sequelize.query<any>(`SELECT COALESCE(SUM(CASE WHEN j.status='posted' THEN l.debit_minor-l.credit_minor ELSE 0 END),0)::text AS balance
   FROM finance.journal_lines l JOIN finance.journal_entries j ON j.id=l.journal_entry_id AND j.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.account_id=:account AND l.warehouse_id=:warehouse`,
   {replacements:{tenantId,account:inventory,warehouse:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
  const delta=total-BigInt(current[0].balance);
  if(delta!==0n){
   const journalLines:JournalLine[]=delta>0n?[
    {accountCode:"1200",storeId:wh[0].store_id,warehouseId:input.warehouseId,debitMinor:delta.toString(),creditMinor:"0",description:"Inventory valuation increase"},
    {accountCode:"5100",storeId:wh[0].store_id,warehouseId:input.warehouseId,debitMinor:"0",creditMinor:delta.toString(),description:"Inventory valuation adjustment"}
   ]:[
    {accountCode:"5400",storeId:wh[0].store_id,warehouseId:input.warehouseId,debitMinor:(-delta).toString(),creditMinor:"0",description:"Inventory valuation decrease"},
    {accountCode:"1200",storeId:wh[0].store_id,warehouseId:input.warehouseId,debitMinor:"0",creditMinor:(-delta).toString(),description:"Inventory valuation adjustment"}
   ];
   const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.valuationDate,
    description:`Inventory valuation ${input.warehouseId}`,sourceType:"inventory_valuation",sourceId:snapshot[0].id,
    currencyCode:input.currencyCode,lines:journalLines,post:true});
   await sequelize.query(`UPDATE finance.inventory_valuation_snapshots SET status='posted',journal_entry_id=:journal
    WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,journal:journal.id,id:snapshot[0].id},transaction:tx});
   return {...snapshot[0],status:"posted",journal,deltaMinor:delta.toString()};
  }
  await sequelize.query(`UPDATE finance.inventory_valuation_snapshots SET status='posted'
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:snapshot[0].id},transaction:tx});
  return {...snapshot[0],status:"posted",deltaMinor:"0"};
 });
}

export async function postInventoryValuationFromBatchCosts(tenantId:string,userId:string,input:{warehouseId:string;valuationDate:string}){
 const context=await withTenantTransaction(tenantId,async tx=>{
  const wh=await sequelize.query<any>(`SELECT s.currency_code FROM store.warehouses w JOIN store.stores s ON s.id=w.store_id AND s.tenant_id=w.tenant_id
   WHERE w.tenant_id=:tenantId AND w.id=:warehouseId`,{replacements:{tenantId,warehouseId:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
  if(!wh.length)throw fail("WAREHOUSE_NOT_FOUND",404);
  const stock=await sequelize.query<any>(`SELECT variant_id,SUM(on_hand)::numeric(18,3)::text quantity
   FROM inventory.stock_balances WHERE tenant_id=:tenantId AND warehouse_id=:warehouseId GROUP BY variant_id HAVING SUM(on_hand)>0 ORDER BY variant_id`,
   {replacements:{tenantId,warehouseId:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
  const costs=await sequelize.query<any>(`WITH layers AS(
   SELECT id,tenant_id,warehouse_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'batch'::text layer_type FROM inventory.batch_cost_layers
   UNION ALL SELECT id,tenant_id,warehouse_id,variant_id,currency_code,remaining_quantity,unit_cost_minor,'stock'::text layer_type FROM inventory.stock_cost_layers
  ),adjustments AS(
   SELECT 'batch'::text layer_type,batch_cost_layer_id layer_id,SUM(remaining_value_minor)::numeric(24,0) adjustment_minor
    FROM inventory.cost_layer_adjustments WHERE tenant_id=:tenantId AND batch_cost_layer_id IS NOT NULL GROUP BY batch_cost_layer_id
   UNION ALL SELECT 'stock'::text,stock_cost_layer_id,SUM(remaining_value_minor)::numeric(24,0)
    FROM inventory.cost_layer_adjustments WHERE tenant_id=:tenantId AND stock_cost_layer_id IS NOT NULL GROUP BY stock_cost_layer_id
  )
  SELECT l.variant_id,l.currency_code,SUM(l.remaining_quantity)::numeric(18,3)::text costed_quantity,
   (SUM(l.remaining_quantity*l.unit_cost_minor)+SUM(COALESCE(a.adjustment_minor,0)))::numeric(24,0)::text total_value_minor
  FROM layers l LEFT JOIN adjustments a ON a.layer_type=l.layer_type AND a.layer_id=l.id
  WHERE l.tenant_id=:tenantId AND l.warehouse_id=:warehouseId AND l.remaining_quantity>0
  GROUP BY l.variant_id,l.currency_code`,{replacements:{tenantId,warehouseId:input.warehouseId},type:QueryTypes.SELECT,transaction:tx});
  if(!stock.length)throw fail("INVENTORY_VALUATION_REQUIRES_STOCK",409);
  const functionalCurrency=String(wh[0].currency_code).trim();
  const byVariant=new Map<string,any[]>();for(const row of costs){const list=byVariant.get(row.variant_id)??[];list.push(row);byVariant.set(row.variant_id,list);}
  const lines=await Promise.all(stock.map(async(row:any)=>{
   const layers=byVariant.get(row.variant_id)??[];if(!layers.length)throw fail("INVENTORY_COST_LAYER_CURRENCY_OR_COVERAGE_INVALID",409);
   let costedMilli=0n,totalFunctionalValue=0n;
   for(const layer of layers){costedMilli+=BigInt(Math.round(Number(layer.costed_quantity)*1000));
    let value=String(layer.total_value_minor),layerCurrency=String(layer.currency_code).trim();
    if(layerCurrency!==functionalCurrency){const fx=await fxRate283(tx,tenantId,layerCurrency,functionalCurrency,input.valuationDate);value=convertMinor283(value,fx.rate);}
    totalFunctionalValue+=BigInt(value);
   }
   const expectedMilli=BigInt(Math.round(Number(row.quantity)*1000));if(costedMilli!==expectedMilli)throw fail("INVENTORY_COST_LAYER_COVERAGE_INCOMPLETE",409);
   const unit=(totalFunctionalValue*1000n+expectedMilli/2n)/expectedMilli;
   return {variantId:row.variant_id,quantity:row.quantity,unitCostMinor:unit.toString()};
  }));
  return {currencyCode:functionalCurrency,lines};
 });
 return postInventoryValuation(tenantId,userId,{warehouseId:input.warehouseId,valuationDate:input.valuationDate,
  method:"weighted_average",currencyCode:context.currencyCode,lines:context.lines});
}

export async function reverseJournal(tenantId:string,userId:string,entryId:string,input:{entryDate:string;reason:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT * FROM finance.journal_entries
   WHERE tenant_id=:tenantId AND id=:id AND status='posted' FOR UPDATE`,
   {replacements:{tenantId,id:entryId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("POSTED_JOURNAL_NOT_FOUND",404);
  if(rows[0].source_type==="journal_reversal"||rows[0].reversal_of_id)throw fail("REVERSAL_OF_REVERSAL_NOT_ALLOWED",409);
  const prior=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status
   FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='journal_reversal' AND source_id=:sourceId`,
   {replacements:{tenantId,sourceId:entryId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return {...prior[0],replayed:true};
  const lines=await sequelize.query<any>(`SELECT a.code,l.store_id,l.warehouse_id,l.description,
   l.debit_minor,l.credit_minor FROM finance.journal_lines l JOIN finance.accounts a
    ON a.id=l.account_id AND a.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.journal_entry_id=:id ORDER BY l.line_number`,
   {replacements:{tenantId,id:entryId},type:QueryTypes.SELECT,transaction:tx});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.entryDate,
   description:`Reversal of ${rows[0].journal_number}: ${input.reason}`,reference:rows[0].journal_number,
   sourceType:"journal_reversal",sourceId:entryId,reversalOfId:entryId,currencyCode:rows[0].currency_code,
   lines:lines.map((l:any)=>({accountCode:l.code,storeId:l.store_id,warehouseId:l.warehouse_id,
    description:`Reversal: ${l.description??""}`,debitMinor:String(l.credit_minor),creditMinor:String(l.debit_minor)})),post:true});
  return {...journal,reversalOfId:entryId,replayed:false};
 });
}
export async function listMarketplaceCommissions(tenantId:string,input:{limit?:number}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT c.id,c.order_id AS "orderId",c.store_id AS "storeId",
  c.basis_points AS "basisPoints",c.base_minor AS "baseMinor",c.commission_minor AS "commissionMinor",
  c.currency_code AS "currencyCode",COALESCE(SUM(p.amount_minor),0)::text AS "paidMinor",
  (c.commission_minor-COALESCE(SUM(p.amount_minor),0))::text AS "outstandingMinor",
  c.journal_entry_id AS "journalEntryId"
  FROM finance.marketplace_commissions c LEFT JOIN finance.marketplace_commission_payments p
   ON p.commission_id=c.id AND p.tenant_id=c.tenant_id
  WHERE c.tenant_id=:tenantId GROUP BY c.id ORDER BY c.created_at DESC LIMIT :limit`,
  {replacements:{tenantId,limit:input.limit??100},type:QueryTypes.SELECT,transaction:tx}));
}

export async function payMarketplaceCommission(tenantId:string,userId:string,input:{
 commissionId:string;paymentDate:string;amountMinor:string;paymentAccountCode:string;idempotencyKey:string;
}){
 return withTenantTransaction(tenantId,async tx=>{
  const prior=await sequelize.query<any>(`SELECT id,journal_entry_id AS "journalEntryId"
   FROM finance.marketplace_commission_payments WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return {...prior[0],replayed:true};
  const commissions=await sequelize.query<any>(`SELECT * FROM finance.marketplace_commissions
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:input.commissionId},type:QueryTypes.SELECT,transaction:tx});
  if(!commissions.length)throw fail("MARKETPLACE_COMMISSION_NOT_FOUND",404);
  const paid=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text paid
   FROM finance.marketplace_commission_payments WHERE tenant_id=:tenantId AND commission_id=:id`,
   {replacements:{tenantId,id:input.commissionId},type:QueryTypes.SELECT,transaction:tx});
  const amount=BigInt(input.amountMinor),remaining=BigInt(commissions[0].commission_minor)-BigInt(paid[0].paid);
  if(amount<=0n||amount>remaining)throw fail("COMMISSION_PAYMENT_EXCEEDS_OUTSTANDING",409);
  const map=await accountMap(tx,tenantId),bank=map.get(input.paymentAccountCode);
  if(!bank)throw fail("PAYMENT_ACCOUNT_NOT_FOUND",404);
  const bankRows=await sequelize.query<any>(`SELECT account_type FROM finance.accounts WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:bank},type:QueryTypes.SELECT,transaction:tx});
  if(bankRows[0]?.account_type!=="asset")throw fail("COMMISSION_PAYMENT_ACCOUNT_MUST_BE_ASSET",400);
  const id=randomUUID();
  await sequelize.query(`INSERT INTO finance.marketplace_commission_payments
   (id,tenant_id,commission_id,payment_date,amount_minor,payment_account_id,idempotency_key,created_by)
   VALUES(:id,:tenantId,:commission,:date,:amount,:account,:key,:userId)`,
   {replacements:{id,tenantId,commission:input.commissionId,date:input.paymentDate,amount:input.amountMinor,
    account:bank,key:input.idempotencyKey,userId},transaction:tx});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.paymentDate,
   description:`Marketplace commission payout ${input.commissionId}`,sourceType:"marketplace_commission_payment",
   sourceId:id,currencyCode:commissions[0].currency_code,lines:[
    {accountCode:"2200",storeId:commissions[0].store_id,debitMinor:input.amountMinor,creditMinor:"0",
     description:"Reduce marketplace commission payable"},
    {accountCode:input.paymentAccountCode,storeId:commissions[0].store_id,debitMinor:"0",creditMinor:input.amountMinor,
     description:"Commission payout"}
   ],post:true});
  await sequelize.query(`UPDATE finance.marketplace_commission_payments SET journal_entry_id=:journal
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,journal:journal.id,id},transaction:tx});
  return {id,journal,replayed:false};
 });
}

export async function getGstSummary(tenantId:string,input:{from:string;to:string;storeId?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  const outward=await sequelize.query<any>(`SELECT
   COALESCE(SUM(taxable),0)::text AS "taxableMinor",COALESCE(SUM(cgst),0)::text AS "cgstMinor",
   COALESCE(SUM(sgst),0)::text AS "sgstMinor",COALESCE(SUM(igst),0)::text AS "igstMinor",
   COALESCE(SUM(cess),0)::text AS "cessMinor"
   FROM (
    SELECT bl.taxable_minor taxable,bl.cgst_minor cgst,bl.sgst_minor sgst,bl.igst_minor igst,bl.cess_minor cess
     FROM billing.bill_lines bl JOIN billing.bills b ON b.id=bl.bill_id AND b.tenant_id=bl.tenant_id
     WHERE bl.tenant_id=:tenantId AND b.status='posted' AND b.posted_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
      AND (:storeId IS NULL OR b.store_id=:storeId)
    UNION ALL
    SELECT ol.taxable_minor,ol.cgst_minor,ol.sgst_minor,ol.igst_minor,ol.cess_minor
     FROM commerce.order_lines ol JOIN commerce.orders o ON o.id=ol.order_id AND o.tenant_id=ol.tenant_id
     WHERE ol.tenant_id=:tenantId AND o.status='completed' AND o.payment_status='paid'
      AND o.updated_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
      AND (:storeId IS NULL OR o.store_id=:storeId)
   ) sales`,{replacements:{tenantId,fromDate:input.from,toDate:input.to,storeId:input.storeId??null},
    type:QueryTypes.SELECT,transaction:tx});
  const delivery=await sequelize.query<any>(`SELECT COALESCE(SUM(o.delivery_taxable_minor),0)::text AS taxable,
   COALESCE(SUM(o.delivery_cgst_minor),0)::text cgst,COALESCE(SUM(o.delivery_sgst_minor),0)::text sgst,
   COALESCE(SUM(o.delivery_igst_minor),0)::text igst,COALESCE(SUM(o.delivery_cess_minor),0)::text cess
   FROM commerce.orders o WHERE o.tenant_id=:tenantId AND o.status='completed' AND o.payment_status='paid'
    AND o.updated_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
    AND (:storeId IS NULL OR o.store_id=:storeId)`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to,storeId:input.storeId??null},type:QueryTypes.SELECT,transaction:tx});
  const inward=await sequelize.query<any>(`SELECT COALESCE(SUM(l.taxable_minor),0)::text AS "taxableMinor",
   COALESCE(SUM(l.cgst_minor),0)::text AS "cgstMinor",COALESCE(SUM(l.sgst_minor),0)::text AS "sgstMinor",
   COALESCE(SUM(l.igst_minor),0)::text AS "igstMinor",COALESCE(SUM(l.cess_minor),0)::text AS "cessMinor",
   COALESCE(SUM(l.tax_minor),0)::text AS "inputTaxMinor"
   FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND i.status IN ('posted','partially_paid','paid')
    AND i.invoice_date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
    AND (:storeId IS NULL OR i.warehouse_id IN (SELECT id FROM store.warehouses WHERE tenant_id=:tenantId AND store_id=:storeId))`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to,storeId:input.storeId??null},type:QueryTypes.SELECT,transaction:tx});
  const settlementInput=await sequelize.query<any>(`SELECT COALESCE(SUM(fee_minor),0)::text taxable,
   COALESCE(SUM(fee_tax_minor),0)::text tax FROM finance.settlement_batches
   WHERE tenant_id=:tenantId AND status='reconciled' AND settlement_date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to},type:QueryTypes.SELECT,transaction:tx});
  const o=outward[0],d=delivery[0],i=inward[0],si=settlementInput[0];
  const add=(a:string,b:string)=>(BigInt(a)+BigInt(b)).toString();
  const outwardTaxable=add(o.taxableMinor,d.taxable),cgst=add(o.cgstMinor,d.cgst),sgst=add(o.sgstMinor,d.sgst),
   igst=add(o.igstMinor,d.igst),cess=add(o.cessMinor,d.cess);
  const outputTax=(BigInt(cgst)+BigInt(sgst)+BigInt(igst)+BigInt(cess)).toString();
  const inputTax=add(i.inputTaxMinor,si.tax),inputTaxable=add(i.taxableMinor,si.taxable);
  const unclassified=(BigInt(inputTax)-BigInt(i.cgstMinor)-BigInt(i.sgstMinor)-BigInt(i.igstMinor)-BigInt(i.cessMinor)).toString();
  const preliminaryDifference=(BigInt(outputTax)-BigInt(inputTax)).toString();
  return {from:input.from,to:input.to,classification:"preliminary_difference_before_statutory_setoff_and_return_adjustments_not_final_tax_payable",preliminaryDifferenceBeforeSetoffMinor:preliminaryDifference,limitations:["Does not apply statutory ITC set-off order","Does not include approved manual return adjustments unless separately reconciled","Not a GSTN-validated or filed return"],outward:{taxableMinor:outwardTaxable,cgstMinor:cgst,sgstMinor:sgst,
    igstMinor:igst,cessMinor:cess,outputTaxMinor:outputTax},
   inward:{taxableMinor:inputTaxable,cgstMinor:i.cgstMinor,sgstMinor:i.sgstMinor,igstMinor:i.igstMinor,
    cessMinor:i.cessMinor,inputTaxMinor:inputTax,unclassifiedTaxMinor:unclassified},
   netTaxPayableMinor:preliminaryDifference};
 });
}

export async function createCommissionPolicy(tenantId:string,input:{storeId:string;basisPoints:number;effectiveFrom:string;effectiveTo?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:${input.storeId}:commission-policy`},transaction:tx});
  const overlap=await sequelize.query<any>(`SELECT id FROM finance.marketplace_commission_policies
   WHERE tenant_id=:tenantId AND store_id=:storeId AND is_active=true
    AND daterange(effective_from,COALESCE(effective_to,'infinity'::date),'[]') &&
     daterange(:from::date,COALESCE(:to::date,'infinity'::date),'[]') FOR UPDATE`,
   {replacements:{tenantId,storeId:input.storeId,from:input.effectiveFrom,to:input.effectiveTo??null},
    type:QueryTypes.SELECT,transaction:tx});
  if(overlap.length)throw fail("MARKETPLACE_COMMISSION_POLICY_OVERLAPS",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.marketplace_commission_policies
   (tenant_id,store_id,basis_points,effective_from,effective_to)
   VALUES(:tenantId,:storeId,:bps,:from,:to) RETURNING id,store_id AS "storeId",basis_points AS "basisPoints",
    effective_from AS "effectiveFrom",effective_to AS "effectiveTo"`,
   {replacements:{tenantId,storeId:input.storeId,bps:input.basisPoints,from:input.effectiveFrom,to:input.effectiveTo??null},
    type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function accrueMarketplaceCommission(tenantId:string,userId:string,orderId:string){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:`${tenantId}:marketplace-commission:${orderId}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,commission_minor AS "commissionMinor",journal_entry_id AS "journalEntryId"
   FROM finance.marketplace_commissions WHERE tenant_id=:tenantId AND order_id=:orderId`,
   {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return {...prior[0],replayed:true};
  const orders=await sequelize.query<any>(`SELECT id,store_id,channel,status,payment_status,subtotal_minor,currency_code,placed_at,updated_at::date AS completed_date
   FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId FOR SHARE`,
   {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
  if(!orders.length)throw fail("COMMERCE_ORDER_NOT_FOUND",404);
  const o=orders[0];if(o.channel!=="marketplace"||o.status!=="completed"||o.payment_status!=="paid")
   throw fail("COMPLETED_PAID_MARKETPLACE_ORDER_REQUIRED",409);
  const policies=await sequelize.query<any>(`SELECT basis_points FROM finance.marketplace_commission_policies
   WHERE tenant_id=:tenantId AND store_id=:storeId AND is_active=true
    AND effective_from<=:date::date AND (effective_to IS NULL OR effective_to>=:date::date)
   ORDER BY effective_from DESC LIMIT 1`,
   {replacements:{tenantId,storeId:o.store_id,date:String(o.completed_date).slice(0,10)},type:QueryTypes.SELECT,transaction:tx});
  if(!policies.length)throw fail("MARKETPLACE_COMMISSION_POLICY_NOT_CONFIGURED",409);
  const bps=Number(policies[0].basis_points),base=BigInt(o.subtotal_minor);
  const commission=BigInt(calculateCommissionMinor(base.toString(),bps));
  if(commission===0n)return {commissionMinor:"0",replayed:false,notAccrued:true};
  const id=randomUUID();
  await sequelize.query(`INSERT INTO finance.marketplace_commissions
   (id,tenant_id,order_id,store_id,basis_points,base_minor,commission_minor,currency_code)
   VALUES(:id,:tenantId,:orderId,:storeId,:bps,:base,:commission,:currency)`,
   {replacements:{id,tenantId,orderId,storeId:o.store_id,bps,base:base.toString(),commission:commission.toString(),currency:o.currency_code},transaction:tx});
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(o.completed_date).slice(0,10),
   description:`Marketplace commission ${orderId}`,sourceType:"marketplace_commission",sourceId:id,currencyCode:o.currency_code,
   lines:[
    {accountCode:"5600",storeId:o.store_id,debitMinor:commission.toString(),creditMinor:"0",description:"Marketplace commission expense"},
    {accountCode:"2200",storeId:o.store_id,debitMinor:"0",creditMinor:commission.toString(),description:"Marketplace commission payable"}
   ],post:true});
  await sequelize.query(`UPDATE finance.marketplace_commissions SET journal_entry_id=:journal
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,journal:journal.id,id},transaction:tx});
  return {id,commissionMinor:commission.toString(),basisPoints:bps,journal,replayed:false};
 });
}
export async function listJournalEntries(tenantId:string,input:{from?:string;to?:string;status?:string;limit?:number}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",
  entry_date AS "entryDate",description,reference,source_type AS "sourceType",source_id AS "sourceId",
  currency_code AS "currencyCode",status,posted_at AS "postedAt"
  FROM finance.journal_entries WHERE tenant_id=:tenantId
   AND (:fromDate IS NULL OR entry_date>=CAST(:fromDate AS date))
   AND (:toDate IS NULL OR entry_date<=CAST(:toDate AS date))
   AND (:status IS NULL OR status=:status)
  ORDER BY entry_date DESC,created_at DESC LIMIT :limit`,
  {replacements:{tenantId,fromDate:input.from??null,toDate:input.to??null,status:input.status??null,limit:input.limit??100},
   type:QueryTypes.SELECT,transaction:tx}));
}

export async function getFinanceJournal(tenantId:string,entryId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const heads=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",entry_date AS "entryDate",
   description,reference,source_type AS "sourceType",source_id AS "sourceId",reversal_of_id AS "reversalOfId",currency_code AS "currencyCode",
   status,posted_at AS "postedAt" FROM finance.journal_entries WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:entryId},type:QueryTypes.SELECT,transaction:tx});
  if(!heads.length)throw fail("JOURNAL_NOT_FOUND",404);
  const lines=await sequelize.query<any>(`SELECT l.line_number AS "lineNumber",a.code AS "accountCode",a.name AS "accountName",
   l.store_id AS "storeId",l.warehouse_id AS "warehouseId",l.description,l.debit_minor AS "debitMinor",l.credit_minor AS "creditMinor",l.currency_code AS "currencyCode"
   FROM finance.journal_lines l JOIN finance.accounts a ON a.id=l.account_id AND a.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.journal_entry_id=:id ORDER BY l.line_number`,
   {replacements:{tenantId,id:entryId},type:QueryTypes.SELECT,transaction:tx});
  return {...heads[0],lines};
 });
}

export async function requestFiscalPeriodReopen(tenantId:string,userId:string,periodId:string,input:{reason:string;idempotencyKey:string}){
 const reason=input.reason.trim();if(reason.length<5||reason.length>500||input.idempotencyKey.trim().length<12)throw fail("INVALID_FISCAL_PERIOD_REOPEN_REQUEST",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({tenantId,userId,periodId,reason})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:fiscal-period-reopen:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,period_id AS "periodId",status,reason,request_fingerprint AS fingerprint,created_at AS "createdAt"
   FROM finance.fiscal_period_reopen_requests WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)throw fail("FISCAL_PERIOD_REOPEN_IDEMPOTENCY_CONFLICT",409);return {...prior[0],replayed:true};}
  const periods=await sequelize.query<any>(`SELECT id,status FROM finance.fiscal_periods WHERE tenant_id=:tenantId AND id=:periodId FOR UPDATE`,
   {replacements:{tenantId,periodId},type:QueryTypes.SELECT,transaction:tx});
  if(!periods.length||periods[0].status!=="closed")throw fail("CLOSED_FISCAL_PERIOD_REQUIRED",409);
  const pending=await sequelize.query<any>(`SELECT id FROM finance.fiscal_period_reopen_requests WHERE tenant_id=:tenantId AND period_id=:periodId AND status='pending'`,
   {replacements:{tenantId,periodId},type:QueryTypes.SELECT,transaction:tx});
  if(pending.length)throw fail("FISCAL_PERIOD_REOPEN_REQUEST_ALREADY_PENDING",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.fiscal_period_reopen_requests(tenant_id,period_id,requested_by,status,reason,idempotency_key,request_fingerprint)
   VALUES(:tenantId,:periodId,:userId,'pending',:reason,:key,:fingerprint)
   RETURNING id,period_id AS "periodId",status,reason,created_at AS "createdAt"`,
   {replacements:{tenantId,periodId,userId,reason,key:input.idempotencyKey,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.fiscal_period_reopen_events(tenant_id,request_id,event_type,actor_user_id,reason)
   VALUES(:tenantId,:id,'requested',:userId,:reason)`,{replacements:{tenantId,id:rows[0].id,userId,reason},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listFiscalPeriodReopenRequests(tenantId:string,periodId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.period_id AS "periodId",p.name AS "periodName",r.status,r.reason,
  r.requested_by AS "requestedBy",r.reviewed_by AS "reviewedBy",r.review_reason AS "reviewReason",
  r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt"
  FROM finance.fiscal_period_reopen_requests r JOIN finance.fiscal_periods p ON p.id=r.period_id AND p.tenant_id=r.tenant_id
  WHERE r.tenant_id=:tenantId AND (:periodId::uuid IS NULL OR r.period_id=:periodId)
  ORDER BY r.created_at DESC LIMIT 100`,{replacements:{tenantId,periodId:periodId??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewFiscalPeriodReopenRequest(tenantId:string,userId:string,requestId:string,input:{decision:"approved"|"rejected";reason:string}){
 const reason=input.reason.trim();if(reason.length<5||reason.length>500)throw fail("FISCAL_PERIOD_REOPEN_REVIEW_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`SELECT id,period_id AS "periodId",requested_by AS "requestedBy",status,reviewed_by AS "reviewedBy"
   FROM finance.fiscal_period_reopen_requests WHERE tenant_id=:tenantId AND id=:requestId FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)throw fail("FISCAL_PERIOD_REOPEN_REQUEST_NOT_FOUND",404);
  const request=requests[0];
  if(request.status!=="pending"){if(request.status===input.decision&&request.reviewedBy===userId)return {requestId,status:request.status,replayed:true};throw fail("FISCAL_PERIOD_REOPEN_REQUEST_ALREADY_REVIEWED",409);}
  if(request.requestedBy===userId)throw fail("FISCAL_PERIOD_REOPEN_MAKER_CANNOT_APPROVE_OWN_REQUEST",403);
  if(input.decision==="approved"){
   const periods=await sequelize.query<any>(`SELECT id,status FROM finance.fiscal_periods WHERE tenant_id=:tenantId AND id=:periodId FOR UPDATE`,
    {replacements:{tenantId,periodId:request.periodId},type:QueryTypes.SELECT,transaction:tx});
   if(!periods.length||periods[0].status!=="closed")throw fail("CLOSED_FISCAL_PERIOD_REQUIRED",409);
   const closeJournal=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='fiscal_year_close' AND source_id=:periodId AND status='posted' LIMIT 1`,
    {replacements:{tenantId,periodId:request.periodId},type:QueryTypes.SELECT,transaction:tx});
   if(closeJournal.length)throw fail("FISCAL_YEAR_CLOSE_JOURNAL_REVERSAL_REQUIRED",409);
   await sequelize.query(`UPDATE finance.fiscal_periods SET status='open',closed_at=NULL,closed_by=NULL WHERE tenant_id=:tenantId AND id=:periodId AND status='closed'`,
    {replacements:{tenantId,periodId:request.periodId},transaction:tx});
  }
  await sequelize.query(`UPDATE finance.fiscal_period_reopen_requests SET status=:decision,reviewed_by=:userId,review_reason=:reason,reviewed_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:requestId AND status='pending'`,
   {replacements:{tenantId,requestId,decision:input.decision,userId,reason},transaction:tx});
  await sequelize.query(`INSERT INTO finance.fiscal_period_reopen_events(tenant_id,request_id,event_type,actor_user_id,reason)
   VALUES(:tenantId,:requestId,:eventType,:userId,:reason)`,
   {replacements:{tenantId,requestId,eventType:input.decision,userId,reason},transaction:tx});
  return {requestId,periodId:request.periodId,status:input.decision,replayed:false};
 });
}

export async function getGstRateSummary(tenantId:string,input:{from:string;to:string;storeId?:string|null}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT source_type AS "sourceType",hsn_sac_code AS "hsnSacCode",unit_code AS "unitCode",
   cgst_bps AS "cgstRateBps",sgst_bps AS "sgstRateBps",igst_bps AS "igstRateBps",cess_bps AS "cessRateBps",
   COUNT(*)::int AS "lineCount",COALESCE(SUM(quantity),0)::text AS "quantity",
   COALESCE(SUM(taxable_minor),0)::text AS "taxableMinor",
   COALESCE(SUM(cgst_minor),0)::text AS "cgstMinor",COALESCE(SUM(sgst_minor),0)::text AS "sgstMinor",
   COALESCE(SUM(igst_minor),0)::text AS "igstMinor",COALESCE(SUM(cess_minor),0)::text AS "cessMinor",
   COALESCE(SUM(tax_minor),0)::text AS "taxMinor"
   FROM (
    SELECT 'pos'::text source_type,bl.hsn_sac_code,u.code AS unit_code,bl.quantity,bl.cgst_bps,bl.sgst_bps,bl.igst_bps,bl.cess_bps,
     bl.taxable_minor,bl.cgst_minor,bl.sgst_minor,bl.igst_minor,bl.cess_minor,bl.tax_minor
    FROM billing.bill_lines bl JOIN billing.bills b ON b.id=bl.bill_id AND b.tenant_id=bl.tenant_id
    JOIN catalogue.product_variants v ON v.id=bl.variant_id AND v.tenant_id=bl.tenant_id
    JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
    JOIN catalogue.units_of_measure u ON u.id=COALESCE(v.uom_id,p.base_uom_id)
    WHERE bl.tenant_id=:tenantId AND b.status IN ('posted','partially_refunded','refunded')
     AND b.posted_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND (:storeId IS NULL OR b.store_id=:storeId)
    UNION ALL
    SELECT 'ecommerce'::text,ol.hsn_sac_code,u.code,ol.quantity,ol.cgst_bps,ol.sgst_bps,ol.igst_bps,ol.cess_bps,
     ol.taxable_minor,ol.cgst_minor,ol.sgst_minor,ol.igst_minor,ol.cess_minor,ol.tax_minor
    FROM commerce.order_lines ol JOIN commerce.orders o ON o.id=ol.order_id AND o.tenant_id=ol.tenant_id
    JOIN catalogue.product_variants v ON v.id=ol.variant_id AND v.tenant_id=ol.tenant_id
    JOIN catalogue.products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id
    JOIN catalogue.units_of_measure u ON u.id=COALESCE(v.uom_id,p.base_uom_id)
    WHERE ol.tenant_id=:tenantId AND o.status='completed' AND o.payment_status IN ('paid','refunded')
     AND o.placed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND (:storeId IS NULL OR o.store_id=:storeId)
   ) outward
   GROUP BY source_type,hsn_sac_code,unit_code,cgst_bps,sgst_bps,igst_bps,cess_bps
   ORDER BY source_type,hsn_sac_code,unit_code,cgst_bps,sgst_bps,igst_bps,cess_bps LIMIT 5001`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to,storeId:input.storeId??null},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length>5000)throw fail("GST_RATE_SUMMARY_ROW_LIMIT_EXCEEDED",413);
  return {from:input.from,to:input.to,storeId:input.storeId??null,source:"outward_pos_and_paid_ecommerce_line_items",groups:rows,classification:"rate_wise_management_summary_only_not_complete_gstr_return"};
 });
}

export async function getGstInputTaxExceptions(tenantId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT i.invoice_number AS "invoiceNumber",i.invoice_date AS "invoiceDate",s.name AS "supplierName",
   l.line_number AS "lineNumber",l.description,l.tax_minor::text AS "taxMinor",l.cgst_minor::text AS "cgstMinor",
   l.sgst_minor::text AS "sgstMinor",l.igst_minor::text AS "igstMinor",l.cess_minor::text AS "cessMinor",
   (l.tax_minor-l.cgst_minor-l.sgst_minor-l.igst_minor-l.cess_minor)::text AS "unclassifiedTaxMinor"
   FROM finance.supplier_invoice_lines l
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
   WHERE l.tenant_id=:tenantId AND i.status IN ('posted','partially_paid','paid')
    AND i.invoice_date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
    AND l.tax_minor<>(l.cgst_minor+l.sgst_minor+l.igst_minor+l.cess_minor)
   ORDER BY i.invoice_date,i.invoice_number,l.line_number LIMIT 5001`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length>5000)throw fail("GST_INPUT_TAX_EXCEPTION_LIMIT_EXCEEDED",413);
  const total=rows.reduce((sum:any,r:any)=>sum+BigInt(r.unclassifiedTaxMinor),0n);
  return {from:input.from,to:input.to,exceptionCount:rows.length,netUnclassifiedTaxMinor:total.toString(),items:rows,classification:"input_tax_component_reconciliation_only_not_statutory_itc_eligibility"};
 });
}

export async function getGstHsnClassificationCoverage(tenantId:string,input:{from:string;to:string;storeId?:string|null}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT source_type AS "sourceType",COUNT(*)::int AS "lineCount",
   COUNT(*) FILTER(WHERE hsn_sac_code IS NOT NULL)::int AS "classifiedLineCount",
   COUNT(*) FILTER(WHERE hsn_sac_code IS NULL)::int AS "unclassifiedLineCount",
   COALESCE(SUM(taxable_minor) FILTER(WHERE hsn_sac_code IS NULL),0)::text AS "unclassifiedTaxableMinor",
   COALESCE(SUM(taxable_minor),0)::text AS "totalTaxableMinor"
   FROM (
    SELECT 'pos'::text source_type,bl.hsn_sac_code,bl.taxable_minor
    FROM billing.bill_lines bl JOIN billing.bills b ON b.id=bl.bill_id AND b.tenant_id=bl.tenant_id
    WHERE bl.tenant_id=:tenantId AND b.status IN ('posted','partially_refunded','refunded')
     AND b.posted_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND (:storeId IS NULL OR b.store_id=:storeId)
    UNION ALL
    SELECT 'ecommerce'::text,ol.hsn_sac_code,ol.taxable_minor
    FROM commerce.order_lines ol JOIN commerce.orders o ON o.id=ol.order_id AND o.tenant_id=ol.tenant_id
    WHERE ol.tenant_id=:tenantId AND o.status='completed' AND o.payment_status IN ('paid','refunded')
     AND o.placed_at::date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
     AND (:storeId IS NULL OR o.store_id=:storeId)
   ) sales GROUP BY source_type ORDER BY source_type`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to,storeId:input.storeId??null},type:QueryTypes.SELECT,transaction:tx});
  const groups=rows.map((r:any)=>({ ...r,coverageBasisPoints:Number(r.lineCount)?Math.round(Number(r.classifiedLineCount)*10000/Number(r.lineCount)):10000 }));
  return {from:input.from,to:input.to,storeId:input.storeId??null,groups,classification:"transaction_snapshot_coverage_only_not_tax_code_validation_or_statutory_return"};
 });
}

export async function getGstPurchaseHsnSummary(tenantId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT l.hsn_sac_code AS "hsnSacCode",l.uqc_code AS "uqcCode",l.reverse_charge AS "reverseCharge",COALESCE(r.decision,'pending_review') AS "itcTreatment",COUNT(*)::int AS "lineCount",
   COALESCE(SUM(l.taxable_minor),0)::text AS "taxableMinor",COALESCE(SUM(l.tax_minor),0)::text AS "taxMinor",
   COALESCE(SUM(l.cgst_minor),0)::text AS "cgstMinor",COALESCE(SUM(l.sgst_minor),0)::text AS "sgstMinor",
   COALESCE(SUM(l.igst_minor),0)::text AS "igstMinor",COALESCE(SUM(l.cess_minor),0)::text AS "cessMinor",
   COALESCE(SUM(l.tax_minor-l.cgst_minor-l.sgst_minor-l.igst_minor-l.cess_minor),0)::text AS "unclassifiedTaxMinor",
   COALESCE(SUM(COALESCE(rev.approved_minor,0)),0)::text AS "approvedItcReversalMinor",
   COALESCE(SUM(COALESCE(rev.pending_minor,0)),0)::text AS "pendingItcReversalMinor",
   COALESCE(SUM(CASE WHEN r.decision='eligible' THEN l.cgst_minor+l.sgst_minor+l.igst_minor+l.cess_minor-COALESCE(rev.approved_minor,0) ELSE 0 END),0)::text AS "netEligibleItcMinor"
   FROM finance.supplier_invoice_lines l
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   LEFT JOIN finance.supplier_invoice_itc_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
   LEFT JOIN (SELECT tenant_id,invoice_line_id,
    SUM(total_minor) FILTER(WHERE status='approved') AS approved_minor,
    SUM(total_minor) FILTER(WHERE status='pending') AS pending_minor
    FROM finance.supplier_invoice_itc_reversal_requests GROUP BY tenant_id,invoice_line_id) rev
    ON rev.tenant_id=l.tenant_id AND rev.invoice_line_id=l.id
   WHERE l.tenant_id=:tenantId AND i.status IN ('posted','partially_paid','paid')
    AND i.invoice_date BETWEEN CAST(:fromDate AS date) AND CAST(:toDate AS date)
   GROUP BY l.hsn_sac_code,l.uqc_code,l.reverse_charge,r.decision ORDER BY l.hsn_sac_code NULLS FIRST,l.uqc_code,l.reverse_charge,r.decision LIMIT 5001`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length>5000)throw fail("GST_PURCHASE_HSN_SUMMARY_LIMIT_EXCEEDED",413);
  return {from:input.from,to:input.to,groups:rows,classification:"supplier_invoice_input_hsn_management_summary_only_not_itc_eligibility_or_statutory_return"};
 });
}

export async function postSupplierInvoiceRcmAssessmentJournal(tenantId:string,userId:string,lineId:string,input:{
 accounts:{cgst:{liabilityAccountCode:string;offsetAccountCode:string};sgst:{liabilityAccountCode:string;offsetAccountCode:string};igst:{liabilityAccountCode:string;offsetAccountCode:string};cess:{liabilityAccountCode:string;offsetAccountCode:string}};
}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT l.id,l.reverse_charge,i.id AS "invoiceId",i.invoice_number AS "invoiceNumber",
   i.invoice_date::text AS "invoiceDate",i.created_by AS "invoiceCreatedBy",i.currency_code AS "invoiceCurrency",
   i.functional_currency_code AS "functionalCurrency",i.exchange_rate::text AS "exchangeRate",
   r.decision AS "reviewDecision",r.reviewed_by AS "reviewedBy",
   a.id AS "assessmentId",a.assessed_by AS "assessedBy",a.taxable_base_minor::text AS "taxableBaseMinor",
   a.cgst_minor::text AS "cgstMinor",a.sgst_minor::text AS "sgstMinor",a.igst_minor::text AS "igstMinor",
   a.cess_minor::text AS "cessMinor",a.total_tax_minor::text AS "totalTaxMinor",a.itc_treatment AS "itcTreatment"
   FROM finance.supplier_invoice_lines l
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id AND r.decision='applicable'
   JOIN finance.supplier_invoice_rcm_assessments a ON a.tenant_id=l.tenant_id AND a.invoice_line_id=l.id
   WHERE l.tenant_id=:tenantId AND l.id=:lineId FOR UPDATE OF l,i,r,a`,
   {replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_REQUIRED",409);
  const row=rows[0];
  if(!row.reverse_charge)throw fail("SUPPLIER_INVOICE_LINE_NOT_MARKED_REVERSE_CHARGE",409);
  if(row.invoiceCreatedBy===userId||row.assessedBy===userId||row.reviewedBy===userId)
   throw fail("SUPPLIER_INVOICE_RCM_POSTER_MUST_BE_INDEPENDENT",403);
  const existing=await sequelize.query<any>(`SELECT p.id,p.journal_entry_id AS "journalEntryId",j.status
   FROM finance.supplier_invoice_rcm_journal_postings p
   JOIN finance.journal_entries j ON j.id=p.journal_entry_id AND j.tenant_id=p.tenant_id
   WHERE p.tenant_id=:tenantId AND p.assessment_id=:assessmentId`,
   {replacements:{tenantId,assessmentId:row.assessmentId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].status!=="posted")throw fail("SUPPLIER_INVOICE_RCM_JOURNAL_REQUIRES_REVIEW",409);return {...existing[0],replayed:true};}
  const components=[["cgst",BigInt(row.cgstMinor)],["sgst",BigInt(row.sgstMinor)],["igst",BigInt(row.igstMinor)],["cess",BigInt(row.cessMinor)]] as const;
  const mappings=components.filter(([,amount])=>amount>0n).map(([name])=>input.accounts[name]);
  if(mappings.some(x=>!x?.liabilityAccountCode||!x?.offsetAccountCode))throw fail("SUPPLIER_INVOICE_RCM_ACCOUNT_MAPPING_REQUIRED",400);
  const codes=[...new Set(mappings.flatMap(x=>[x.liabilityAccountCode,x.offsetAccountCode]))];
  const accountRows=await sequelize.query<any>(`SELECT code,account_type AS "accountType" FROM finance.accounts
   WHERE tenant_id=:tenantId AND is_active=true AND code IN (:codes)`,
   {replacements:{tenantId,codes},type:QueryTypes.SELECT,transaction:tx});
  const accountTypes=new Map(accountRows.map((x:any)=>[x.code,x.accountType]));
  const expectedOffset=row.itcTreatment==="eligible"?"asset":"expense";
  const lines:JournalLine[]=[];
  let functionalTotal=0n;
  for(const [name,amount] of components){
   if(amount<=0n)continue;
   const mapping=input.accounts[name];
   if(mapping.liabilityAccountCode===mapping.offsetAccountCode)throw fail("SUPPLIER_INVOICE_RCM_ACCOUNT_MAPPING_COLLISION",400);
   if(accountTypes.get(mapping.liabilityAccountCode)!=="liability")throw fail("SUPPLIER_INVOICE_RCM_LIABILITY_ACCOUNT_INVALID",400);
   if(accountTypes.get(mapping.offsetAccountCode)!==expectedOffset)throw fail("SUPPLIER_INVOICE_RCM_OFFSET_ACCOUNT_INVALID",400);
   const converted=BigInt(convertMinor283(amount.toString(),String(row.exchangeRate)));
   if(converted<=0n)throw fail("SUPPLIER_INVOICE_RCM_CONVERTED_COMPONENT_INVALID",409);
   functionalTotal+=converted;
   lines.push({accountCode:mapping.offsetAccountCode,debitMinor:converted.toString(),creditMinor:"0",description:"RCM "+name.toUpperCase()+" "+row.itcTreatment+" offset"});
   lines.push({accountCode:mapping.liabilityAccountCode,debitMinor:"0",creditMinor:converted.toString(),description:"RCM "+name.toUpperCase()+" tax payable"});
  }
  if(functionalTotal<=0n)throw fail("SUPPLIER_INVOICE_RCM_TAX_REQUIRED",409);
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(row.invoiceDate).slice(0,10),
   description:"Supplier invoice RCM assessment "+row.invoiceNumber+" line "+lineId,reference:row.invoiceNumber,
   sourceType:"supplier_invoice_rcm",sourceId:row.assessmentId,currencyCode:String(row.functionalCurrency).trim(),lines,post:true});
  const posting=await sequelize.query<any>(`INSERT INTO finance.supplier_invoice_rcm_journal_postings(tenant_id,assessment_id,journal_entry_id,posted_by,currency_code,total_tax_minor)
   VALUES(:tenantId,:assessmentId,:journalId,:userId,:currency,:total) RETURNING id,posted_at AS "postedAt"`,
   {replacements:{tenantId,assessmentId:row.assessmentId,journalId:journal.id,userId,currency:row.functionalCurrency,total:functionalTotal.toString()},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_rcm_journal_events(tenant_id,posting_id,assessment_id,journal_entry_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:postingId,:assessmentId,:journalId,:userId,'journal_posted',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,postingId:posting[0].id,assessmentId:row.assessmentId,journalId:journal.id,userId,metadata:JSON.stringify({lineId,invoiceId:row.invoiceId,itcTreatment:row.itcTreatment,functionalCurrency:row.functionalCurrency,functionalTotalMinor:functionalTotal.toString(),exchangeRate:row.exchangeRate,accounts:input.accounts})},transaction:tx});
  return {invoiceLineId:lineId,assessmentId:row.assessmentId,journalEntryId:journal.id,journalNumber:journal.journalNumber,status:journal.status,currencyCode:row.functionalCurrency,totalTaxMinor:functionalTotal.toString(),postingId:posting[0].id,replayed:false};
 });
}

export async function postSupplierInvoiceRcmPaymentJournalInTransaction(tx:any,tenantId:string,userId:string,input:{
 requestId:string;paymentDate:string;challanReference:string;bankAccountCode:string;currencyCode:string;
 allocations:{liabilityAccountCode:string;amountMinor:string}[];
}){
 const prior=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='supplier_invoice_rcm_payment' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:input.requestId},type:QueryTypes.SELECT,transaction:tx});
 if(prior.length){if(prior[0].status!=="posted")throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_JOURNAL_REQUIRES_REVIEW",409);return {...prior[0],replayed:true,totalMinor:"0"};}
 const total=input.allocations.reduce((sum,a)=>sum+BigInt(a.amountMinor),0n);
 if(total<=0n||input.allocations.some(a=>BigInt(a.amountMinor)<=0n))throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_AMOUNT_INVALID",400);
 const codes=[...new Set([input.bankAccountCode,...input.allocations.map(a=>a.liabilityAccountCode)])];
 const accounts=await sequelize.query<any>(`SELECT code,account_type AS "accountType" FROM finance.accounts
  WHERE tenant_id=:tenantId AND is_active=true AND code IN (:codes)`,
  {replacements:{tenantId,codes},type:QueryTypes.SELECT,transaction:tx});
 const types=new Map(accounts.map((a:any)=>[a.code,a.accountType]));
 if(types.get(input.bankAccountCode)!=="asset")throw fail("SUPPLIER_INVOICE_RCM_BANK_ACCOUNT_INVALID",400);
 for(const a of input.allocations)if(types.get(a.liabilityAccountCode)!=="liability")throw fail("SUPPLIER_INVOICE_RCM_LIABILITY_ACCOUNT_INVALID",400);
 const lines:JournalLine[]=[
  ...input.allocations.map(a=>({accountCode:a.liabilityAccountCode,debitMinor:a.amountMinor,creditMinor:"0",description:"Settle supplier invoice RCM liability"})),
  {accountCode:input.bankAccountCode,debitMinor:"0",creditMinor:total.toString(),description:"RCM challan/bank payment"}
 ];
 const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.paymentDate,
  description:"Supplier invoice RCM government payment "+input.challanReference,reference:input.challanReference,
  sourceType:"supplier_invoice_rcm_payment",sourceId:input.requestId,currencyCode:input.currencyCode,lines,post:true});
 return {...journal,totalMinor:total.toString(),replayed:false};
}

export async function postSupplierTdsPaymentJournalInTransaction(tx:any,tenantId:string,userId:string,input:{
 requestId:string;paymentDate:string;challanReference:string;bankAccountCode:string;currencyCode:string;
 allocations:{liabilityAccountId:string;amountMinor:string}[];
}){
 const prior=await sequelize.query<any>(`SELECT id,journal_number AS "journalNumber",status FROM finance.journal_entries
  WHERE tenant_id=:tenantId AND source_type='supplier_tds_payment' AND source_id=:sourceId`,
  {replacements:{tenantId,sourceId:input.requestId},type:QueryTypes.SELECT,transaction:tx});
 if(prior.length){if(prior[0].status!=="posted")throw fail("SUPPLIER_TDS_PAYMENT_JOURNAL_REQUIRES_REVIEW",409);return {...prior[0],replayed:true,totalMinor:"0"};}
 const total=input.allocations.reduce((sum,a)=>sum+BigInt(a.amountMinor),0n);
 if(total<=0n||input.allocations.some(a=>BigInt(a.amountMinor)<=0n))throw fail("SUPPLIER_TDS_PAYMENT_AMOUNT_INVALID",400);
 const bankRows=await sequelize.query<any>("SELECT id,account_type FROM finance.accounts WHERE tenant_id=:tenantId AND code=:code AND is_active=true",{replacements:{tenantId,code:input.bankAccountCode},type:QueryTypes.SELECT,transaction:tx});
 if(!bankRows.length||bankRows[0].account_type!=="asset")throw fail("SUPPLIER_TDS_BANK_ACCOUNT_INVALID",400);
 const accountIds=[...new Set(input.allocations.map(a=>a.liabilityAccountId))];
 const liabilityRows=await sequelize.query<any>("SELECT id,account_type FROM finance.accounts WHERE tenant_id=:tenantId AND id IN (:ids) AND is_active=true",{replacements:{tenantId,ids:accountIds},type:QueryTypes.SELECT,transaction:tx});
 if(liabilityRows.length!==accountIds.length||liabilityRows.some(a=>a.account_type!=="liability"))throw fail("SUPPLIER_TDS_LIABILITY_ACCOUNT_INVALID",400);
 const codeRows=await sequelize.query<any>("SELECT id,code FROM finance.accounts WHERE tenant_id=:tenantId AND id IN (:ids)",{replacements:{tenantId,ids:accountIds},type:QueryTypes.SELECT,transaction:tx});
 const codeMap=new Map(codeRows.map((a:any)=>[a.id,a.code]));
 const lines:JournalLine[]=[
  ...input.allocations.map(a=>({accountCode:String(codeMap.get(a.liabilityAccountId)),debitMinor:a.amountMinor,creditMinor:"0",description:"Settle supplier TDS liability"})),
  {accountCode:input.bankAccountCode,debitMinor:"0",creditMinor:total.toString(),description:"TDS challan/bank payment"}
 ];
 const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.paymentDate,
  description:"Supplier TDS government payment "+input.challanReference,reference:input.challanReference,
  sourceType:"supplier_tds_payment",sourceId:input.requestId,currencyCode:input.currencyCode,lines,post:true});
 return {...journal,totalMinor:total.toString(),replayed:false};
}

export async function postExchangeInspectionReturnAccounting(tenantId:string,userId:string,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:tenantId+":exchange-inspection-accounting:"+quoteId},transaction:tx});
  const quote=await sequelize.query<any>(`SELECT q.id,q.order_id AS "orderId",q.store_id AS "storeId",q.currency_code AS "currencyCode",
   q.status,s.status AS "settlementStatus"
   FROM commerce.order_exchange_quotes q JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.id=:quoteId FOR UPDATE OF q,s`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!quote.length)throw fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  if(!["inspection_complete","fulfilled"].includes(quote[0].status))throw fail("EXCHANGE_INSPECTION_NOT_COMPLETE",409);
  if(quote[0].settlementStatus!=="settled")throw fail("EXCHANGE_PRICE_DIFFERENCE_NOT_SETTLED",409);
  const effects=await sequelize.query<any>(`SELECT e.id,e.inspection_line_id AS "inspectionLineId",e.effect_type AS "effectType",
   l.quantity::text AS quantity,l.disposition,l.created_at AS "createdAt",l.note,ol.variant_id AS "variantId"
   FROM commerce.order_exchange_inspection_inventory_effects e
   JOIN commerce.order_exchange_inspection_lines l ON l.id=e.inspection_line_id AND l.tenant_id=e.tenant_id
   JOIN commerce.order_lines ol ON ol.id=l.order_line_id AND ol.tenant_id=l.tenant_id
   WHERE e.tenant_id=:tenantId AND l.quote_id=:quoteId AND e.accounting_status IN ('pending','failed')
    AND ((e.effect_type='restock_receipt' AND e.status='posted') OR (e.effect_type='disposal_accounting' AND e.status='pending'))
   ORDER BY l.created_at,l.id FOR UPDATE OF e`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  const posted:any[]=[];
  for(const line of effects){
   const earlierPending=await sequelize.query<any>(`SELECT 1 FROM commerce.order_exchange_inspection_inventory_effects pe
    JOIN commerce.order_exchange_inspection_lines pl ON pl.id=pe.inspection_line_id AND pl.tenant_id=pe.tenant_id
    JOIN commerce.order_exchange_quotes pq ON pq.id=pl.quote_id AND pq.tenant_id=pl.tenant_id
    JOIN commerce.order_exchange_settlements ps ON ps.quote_id=pq.id AND ps.tenant_id=pq.tenant_id
    JOIN commerce.order_lines pol ON pol.id=pl.order_line_id AND pol.tenant_id=pl.tenant_id
    WHERE pe.tenant_id=:tenantId AND pq.order_id=:orderId AND pol.variant_id=:variantId
     AND pq.status='inspection_complete' AND ps.status='settled' AND pe.accounting_status<>'posted'
     AND (pl.created_at<:createdAt OR (pl.created_at=:createdAt AND pl.id<:lineId)) LIMIT 1`,
    {replacements:{tenantId,orderId:quote[0].orderId,variantId:line.variantId,createdAt:line.createdAt,lineId:line.inspectionLineId},type:QueryTypes.SELECT,transaction:tx});
   if(earlierPending.length)throw fail("EXCHANGE_RETURN_COGS_EARLIER_EFFECT_PENDING",409);
   const issue=await getInventoryIssueCostInTransaction(tx,tenantId,"ecommerce_order",quote[0].orderId,String(quote[0].currencyCode).trim(),String(line.createdAt).slice(0,10),line.variantId);
   if(!issue.movementCount||BigInt(issue.issuedMilli)<=0n)throw fail("EXCHANGE_ORIGINAL_STOCK_ISSUE_NOT_FOUND",409);
   const [whole,frac=""]=String(line.quantity).split("."),qty=BigInt(whole)*1000n+BigInt((frac+"000").slice(0,3));
   if(qty<=0n||qty>BigInt(issue.issuedMilli))throw fail("EXCHANGE_RETURN_COGS_QUANTITY_INVALID",409);
   const prior=await sequelize.query<any>(`SELECT
    (COALESCE((SELECT round(sum(rl.quantity)*1000)::bigint FROM commerce.order_return_lines rl
      JOIN commerce.order_cancellation_requests rr ON rr.id=rl.request_id AND rr.tenant_id=rl.tenant_id
      JOIN commerce.order_refunds rf ON rf.id=rr.refund_id AND rf.tenant_id=rr.tenant_id AND rf.status='confirmed'
      WHERE rl.tenant_id=:tenantId AND rl.order_id=:orderId AND rl.variant_id=:variantId AND rl.status IN ('restocked','disposed')
       AND (rl.processed_at<:createdAt OR (rl.processed_at=:createdAt AND rl.id<:lineId))),0)
     +COALESCE((SELECT round(sum(pl.quantity)*1000)::bigint FROM commerce.order_exchange_inspection_lines pl
      JOIN commerce.order_exchange_quotes pq ON pq.id=pl.quote_id AND pq.tenant_id=pl.tenant_id
      JOIN commerce.order_exchange_settlements ps ON ps.quote_id=pq.id AND ps.tenant_id=pq.tenant_id AND ps.status='settled'
      JOIN commerce.order_exchange_inspection_inventory_effects pe ON pe.inspection_line_id=pl.id AND pe.tenant_id=pl.tenant_id AND pe.accounting_status='posted'
      JOIN commerce.order_lines pol ON pol.id=pl.order_line_id AND pol.tenant_id=pl.tenant_id
      WHERE pl.tenant_id=:tenantId AND pq.order_id=:orderId AND pol.variant_id=:variantId AND (pl.created_at<:createdAt OR (pl.created_at=:createdAt AND pl.id<:lineId))),0))::text AS prior_milli,
    COALESCE((SELECT sum(jl.credit_minor) FROM finance.journal_entries j
      JOIN finance.journal_lines jl ON jl.journal_entry_id=j.id AND jl.tenant_id=j.tenant_id
      JOIN finance.accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id AND a.code='5000'
      WHERE j.tenant_id=:tenantId AND j.status='posted' AND jl.credit_minor>0 AND (
       (j.source_type IN ('commerce_return_cogs','commerce_return_disposal_loss') AND EXISTS(
        SELECT 1 FROM commerce.order_return_lines prl JOIN commerce.order_cancellation_requests pr ON pr.id=prl.request_id AND pr.tenant_id=prl.tenant_id
        JOIN commerce.order_refunds pf ON pf.id=pr.refund_id AND pf.tenant_id=pr.tenant_id AND pf.status='confirmed'
        WHERE prl.id::text=j.source_id AND prl.tenant_id=:tenantId AND prl.order_id=:orderId AND prl.variant_id=:variantId AND prl.processed_at<:createdAt))
       OR
       (j.source_type IN ('commerce_exchange_return_cogs','commerce_exchange_disposal_loss') AND EXISTS(
        SELECT 1 FROM commerce.order_exchange_inspection_lines pl JOIN commerce.order_exchange_quotes pq ON pq.id=pl.quote_id AND pq.tenant_id=pl.tenant_id
        JOIN commerce.order_exchange_settlements ps ON ps.quote_id=pq.id AND ps.tenant_id=pq.tenant_id AND ps.status='settled'
        JOIN commerce.order_lines pol ON pol.id=pl.order_line_id AND pol.tenant_id=pl.tenant_id
        JOIN commerce.order_exchange_inspection_inventory_effects pe ON pe.inspection_line_id=pl.id AND pe.tenant_id=pl.tenant_id AND pe.accounting_status='posted'
        WHERE pl.id::text=j.source_id AND pl.tenant_id=:tenantId AND pq.order_id=:orderId AND pol.variant_id=:variantId AND pl.created_at<:createdAt))
      )),0)::text AS prior_cost`,
    {replacements:{tenantId,orderId:quote[0].orderId,variantId:line.variantId,createdAt:line.createdAt,lineId:line.inspectionLineId},type:QueryTypes.SELECT,transaction:tx});
   const cumulative=BigInt(prior[0].prior_milli)+qty;if(cumulative>BigInt(issue.issuedMilli))throw fail("EXCHANGE_RETURN_COGS_CUMULATIVE_QUANTITY_EXCEEDED",409);
   const target=(BigInt(issue.costMinor)*cumulative+BigInt(issue.issuedMilli)/2n)/BigInt(issue.issuedMilli),delta=target-BigInt(prior[0].prior_cost);
   if(delta<0n)throw fail("EXCHANGE_RETURN_COGS_ALLOCATION_INVALID",409);
   let journalId:string|null=null;
   if(delta>0n){
    const entry=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(line.createdAt).slice(0,10),
     description:(line.disposition==='restock'?'Ecommerce exchange returned inventory COGS reversal ':'Ecommerce exchange disposal loss reclassification ')+line.inspectionLineId,
     reference:line.inspectionLineId,sourceType:line.disposition==='restock'?'commerce_exchange_return_cogs':'commerce_exchange_disposal_loss',
     sourceId:line.inspectionLineId,currencyCode:String(quote[0].currencyCode).trim(),lines:[
      {accountCode:line.disposition==='restock'?'1200':'5400',storeId:quote[0].storeId,debitMinor:delta.toString(),creditMinor:"0",description:line.disposition==='restock'?'Exchange returned goods inventory at original cost':'Exchange disposed goods loss at original cost'},
      {accountCode:"5000",storeId:quote[0].storeId,debitMinor:"0",creditMinor:delta.toString(),description:"Reclassify original ecommerce exchange COGS"}
     ],post:true});
    journalId=entry.id;
   }
   await sequelize.query("UPDATE commerce.order_exchange_inspection_inventory_effects SET accounting_status='posted',journal_entry_id=:journal,accounting_error=NULL,accounting_posted_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:line.id,journal:journalId},transaction:tx});
   posted.push({inspectionLineId:line.inspectionLineId,effectType:line.effectType,journalEntryId:journalId,cogsMinor:delta.toString()});
  }
  return {quoteId,postedCount:posted.length,items:posted};
 });
}

export async function postExchangeReplacementSaleJournal(tenantId:string,userId:string|null,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:tenantId+":exchange-replacement-sale:"+quoteId},transaction:tx});
  const q=await sequelize.query<any>(`SELECT q.id,q.store_id AS "storeId",q.status,q.currency_code AS "currencyCode",
   q.returned_value_minor::text AS "returnedValue",q.replacement_value_minor::text AS "replacementValue",
   q.difference_minor::text AS difference,q.settlement_type AS "settlementType",s.status AS "settlementStatus",s.settled_at AS "settledAt"
   FROM commerce.order_exchange_quotes q JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.id=:quoteId FOR UPDATE OF q,s`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!q.length)throw fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  if(!["inspection_complete","fulfilled"].includes(q[0].status)||q[0].settlementStatus!=="settled")throw fail("EXCHANGE_NOT_READY_FOR_SALE_ACCOUNTING",409);
  const prior=await sequelize.query<any>("SELECT id,journal_number AS \"journalNumber\",status FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='commerce_exchange_replacement_sale' AND source_id=:quoteId",
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].status!=="posted")throw fail("EXCHANGE_SALE_JOURNAL_REQUIRES_REVIEW",409);return {...prior[0],replayed:true};}
  const totals=await sequelize.query<any>(`SELECT COALESCE(sum(taxable_minor),0)::text AS revenue,COALESCE(sum(tax_minor),0)::text AS tax,
   COALESCE(sum(total_minor),0)::text AS total,
   COALESCE(sum((tax_snapshot->>'cgstMinor')::numeric),0)::text AS cgst,
   COALESCE(sum((tax_snapshot->>'sgstMinor')::numeric),0)::text AS sgst,
   COALESCE(sum((tax_snapshot->>'igstMinor')::numeric),0)::text AS igst,
   COALESCE(sum((tax_snapshot->>'cessMinor')::numeric),0)::text AS cess
   FROM commerce.order_exchange_quote_replacement_lines WHERE tenant_id=:tenantId AND quote_id=:quoteId`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  const t=totals[0],revenue=BigInt(t.revenue),tax=BigInt(t.tax),total=BigInt(t.total),returned=BigInt(q[0].returnedValue),difference=BigInt(q[0].difference);
  const cgst=BigInt(t.cgst),sgst=BigInt(t.sgst),igst=BigInt(t.igst),cess=BigInt(t.cess);
  if(total!==revenue+tax||cgst+sgst+igst+cess!==tax||total!==BigInt(q[0].replacementValue)||returned<=0n)throw fail("EXCHANGE_REPLACEMENT_TAX_TOTAL_MISMATCH",409);
  if(q[0].settlementType==="customer_due"&&difference<=0n||q[0].settlementType==="customer_refund"&&difference>=0n||q[0].settlementType==="even"&&difference!==0n)throw fail("EXCHANGE_SETTLEMENT_DIRECTION_MISMATCH",409);
  const lines:JournalLine[]=[];
  if(returned>0n)lines.push({accountCode:"2300",storeId:q[0].storeId,debitMinor:returned.toString(),creditMinor:"0",description:"Apply returned ecommerce goods credit to replacement sale"});
  if(difference>0n)lines.push({accountCode:"1020",storeId:q[0].storeId,debitMinor:difference.toString(),creditMinor:"0",description:"Customer exchange price difference collected"});
  if(difference<0n)lines.push({accountCode:"1020",storeId:q[0].storeId,debitMinor:"0",creditMinor:(-difference).toString(),description:"Customer exchange price difference refunded"});
  if(revenue>0n)lines.push({accountCode:"4000",storeId:q[0].storeId,debitMinor:"0",creditMinor:revenue.toString(),description:"Replacement merchandise sales"});
  for(const [code,amount,label] of [["2110",cgst,"Output CGST"],["2120",sgst,"Output SGST"],["2130",igst,"Output IGST"],["2140",cess,"Output cess"]] as [string,bigint,string][]){
   if(amount>0n)lines.push({accountCode:code,storeId:q[0].storeId,debitMinor:"0",creditMinor:amount.toString(),description:label+" on exchange replacement"});
  }
  const debits=lines.reduce((sum,line)=>sum+BigInt(line.debitMinor),0n),credits=lines.reduce((sum,line)=>sum+BigInt(line.creditMinor),0n);
  if(debits!==credits||debits!==returned+(difference>0n?difference:0n))throw fail("EXCHANGE_REPLACEMENT_SALE_JOURNAL_UNBALANCED",409);
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:String(q[0].settledAt??new Date().toISOString()).slice(0,10),
   description:"Ecommerce exchange replacement sale "+quoteId,reference:quoteId,sourceType:"commerce_exchange_replacement_sale",sourceId:quoteId,
   currencyCode:String(q[0].currencyCode).trim(),lines,post:true});
  await sequelize.query("UPDATE commerce.order_exchange_settlements SET sales_journal_entry_id=:journal,sales_journal_posted_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND quote_id=:quoteId",
   {replacements:{tenantId,quoteId,journal:journal.id},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_events(tenant_id,settlement_id,event_type,metadata)
   SELECT :tenantId,id,'replacement_sale_journal_posted',CAST(:metadata AS jsonb) FROM commerce.order_exchange_settlements WHERE tenant_id=:tenantId AND quote_id=:quoteId`,
   {replacements:{tenantId,quoteId,metadata:JSON.stringify({journalEntryId:journal.id})},transaction:tx});
  return {...journal,replayed:false};
 });
}

/** Orchestrates exchange return COGS and replacement-sale journals in recoverable, ordered steps. */
export async function postExchangeAccountingBundle(tenantId:string,userId:string,quoteId:string){
 const claim=await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:tenantId+":exchange-accounting-bundle:"+quoteId},transaction:tx});
  const q=await sequelize.query<any>(`SELECT q.id,q.status,s.status AS "settlementStatus" FROM commerce.order_exchange_quotes q
   JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.id=:quoteId FOR UPDATE OF q,s`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!q.length)throw fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  if(!["inspection_complete","fulfilled"].includes(q[0].status)||q[0].settlementStatus!=="settled")throw fail("EXCHANGE_NOT_READY_FOR_ACCOUNTING_BUNDLE",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.exchange_accounting_orchestrations(tenant_id,quote_id,status,attempts,started_at,updated_at)
   VALUES(:tenantId,:quoteId,'processing',1,now(),now())
   ON CONFLICT(tenant_id,quote_id) DO UPDATE SET status='processing',attempts=finance.exchange_accounting_orchestrations.attempts+1,
   last_error=NULL,started_at=now(),updated_at=now()
   WHERE (finance.exchange_accounting_orchestrations.status IN ('failed','cogs_posted') AND finance.exchange_accounting_orchestrations.next_attempt_at<=now())
    OR (finance.exchange_accounting_orchestrations.status='processing' AND finance.exchange_accounting_orchestrations.started_at<now()-interval '15 minutes')
   RETURNING status,attempts,cogs_posted_at,sales_posted_at`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length){const current=await sequelize.query<any>("SELECT status,attempts,cogs_posted_at AS \"cogsPostedAt\",sales_posted_at AS \"salesPostedAt\" FROM finance.exchange_accounting_orchestrations WHERE tenant_id=:tenantId AND quote_id=:quoteId",{replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});return {...current[0],completed:current[0]?.status==="completed",inProgress:current[0]?.status==="processing"};}
  return {...rows[0],completed:false,inProgress:false};
 });
 if(claim.completed)return {quoteId,status:"completed",replayed:true,...claim};
 if(claim.inProgress)return {quoteId,status:"processing",replayed:true,...claim};
 try{
  let cogs:any;
  if(!claim.cogs_posted_at){cogs=await postExchangeInspectionReturnAccounting(tenantId,userId,quoteId);
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE finance.exchange_accounting_orchestrations SET cogs_posted_at=now(),cogs_result=CAST(:result AS jsonb),status='cogs_posted',updated_at=now() WHERE tenant_id=:tenantId AND quote_id=:quoteId",{replacements:{tenantId,quoteId,result:JSON.stringify(cogs)},transaction:tx}));}
  else cogs={replayed:true};
  const sale=await postExchangeReplacementSaleJournal(tenantId,userId,quoteId);
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE finance.exchange_accounting_orchestrations SET sales_posted_at=now(),sales_journal_entry_id=:journal,status='completed',last_error=NULL,completed_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND quote_id=:quoteId",{replacements:{tenantId,quoteId,journal:sale.id},transaction:tx}));
  return {quoteId,status:"completed",replayed:false,cogs,salesJournal:sale};
 }catch(error){
  const code=error instanceof Error?error.message:"EXCHANGE_ACCOUNTING_BUNDLE_FAILED";
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE finance.exchange_accounting_orchestrations SET status=CASE WHEN attempts>=8 THEN 'dead_lettered' ELSE 'failed' END,
   last_error=:error,dead_lettered_at=CASE WHEN attempts>=8 THEN now() ELSE NULL END,
   next_attempt_at=CASE WHEN attempts>=8 THEN NULL ELSE now()+(LEAST(3600,30*power(2,LEAST(attempts,7)))::int*interval '1 second') END,
   updated_at=now() WHERE tenant_id=:tenantId AND quote_id=:quoteId",{replacements:{tenantId,quoteId,error:code.slice(0,180)},transaction:tx}));
  throw error;
 }
}
export async function listExchangeAccountingOrchestrations(tenantId:string,limit=50){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.quote_id AS "quoteId",o.status,o.attempts,o.last_error AS "lastError",
 o.cogs_posted_at AS "cogsPostedAt",o.sales_posted_at AS "salesPostedAt",o.sales_journal_entry_id AS "salesJournalEntryId",
 o.started_at AS "startedAt",o.completed_at AS "completedAt",o.next_attempt_at AS "nextAttemptAt",o.dead_lettered_at AS "deadLetteredAt",o.updated_at AS "updatedAt"
 FROM finance.exchange_accounting_orchestrations o WHERE o.tenant_id=:tenantId ORDER BY o.updated_at DESC,o.quote_id LIMIT :limit`,
 {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listExchangeLifecycleReconciliation(tenantId:string,limit=100){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`WITH base AS (
 SELECT q.id AS quote_id,q.order_id,q.store_id,q.status AS quote_status,q.settlement_type,q.difference_minor,s.id AS settlement_id,
 s.status AS settlement_status,s.amount_minor,s.currency_code,s.sales_journal_entry_id,
 f.status AS fulfilment_status,f.id AS fulfilment_id,f.carrier_code AS fulfilment_carrier_code,
 f.tracking_code AS fulfilment_tracking_code,f.carrier_status AS fulfilment_carrier_status,
 cs.status AS carrier_shipment_status,cs.provider_shipment_id,cs.tracking_code AS carrier_shipment_tracking_code,
 COALESCE(ls.line_count,0)::int AS replacement_line_count,COALESCE(ls.issued_count,0)::int AS replacement_issued_count,
 COALESCE(ls.failed_count,0)::int AS replacement_failed_count,dp.verified_at AS delivery_proof_verified_at,
 EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_delivery_proofs p WHERE p.tenant_id=q.tenant_id AND p.fulfilment_id=f.id) AS has_delivery_proof,
 COALESCE(e.effect_count,0)::int AS effect_count,COALESCE(e.pending_accounting,0)::int AS pending_accounting,
 COALESCE(e.bad_cogs_journals,0)::int AS bad_cogs_journals,
 COALESCE(pa.confirmed_count,0)::int AS confirmed_payments,COALESCE(pa.confirmed_amount,'0') AS confirmed_payment_amount,COALESCE(pa.evidence_issue_count,0)::int AS payment_evidence_issue_count,COALESCE(pa.duplicate_provider_reference_count,0)::int AS duplicate_provider_reference_count,COALESCE(pa.confirmed_count,0)::int AS confirmed_payment_attempt_count,COALESCE(pa.stale_attempt_count,0)::int AS stale_payment_attempt_count,pa.latest_attempt_status AS latest_payment_attempt_status,pa.latest_attempt_expires_at AS latest_payment_attempt_expires_at,pa.latest_attempt_updated_at AS latest_payment_attempt_updated_at,pa.latest_attempt_error AS latest_payment_attempt_error,pa.provider_reference AS payment_provider_reference,pa.payment_link_id,pa.confirmed_at AS payment_confirmed_at,COALESCE(rf.confirmed_count,0)::int AS confirmed_refunds,COALESCE(rf.confirmed_amount,'0') AS confirmed_refund_amount,COALESCE(rf.evidence_issue_count,0)::int AS refund_evidence_issue_count,rf.refund_status,rf.provider_refund_reference,COALESCE(rf.dispatch_attempts,0)::int AS refund_dispatch_attempts,rf.last_error AS refund_last_error,COALESCE(rf.stale_refund_attempt_count,0)::int AS stale_refund_attempt_count,rf.refund_last_updated_at,rf.refund_confirmed_at,rf.refund_next_attempt_at,rf.refund_last_attempt_at,COALESCE(rrv.review_count,0)::int AS refund_review_count,rrv.latest_review_note AS refund_latest_review_note,rrv.latest_review_actor AS refund_latest_review_actor,rrv.latest_review_at AS refund_latest_review_at,rrv.prior_dispatch_attempts AS refund_review_prior_attempts,rrv.review_history AS refund_review_history,
 sj.status AS sale_journal_status,COALESCE(sjl.debits,0)::text AS sale_debits,COALESCE(sjl.credits,0)::text AS sale_credits,
 o.status AS orchestration_status,o.last_error AS orchestration_error
 FROM commerce.order_exchange_quotes q
 JOIN commerce.order_exchange_settlements s ON s.tenant_id=q.tenant_id AND s.quote_id=q.id
 LEFT JOIN commerce.order_exchange_replacement_fulfilments f ON f.tenant_id=q.tenant_id AND f.quote_id=q.id
 LEFT JOIN LATERAL(SELECT cs.status,cs.provider_shipment_id,cs.tracking_code FROM delivery.carrier_shipments cs
  WHERE cs.tenant_id=q.tenant_id AND cs.exchange_fulfilment_id=f.id ORDER BY cs.created_at DESC,cs.id DESC LIMIT 1) cs ON true
 LEFT JOIN LATERAL(SELECT count(*) AS line_count,count(*) FILTER(WHERE l.status='issued') AS issued_count,
  count(*) FILTER(WHERE l.status='failed') AS failed_count FROM commerce.order_exchange_replacement_fulfilment_lines l
  WHERE l.tenant_id=q.tenant_id AND l.fulfilment_id=f.id) ls ON true
 LEFT JOIN LATERAL(SELECT max(p.verified_at) AS verified_at FROM commerce.order_exchange_replacement_delivery_proofs p
  WHERE p.tenant_id=q.tenant_id AND p.fulfilment_id=f.id) dp ON true
 LEFT JOIN LATERAL(SELECT count(*) AS effect_count,count(*) FILTER(WHERE x.accounting_status<>'posted') AS pending_accounting,
 count(*) FILTER(WHERE x.journal_entry_id IS NOT NULL AND (j.id IS NULL OR j.status<>'posted' OR COALESCE(jl.debits,0)<>COALESCE(jl.credits,0))) AS bad_cogs_journals
 FROM commerce.order_exchange_inspection_inventory_effects x
 LEFT JOIN finance.journal_entries j ON j.tenant_id=x.tenant_id AND j.id=x.journal_entry_id
 LEFT JOIN LATERAL(SELECT sum(l.debit_minor) AS debits,sum(l.credit_minor) AS credits FROM finance.journal_lines l WHERE l.tenant_id=j.tenant_id AND l.journal_entry_id=j.id) jl ON true
 WHERE x.tenant_id=q.tenant_id AND x.inspection_line_id IN (SELECT il.id FROM commerce.order_exchange_inspection_lines il WHERE il.tenant_id=q.tenant_id AND il.quote_id=q.id)) e ON true
 LEFT JOIN LATERAL(SELECT count(*) FILTER(WHERE a.status='confirmed') AS confirmed_count,
 COALESCE(sum(a.amount_minor) FILTER(WHERE a.status='confirmed'),0)::text AS confirmed_amount,
 count(*) FILTER(WHERE a.status='confirmed' AND (a.provider_reference IS NULL OR a.payload_hash IS NULL OR a.provider_session_id IS NULL OR
  a.amount_minor<>s.amount_minor OR upper(a.currency_code)<>upper(s.currency_code) OR
  s.provider_reference IS DISTINCT FROM a.provider_reference OR
  NOT EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_payment_events ev
   WHERE ev.tenant_id=a.tenant_id AND ev.settlement_id=a.settlement_id AND ev.event_type='payment_confirmed'
    AND ev.provider_reference=a.provider_reference AND ev.payload_hash=a.payload_hash))) AS evidence_issue_count,
 count(*) FILTER(WHERE a.status='confirmed' AND a.provider_reference IS NOT NULL AND EXISTS(
  SELECT 1 FROM commerce.order_exchange_settlement_payment_attempts dup
  WHERE dup.tenant_id=a.tenant_id AND dup.provider_reference=a.provider_reference AND dup.status='confirmed' AND dup.id<>a.id)) AS duplicate_provider_reference_count,
 max(a.provider_reference) FILTER(WHERE a.status='confirmed') AS provider_reference,
 max(a.provider_session_id) FILTER(WHERE a.status='confirmed') AS payment_link_id,
 max(a.updated_at) FILTER(WHERE a.status='confirmed') AS confirmed_at,
 count(*) FILTER(WHERE (a.status IN ('requesting','unknown') AND a.updated_at<now()-interval '15 minutes') OR (a.status='ready' AND a.expires_at<=now())) AS stale_attempt_count,
 max(a.status) FILTER(WHERE a.attempt_number=(SELECT max(ax.attempt_number) FROM commerce.order_exchange_settlement_payment_attempts ax WHERE ax.tenant_id=a.tenant_id AND ax.settlement_id=a.settlement_id)) AS latest_attempt_status,
 max(a.expires_at) FILTER(WHERE a.attempt_number=(SELECT max(ax.attempt_number) FROM commerce.order_exchange_settlement_payment_attempts ax WHERE ax.tenant_id=a.tenant_id AND ax.settlement_id=a.settlement_id)) AS latest_attempt_expires_at,
 max(a.updated_at) FILTER(WHERE a.attempt_number=(SELECT max(ax.attempt_number) FROM commerce.order_exchange_settlement_payment_attempts ax WHERE ax.tenant_id=a.tenant_id AND ax.settlement_id=a.settlement_id)) AS latest_attempt_updated_at,
 max(a.last_error) FILTER(WHERE a.attempt_number=(SELECT max(ax.attempt_number) FROM commerce.order_exchange_settlement_payment_attempts ax WHERE ax.tenant_id=a.tenant_id AND ax.settlement_id=a.settlement_id)) AS latest_attempt_error
 FROM commerce.order_exchange_settlement_payment_attempts a WHERE a.tenant_id=q.tenant_id AND a.settlement_id=s.id) pa ON true
 LEFT JOIN LATERAL(SELECT count(*) FILTER(WHERE x.status='confirmed') AS confirmed_count,
 COALESCE(sum(x.amount_minor) FILTER(WHERE x.status='confirmed'),0)::text AS confirmed_amount,
 count(*) FILTER(WHERE x.status='confirmed' AND (x.provider_refund_reference IS NULL OR x.confirmed_at IS NULL OR x.payload_hash IS NULL OR
  x.amount_minor<>s.amount_minor OR upper(x.currency_code)<>upper(s.currency_code) OR
  NOT EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_refund_events ev WHERE ev.tenant_id=x.tenant_id AND ev.refund_id=x.id
   AND ev.event_type='refund_confirmed' AND ev.provider_reference=x.provider_refund_reference AND ev.payload_hash=x.payload_hash) OR
  x.original_payment_reference IS DISTINCT FROM (SELECT op.provider_reference FROM commerce.order_payments op
   WHERE op.tenant_id=q.tenant_id AND op.order_id=q.order_id AND op.status='confirmed' AND op.provider_code='razorpay'
   ORDER BY op.updated_at DESC,op.id DESC LIMIT 1))) AS evidence_issue_count,
 max(x.status) AS refund_status,max(x.provider_refund_reference) AS provider_refund_reference,
 COALESCE(sum(x.dispatch_attempts),0)::int AS dispatch_attempts,max(x.last_error) AS last_error,
 count(*) FILTER(WHERE x.status IN ('pending_dispatch','submitted','outcome_unknown') AND x.updated_at<now()-interval '15 minutes') AS stale_refund_attempt_count,
 max(x.updated_at) AS refund_last_updated_at,max(x.confirmed_at) AS refund_confirmed_at,
 max(x.next_attempt_at) AS refund_next_attempt_at,max(x.last_attempt_at) AS refund_last_attempt_at
 FROM commerce.order_exchange_settlement_refunds x WHERE x.tenant_id=q.tenant_id AND x.settlement_id=s.id) rf ON true
 LEFT JOIN LATERAL(SELECT
  (SELECT count(*)::int FROM commerce.order_exchange_settlement_refund_review_events ec
   JOIN commerce.order_exchange_settlement_refunds rc ON rc.id=ec.refund_id AND rc.tenant_id=ec.tenant_id
   WHERE ec.tenant_id=q.tenant_id AND rc.settlement_id=s.id) AS review_count,
  (SELECT ev.note FROM commerce.order_exchange_settlement_refund_review_events ev
   JOIN commerce.order_exchange_settlement_refunds er ON er.id=ev.refund_id AND er.tenant_id=ev.tenant_id
   WHERE ev.tenant_id=q.tenant_id AND er.settlement_id=s.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 1) AS latest_review_note,
  (SELECT ev.actor_user_id FROM commerce.order_exchange_settlement_refund_review_events ev
   JOIN commerce.order_exchange_settlement_refunds er ON er.id=ev.refund_id AND er.tenant_id=ev.tenant_id
   WHERE ev.tenant_id=q.tenant_id AND er.settlement_id=s.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 1) AS latest_review_actor,
  (SELECT ev.occurred_at FROM commerce.order_exchange_settlement_refund_review_events ev
   JOIN commerce.order_exchange_settlement_refunds er ON er.id=ev.refund_id AND er.tenant_id=ev.tenant_id
   WHERE ev.tenant_id=q.tenant_id AND er.settlement_id=s.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 1) AS latest_review_at,
  (SELECT ev.prior_dispatch_attempts FROM commerce.order_exchange_settlement_refund_review_events ev
   JOIN commerce.order_exchange_settlement_refunds er ON er.id=ev.refund_id AND er.tenant_id=ev.tenant_id
   WHERE ev.tenant_id=q.tenant_id AND er.settlement_id=s.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 1) AS prior_dispatch_attempts,
  (SELECT jsonb_agg(jsonb_build_object('action',h.action,'note',h.note,'actorUserId',h.actor_user_id,
    'occurredAt',h.occurred_at,'priorDispatchAttempts',h.prior_dispatch_attempts) ORDER BY h.occurred_at DESC,h.id DESC)
   FROM (SELECT ev.* FROM commerce.order_exchange_settlement_refund_review_events ev
    JOIN commerce.order_exchange_settlement_refunds er ON er.id=ev.refund_id AND er.tenant_id=ev.tenant_id
    WHERE ev.tenant_id=q.tenant_id AND er.settlement_id=s.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 10) h) AS review_history
 ) rrv ON true
 LEFT JOIN finance.journal_entries sj ON sj.tenant_id=q.tenant_id AND sj.id=s.sales_journal_entry_id
 LEFT JOIN LATERAL(SELECT sum(l.debit_minor) AS debits,sum(l.credit_minor) AS credits FROM finance.journal_lines l WHERE l.tenant_id=sj.tenant_id AND l.journal_entry_id=sj.id) sjl ON true
 LEFT JOIN finance.exchange_accounting_orchestrations o ON o.tenant_id=q.tenant_id AND o.quote_id=q.id
 WHERE q.tenant_id=:tenantId
 ), flagged AS (
 SELECT *,ARRAY_REMOVE(ARRAY[
 CASE WHEN amount_minor<>abs(difference_minor) THEN 'SETTLEMENT_AMOUNT_MISMATCH' END,
 CASE WHEN settlement_type='even' AND (settlement_status<>'settled' OR amount_minor<>0) THEN 'EVEN_SETTLEMENT_INVALID' END,
 CASE WHEN settlement_type='customer_due' AND settlement_status='settled' AND confirmed_payments=0 THEN 'CUSTOMER_DUE_MISSING_CONFIRMED_PAYMENT' END,
 CASE WHEN confirmed_payments>0 AND payment_evidence_issue_count>0 THEN 'CUSTOMER_PAYMENT_PROVIDER_EVIDENCE_INCOMPLETE' END,
 CASE WHEN duplicate_provider_reference_count>0 THEN 'CUSTOMER_PAYMENT_DUPLICATE_PROVIDER_REFERENCE' END,
 CASE WHEN confirmed_payment_attempt_count>1 THEN 'CUSTOMER_PAYMENT_MULTIPLE_CONFIRMED_ATTEMPTS' END,
 CASE WHEN stale_payment_attempt_count>0 THEN 'CUSTOMER_PAYMENT_ATTEMPT_STALE_OR_EXPIRED' END,
 CASE WHEN settlement_type='customer_due' AND settlement_status='settled' AND confirmed_payment_amount<>amount_minor::text THEN 'CUSTOMER_PAYMENT_AMOUNT_MISMATCH' END,
 CASE WHEN settlement_type='customer_refund' AND settlement_status='settled' AND confirmed_refunds=0 THEN 'CUSTOMER_REFUND_MISSING_CONFIRMED_REFUND' END,
 CASE WHEN settlement_type='customer_refund' AND settlement_status='settled' AND confirmed_refund_amount<>amount_minor::text THEN 'CUSTOMER_REFUND_AMOUNT_MISMATCH' END,
 CASE WHEN confirmed_refunds>0 AND refund_evidence_issue_count>0 THEN 'CUSTOMER_REFUND_PROVIDER_EVIDENCE_INCOMPLETE' END,
 CASE WHEN stale_refund_attempt_count>0 THEN 'CUSTOMER_REFUND_ATTEMPT_STALE_REQUIRES_RECONCILIATION' END,
 CASE WHEN settlement_status IN ('payment_due','payment_pending','refund_due','refund_pending','outcome_unknown','manual_review','failed') THEN 'SETTLEMENT_NOT_FINAL' END,
 CASE WHEN effect_count>0 AND pending_accounting>0 THEN 'RETURN_COGS_ACCOUNTING_PENDING' END,
 CASE WHEN bad_cogs_journals>0 THEN 'RETURN_COGS_JOURNAL_INVALID' END,
 CASE WHEN quote_status IN ('inspection_complete','fulfilled') AND settlement_status='settled' AND sales_journal_entry_id IS NULL THEN 'REPLACEMENT_SALE_JOURNAL_MISSING' END,
 CASE WHEN sales_journal_entry_id IS NOT NULL AND (sale_journal_status IS DISTINCT FROM 'posted' OR sale_debits<>sale_credits) THEN 'REPLACEMENT_SALE_JOURNAL_INVALID' END,
 CASE WHEN quote_status='fulfilled' AND (fulfilment_id IS NULL OR fulfilment_status<>'delivered') THEN 'FULFILMENT_DELIVERY_STATE_MISMATCH' END,
 CASE WHEN fulfilment_status='delivered' AND (NOT has_delivery_proof OR delivery_proof_verified_at IS NULL) THEN 'FULFILMENT_DELIVERY_PROOF_MISSING' END,
 CASE WHEN fulfilment_status IN ('inventory_issued','shipped','in_transit','awaiting_recipient_proof','delivered')
  AND (replacement_line_count=0 OR replacement_issued_count<>replacement_line_count) THEN 'REPLACEMENT_INVENTORY_ISSUE_INCOMPLETE' END,
 CASE WHEN fulfilment_status IN ('shipped','in_transit','awaiting_recipient_proof','delivered')
  AND COALESCE(carrier_shipment_tracking_code,fulfilment_tracking_code,'')='' THEN 'REPLACEMENT_CARRIER_TRACKING_MISSING' END,
 CASE WHEN carrier_shipment_status IN ('creating','outcome_unknown','failed','manual_review') THEN 'REPLACEMENT_CARRIER_BOOKING_REQUIRES_REVIEW' END,
 CASE WHEN orchestration_status='failed' THEN 'ACCOUNTING_ORCHESTRATION_FAILED' END,
 CASE WHEN orchestration_status='dead_lettered' THEN 'ACCOUNTING_ORCHESTRATION_DEAD_LETTERED' END
 ],NULL) AS issue_codes FROM base
 )
 SELECT quote_id AS "quoteId",quote_status AS "quoteStatus",settlement_type AS "settlementType",
 settlement_status AS "settlementStatus",amount_minor::text AS "settlementAmountMinor",difference_minor::text AS "differenceMinor",
 fulfilment_status AS "fulfilmentStatus",has_delivery_proof AS "hasDeliveryProof",delivery_proof_verified_at AS "deliveryProofVerifiedAt",
 fulfilment_carrier_code AS "carrierCode",COALESCE(carrier_shipment_tracking_code,fulfilment_tracking_code) AS "trackingCode",
 fulfilment_carrier_status AS "carrierStatus",carrier_shipment_status AS "carrierShipmentStatus",provider_shipment_id AS "providerShipmentId",
 replacement_line_count AS "replacementLineCount",replacement_issued_count AS "replacementIssuedCount",replacement_failed_count AS "replacementFailedCount",
 effect_count AS "returnEffectCount",pending_accounting AS "pendingAccountingEffects",bad_cogs_journals AS "invalidCogsJournals",
 confirmed_payments AS "confirmedPaymentAttempts",confirmed_payment_amount AS "confirmedPaymentAmountMinor",payment_evidence_issue_count AS "paymentEvidenceIssueCount",duplicate_provider_reference_count AS "duplicateProviderReferenceCount",confirmed_payment_attempt_count AS "confirmedPaymentAttemptCount",stale_payment_attempt_count AS "stalePaymentAttemptCount",latest_payment_attempt_status AS "latestPaymentAttemptStatus",latest_payment_attempt_expires_at AS "latestPaymentAttemptExpiresAt",latest_payment_attempt_updated_at AS "latestPaymentAttemptUpdatedAt",latest_payment_attempt_error AS "latestPaymentAttemptError",payment_provider_reference AS "paymentProviderReference",payment_link_id AS "paymentLinkId",payment_confirmed_at AS "paymentConfirmedAt",confirmed_refunds AS "confirmedRefunds",confirmed_refund_amount AS "confirmedRefundAmountMinor",refund_evidence_issue_count AS "refundEvidenceIssueCount",refund_status AS "refundStatus",provider_refund_reference AS "providerRefundReference",refund_dispatch_attempts AS "refundDispatchAttempts",refund_last_error AS "refundLastError",stale_refund_attempt_count AS "staleRefundAttemptCount",refund_last_updated_at AS "refundLastUpdatedAt",refund_confirmed_at AS "refundConfirmedAt",refund_next_attempt_at AS "refundNextAttemptAt",refund_last_attempt_at AS "refundLastAttemptAt",refund_review_count AS "refundReviewCount",refund_latest_review_note AS "refundLatestReviewNote",refund_latest_review_actor AS "refundLatestReviewActor",refund_latest_review_at AS "refundLatestReviewAt",refund_review_prior_attempts AS "refundReviewPriorAttempts",refund_review_history AS "refundReviewHistory",
 sales_journal_entry_id AS "salesJournalEntryId",sale_journal_status AS "salesJournalStatus",
 orchestration_status AS "orchestrationStatus",orchestration_error AS "orchestrationError",issue_codes AS "issueCodes"
 FROM flagged WHERE cardinality(issue_codes)>0 ORDER BY quote_id LIMIT :limit`,
 {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
}

export async function processExchangeAccountingBacklog(tenantId:string,userId:string,limit=10){
 const candidates=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.id FROM commerce.order_exchange_quotes q
 JOIN commerce.order_exchange_settlements s ON s.tenant_id=q.tenant_id AND s.quote_id=q.id
 LEFT JOIN finance.exchange_accounting_orchestrations o ON o.tenant_id=q.tenant_id AND o.quote_id=q.id
 WHERE q.tenant_id=:tenantId AND q.status IN ('inspection_complete','fulfilled') AND s.status='settled'
 AND (s.sales_journal_entry_id IS NULL OR EXISTS(SELECT 1 FROM commerce.order_exchange_inspection_lines il
  JOIN commerce.order_exchange_inspection_inventory_effects e ON e.tenant_id=il.tenant_id AND e.inspection_line_id=il.id
  WHERE il.tenant_id=q.tenant_id AND il.quote_id=q.id AND e.accounting_status<>'posted'))
 AND (o.quote_id IS NULL OR (o.status IN ('failed','cogs_posted') AND o.next_attempt_at<=now()) OR (o.status='processing' AND o.started_at<now()-interval '15 minutes'))
 ORDER BY q.updated_at,q.id LIMIT :limit`,
 {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
 const results:any[]=[];
 for(const candidate of candidates){try{results.push(await postExchangeAccountingBundle(tenantId,userId,candidate.id));}
  catch(error){results.push({quoteId:candidate.id,status:"failed",error:error instanceof Error?error.message:"EXCHANGE_ACCOUNTING_BUNDLE_FAILED"});}}
 return {candidateCount:candidates.length,completedCount:results.filter(x=>x.status==="completed").length,
  failedCount:results.filter(x=>x.status==="failed").length,items:results};
}

export async function retryDeadLetteredExchangeAccounting(tenantId:string,userId:string,quoteId:string){
 await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT status FROM finance.exchange_accounting_orchestrations WHERE tenant_id=:tenantId AND quote_id=:quoteId FOR UPDATE",
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("EXCHANGE_ACCOUNTING_ORCHESTRATION_NOT_FOUND",404);
  if(rows[0].status!=="dead_lettered")throw fail("EXCHANGE_ACCOUNTING_ORCHESTRATION_NOT_DEAD_LETTERED",409);
  await sequelize.query("UPDATE finance.exchange_accounting_orchestrations SET status='failed',attempts=0,next_attempt_at=now(),dead_lettered_at=NULL,last_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND quote_id=:quoteId",
   {replacements:{tenantId,quoteId},transaction:tx});
 });
 return postExchangeAccountingBundle(tenantId,userId,quoteId);
}

export async function reconcileExchangeSettlementPaymentForFinance(tenantId:string,userId:string,quoteId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT order_id AS \"orderId\" FROM commerce.order_exchange_quotes WHERE tenant_id=:tenantId AND id=:quoteId",
  {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
 return reconcileOrderExchangeSettlementPayment(tenantId,userId,quoteId,rows[0].orderId);
}
export async function dispatchOrReconcileExchangeSettlementRefundForFinance(tenantId:string,userId:string,quoteId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT store_id AS \"storeId\" FROM commerce.order_exchange_quotes WHERE tenant_id=:tenantId AND id=:quoteId",
  {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
 return dispatchOrderExchangeSettlementRefund(tenantId,rows[0].storeId,userId,quoteId);
}
export async function reopenExchangeSettlementRefundAfterReviewForFinance(tenantId:string,userId:string,quoteId:string,note:string){
 return reopenOrderExchangeSettlementRefundAfterReview(tenantId,userId,quoteId,note);
}

export async function listExchangeSettlementRefundReopenRequestsForFinance(tenantId:string){return listExchangeSettlementRefundReopenRequests(tenantId);}
export async function reviewExchangeSettlementRefundReopenRequestForFinance(tenantId:string,userId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){return reviewExchangeSettlementRefundReopenRequest(tenantId,userId,requestId,input);}

export async function listExchangeSettlementRefundReopenHistoryForFinance(tenantId:string,quoteId:string){return listExchangeSettlementRefundReopenHistory(tenantId,quoteId);}
