import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const validCurrency=(v:string)=>/^[A-Z]{3}$/.test(v);
export async function createFinanceExchangeRate(tenantId:string,userId:string,input:{baseCurrencyCode:string;quoteCurrencyCode:string;effectiveOn:string;rate:string;source:string;sourceReference?:string|null}){
 if(!validCurrency(input.baseCurrencyCode)||!validCurrency(input.quoteCurrencyCode)||input.baseCurrencyCode===input.quoteCurrencyCode||!/^\d{1,12}(\.\d{1,12})?$/.test(input.rate)||Number(input.rate)<=0)fail("INVALID_EXCHANGE_RATE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)fail("FINANCE_NOT_INITIALIZED",409);
  await sequelize.query(`INSERT INTO finance.accounts(tenant_id,code,name,account_type,normal_balance,is_system)
   VALUES(:tenantId,'5700','Realized foreign exchange loss','expense','debit',true),(:tenantId,'4210','Realized foreign exchange gain','revenue','credit',true)
   ON CONFLICT(tenant_id,code) DO NOTHING`,{replacements:{tenantId},transaction:tx});
  const fxAccounts=await sequelize.query<any>("SELECT code,account_type FROM finance.accounts WHERE tenant_id=:tenantId AND code IN ('5700','4210')",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(fxAccounts.some((a:any)=>a.code==="5700"&&a.account_type!=="expense"||a.code==="4210"&&a.account_type!=="revenue"))fail("FX_ACCOUNT_CODE_TYPE_CONFLICT",409);
  if(input.quoteCurrencyCode!==String(settings[0].functional_currency_code).trim())fail("FX_QUOTE_MUST_BE_FUNCTIONAL_CURRENCY",400);
  const rows=await sequelize.query<any>(`INSERT INTO finance.exchange_rates(tenant_id,base_currency_code,quote_currency_code,effective_on,rate,source,source_reference,created_by)
   VALUES(:tenantId,:base,:quote,:date,:rate,:source,:reference,:userId)
   ON CONFLICT(tenant_id,base_currency_code,quote_currency_code,effective_on) DO NOTHING
   RETURNING id,base_currency_code AS "baseCurrencyCode",quote_currency_code AS "quoteCurrencyCode",effective_on AS "effectiveOn",rate::text,source,source_reference AS "sourceReference"`,
   {replacements:{tenantId,base:input.baseCurrencyCode,quote:input.quoteCurrencyCode,date:input.effectiveOn,rate:input.rate,source:input.source,reference:input.sourceReference??null,userId},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length)return rows[0];
  const prior=await sequelize.query<any>(`SELECT id,base_currency_code AS "baseCurrencyCode",quote_currency_code AS "quoteCurrencyCode",effective_on AS "effectiveOn",
   rate::text,source,source_reference AS "sourceReference" FROM finance.exchange_rates
   WHERE tenant_id=:tenantId AND base_currency_code=:base AND quote_currency_code=:quote AND effective_on=:date`,
   {replacements:{tenantId,base:input.baseCurrencyCode,quote:input.quoteCurrencyCode,date:input.effectiveOn},type:QueryTypes.SELECT,transaction:tx});
  const normalized=(v:string)=>{const [w,f=""]=String(v).split(".");return BigInt(w).toString()+"."+(f+"0".repeat(12)).slice(0,12);};
  if(!prior.length||normalized(String(prior[0].rate))!==normalized(input.rate)||prior[0].source!==input.source||
   String(prior[0].sourceReference??"")!==String(input.sourceReference??""))fail("FX_RATE_EFFECTIVE_DATE_ALREADY_EXISTS",409);
  return prior[0];
 });
}
export async function listFinanceExchangeRates(tenantId:string,limit=100){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,base_currency_code AS "baseCurrencyCode",quote_currency_code AS "quoteCurrencyCode",
  effective_on AS "effectiveOn",rate::text,source,source_reference AS "sourceReference",created_at AS "createdAt"
  FROM finance.exchange_rates WHERE tenant_id=:tenantId ORDER BY effective_on DESC,created_at DESC LIMIT :limit`,
  {replacements:{tenantId,limit},type:QueryTypes.SELECT,transaction:tx}));
}
function toFunctionalMinor(amount:string,rate:string){
 const [whole,frac=""]=rate.split("."),den=10n**BigInt(frac.length),num=BigInt(whole)*den+BigInt(frac||"0");
 if(!/^\d{1,14}$/.test(amount)||num<=0n)fail("INVALID_FX_AMOUNT",400);
 return ((BigInt(amount)*num+den/2n)/den).toString();
}
export async function previewFinanceFxConversion(tenantId:string,input:{amountMinor:string;baseCurrencyCode:string;date:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)fail("FINANCE_NOT_INITIALIZED",409);const quote=String(settings[0].functional_currency_code).trim();
  if(input.baseCurrencyCode===quote)return{amountMinor:input.amountMinor,functionalAmountMinor:input.amountMinor,baseCurrencyCode:quote,quoteCurrencyCode:quote,rate:"1",effectiveOn:input.date};
  const rows=await sequelize.query<any>(`SELECT rate::text,effective_on AS "effectiveOn" FROM finance.exchange_rates
   WHERE tenant_id=:tenantId AND base_currency_code=:base AND quote_currency_code=:quote AND effective_on<=:date::date ORDER BY effective_on DESC LIMIT 1`,
   {replacements:{tenantId,base:input.baseCurrencyCode,quote,date:input.date},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_RATE_NOT_FOUND_FOR_DATE",404);
  return{amountMinor:input.amountMinor,functionalAmountMinor:toFunctionalMinor(input.amountMinor,String(rows[0].rate)),baseCurrencyCode:input.baseCurrencyCode,quoteCurrencyCode:quote,rate:String(rows[0].rate),effectiveOn:rows[0].effectiveOn};
 });
}
export async function importFinanceBankStatement(tenantId:string,userId:string,input:{
 accountCode:string;statementReference:string;fromDate:string;toDate:string;currencyCode:string;openingBalanceMinor:string;closingBalanceMinor:string;
 lines:{lineReference:string;transactionDate:string;description:string;direction:"credit"|"debit";amountMinor:string;externalReference?:string|null}[];
}){
 if(!input.lines.length||input.lines.length>10000||input.toDate<input.fromDate||!validCurrency(input.currencyCode)||
  !/^\d{1,16}$/.test(input.openingBalanceMinor)||!/^\d{1,16}$/.test(input.closingBalanceMinor))fail("INVALID_BANK_STATEMENT",400);
 const refs=new Set<string>();let net=0n;
 for(const l of input.lines){if(!l.lineReference.trim()||l.lineReference.length>180||refs.has(l.lineReference)||l.transactionDate<input.fromDate||l.transactionDate>input.toDate||
  !/^\d{1,16}$/.test(l.amountMinor)||BigInt(l.amountMinor)<=0n||l.description.length>500)fail("INVALID_BANK_STATEMENT_LINE",400);
  refs.add(l.lineReference);net+=l.direction==="credit"?BigInt(l.amountMinor):-BigInt(l.amountMinor);}
 if(BigInt(input.openingBalanceMinor)+net!==BigInt(input.closingBalanceMinor))fail("BANK_STATEMENT_CLOSING_BALANCE_MISMATCH",400);
 return withTenantTransaction(tenantId,async tx=>{
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length||String(settings[0].functional_currency_code).trim()!==input.currencyCode)fail("BANK_STATEMENT_MUST_USE_FUNCTIONAL_CURRENCY",409);
  const accounts=await sequelize.query<any>("SELECT id,account_type,code FROM finance.accounts WHERE tenant_id=:tenantId AND code=:code AND is_active=true",{replacements:{tenantId,code:input.accountCode},type:QueryTypes.SELECT,transaction:tx});
  if(!accounts.length||accounts[0].account_type!=="asset"||["1000","1020"].includes(accounts[0].code))fail("ACTIVE_BANK_ACCOUNT_REQUIRED",400);
  const payloadHash=hash(input),prior=await sequelize.query<any>("SELECT id,payload_hash FROM finance.bank_statement_imports WHERE tenant_id=:tenantId AND bank_account_id=:account AND statement_reference=:reference",{replacements:{tenantId,account:accounts[0].id,reference:input.statementReference},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].payload_hash!==payloadHash)fail("BANK_STATEMENT_REFERENCE_PAYLOAD_CONFLICT",409);return{id:prior[0].id,replayed:true};}
  const head=await sequelize.query<any>(`INSERT INTO finance.bank_statement_imports(tenant_id,bank_account_id,statement_reference,from_date,to_date,currency_code,opening_balance_minor,closing_balance_minor,payload_hash,imported_by)
   VALUES(:tenantId,:account,:reference,:from,:to,:currency,:opening,:closing,:hash,:userId) RETURNING id`,
   {replacements:{tenantId,account:accounts[0].id,reference:input.statementReference,from:input.fromDate,to:input.toDate,currency:input.currencyCode,opening:input.openingBalanceMinor,closing:input.closingBalanceMinor,hash:payloadHash,userId},type:QueryTypes.SELECT,transaction:tx});
  for(const l of input.lines)await sequelize.query(`INSERT INTO finance.bank_statement_lines(tenant_id,statement_id,line_reference,transaction_date,description,direction,amount_minor,external_reference)
   VALUES(:tenantId,:statement,:reference,:date,:description,:direction,:amount,:external)`,
   {replacements:{tenantId,statement:head[0].id,reference:l.lineReference,date:l.transactionDate,description:l.description,direction:l.direction,amount:l.amountMinor,external:l.externalReference??null},transaction:tx});
  return{id:head[0].id,replayed:false,lineCount:input.lines.length};
 });
}
export async function listFinanceBankStatements(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id,s.statement_reference AS "statementReference",s.from_date AS "fromDate",s.to_date AS "toDate",
  s.currency_code AS "currencyCode",s.opening_balance_minor AS "openingBalanceMinor",s.closing_balance_minor AS "closingBalanceMinor",
  a.code AS "bankAccountCode",a.name AS "bankAccountName",count(l.id)::int AS "lineCount",
  count(*) FILTER(WHERE l.status='matched')::int AS "matchedCount",count(*) FILTER(WHERE l.status='unmatched')::int AS "unmatchedCount",s.created_at AS "createdAt"
  FROM finance.bank_statement_imports s JOIN finance.accounts a ON a.id=s.bank_account_id AND a.tenant_id=s.tenant_id
  LEFT JOIN finance.bank_statement_lines l ON l.statement_id=s.id AND l.tenant_id=s.tenant_id
  WHERE s.tenant_id=:tenantId GROUP BY s.id,a.code,a.name ORDER BY s.created_at DESC LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
async function candidates(tx:any,tenantId:string,line:any,accountId:string){
 const credit=line.direction==="credit";
 let rows:any[];
 if(credit){
  rows=await sequelize.query<any>(`SELECT id,net_minor::text AS amount_minor,settlement_date::text AS source_date,settlement_reference AS source_reference,'settlement_batch'::text AS "sourceType"
   FROM finance.settlement_batches sb
   WHERE tenant_id=:tenantId AND bank_account_id=:account AND net_minor=:amount
    AND settlement_date BETWEEN (:date::date-INTERVAL '5 days') AND (:date::date+INTERVAL '5 days')
    AND status='reconciled'
    AND NOT EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches m WHERE m.tenant_id=:tenantId AND m.source_type='settlement_batch' AND m.source_id=sb.id)
   ORDER BY settlement_date DESC LIMIT 10`,
   {replacements:{tenantId,account:accountId,amount:line.amount_minor,date:line.transaction_date},type:QueryTypes.SELECT,transaction:tx});
 }else{
  rows=await sequelize.query<any>(`SELECT * FROM (
   SELECT sp.id,sp.functional_amount_minor::text AS amount_minor,sp.payment_date::text AS source_date,
    COALESCE(sp.reference,sp.invoice_id::text) AS source_reference,'supplier_payment'::text AS "sourceType"
   FROM finance.supplier_payments sp
   WHERE sp.tenant_id=:tenantId AND sp.payment_account_id=:account AND sp.functional_amount_minor=:amount
    AND sp.payment_date BETWEEN (:date::date-INTERVAL '5 days') AND (:date::date+INTERVAL '5 days')
    AND sp.journal_entry_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches m WHERE m.tenant_id=:tenantId AND m.source_type='supplier_payment' AND m.source_id=sp.id)
   UNION ALL
   SELECT r.id,r.amount_minor::text,r.payment_date::text,r.challan_reference,'supplier_invoice_rcm_payment'::text
   FROM finance.supplier_invoice_rcm_payment_requests r
   JOIN finance.accounts ba ON ba.tenant_id=r.tenant_id AND ba.code=r.bank_account_code
   WHERE r.tenant_id=:tenantId AND ba.id=:account AND r.amount_minor=:amount
    AND r.payment_date BETWEEN (:date::date-INTERVAL '5 days') AND (:date::date+INTERVAL '5 days')
    AND r.status='approved' AND r.journal_entry_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches m WHERE m.tenant_id=:tenantId AND m.source_type='supplier_invoice_rcm_payment' AND m.source_id=r.id)
   UNION ALL
   SELECT r.id,r.amount_minor::text,r.payment_date::text,r.challan_reference,'supplier_tds_payment'::text
   FROM finance.supplier_tds_payment_requests r
   JOIN finance.accounts ba ON ba.tenant_id=r.tenant_id AND ba.code=r.bank_account_code
   WHERE r.tenant_id=:tenantId AND ba.id=:account AND r.amount_minor=:amount
    AND r.payment_date BETWEEN (:date::date-INTERVAL '5 days') AND (:date::date+INTERVAL '5 days')
    AND r.status='approved' AND r.journal_entry_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches m WHERE m.tenant_id=:tenantId AND m.source_type='supplier_tds_payment' AND m.source_id=r.id)
  ) candidate ORDER BY source_date DESC LIMIT 10`,
   {replacements:{tenantId,account:accountId,amount:line.amount_minor,date:line.transaction_date},type:QueryTypes.SELECT,transaction:tx});
 }
 const external=String(line.external_reference??"").trim().toLowerCase();
 if(external){const exact=rows.filter((r:any)=>String(r.source_reference??"").trim().toLowerCase()===external);if(exact.length)return exact;}
 return rows;
}
async function applyMatch(tx:any,tenantId:string,userId:string,lineId:string,sourceType:"settlement_batch"|"supplier_payment"|"supplier_invoice_rcm_payment"|"supplier_tds_payment",sourceId:string,method:"automatic"|"manual"){
 const rows=await sequelize.query<any>(`SELECT l.*,s.bank_account_id FROM finance.bank_statement_lines l JOIN finance.bank_statement_imports s ON s.id=l.statement_id AND s.tenant_id=l.tenant_id
  WHERE l.tenant_id=:tenantId AND l.id=:lineId FOR UPDATE OF l,s`,{replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)fail("BANK_STATEMENT_LINE_NOT_FOUND",404);const l=rows[0];if(l.status!=="unmatched")fail("BANK_STATEMENT_LINE_ALREADY_MATCHED",409);
 if((l.direction==="credit"&&sourceType!=="settlement_batch")||(l.direction==="debit"&&sourceType==="settlement_batch"))fail("BANK_MATCH_SOURCE_DIRECTION_MISMATCH",400);
 let src:any;
 if(sourceType==="settlement_batch"){const r=await sequelize.query<any>("SELECT id,bank_account_id,net_minor::text amount_minor,settlement_date::text source_date,status FROM finance.settlement_batches WHERE tenant_id=:tenantId AND id=:id FOR SHARE",{replacements:{tenantId,id:sourceId},type:QueryTypes.SELECT,transaction:tx});src=r[0];if(!src||src.status!=="reconciled")fail("RECONCILED_SETTLEMENT_REQUIRED",409);}
 else if(sourceType==="supplier_payment"){const r=await sequelize.query<any>("SELECT id,payment_account_id AS bank_account_id,functional_amount_minor::text AS amount_minor,payment_date::text source_date,journal_entry_id FROM finance.supplier_payments WHERE tenant_id=:tenantId AND id=:id FOR SHARE",{replacements:{tenantId,id:sourceId},type:QueryTypes.SELECT,transaction:tx});src=r[0];if(!src||!src.journal_entry_id)fail("POSTED_SUPPLIER_PAYMENT_REQUIRED",409);}else if(sourceType==="supplier_invoice_rcm_payment"){const r=await sequelize.query<any>("SELECT r.id,a.id AS bank_account_id,r.amount_minor::text AS amount_minor,r.payment_date::text AS source_date,r.journal_entry_id,r.status FROM finance.supplier_invoice_rcm_payment_requests r JOIN finance.accounts a ON a.tenant_id=r.tenant_id AND a.code=r.bank_account_code WHERE r.tenant_id=:tenantId AND r.id=:id FOR SHARE OF r,a",{replacements:{tenantId,id:sourceId},type:QueryTypes.SELECT,transaction:tx});src=r[0];if(!src||src.status!=="approved"||!src.journal_entry_id)fail("APPROVED_RCM_PAYMENT_REQUIRED",409);}else{const r=await sequelize.query<any>("SELECT r.id,a.id AS bank_account_id,r.amount_minor::text AS amount_minor,r.payment_date::text AS source_date,r.journal_entry_id,r.status FROM finance.supplier_tds_payment_requests r JOIN finance.accounts a ON a.tenant_id=r.tenant_id AND a.code=r.bank_account_code WHERE r.tenant_id=:tenantId AND r.id=:id FOR SHARE OF r,a",{replacements:{tenantId,id:sourceId},type:QueryTypes.SELECT,transaction:tx});src=r[0];if(!src||src.status!=="approved"||!src.journal_entry_id)fail("APPROVED_TDS_PAYMENT_REQUIRED",409);}
 if(src.bank_account_id!==l.bank_account_id||String(src.amount_minor)!==String(l.amount_minor)||Math.abs(new Date(String(src.source_date).slice(0,10)).getTime()-new Date(String(l.transaction_date).slice(0,10)).getTime())>5*86400000)fail("BANK_MATCH_SOURCE_AMOUNT_ACCOUNT_OR_DATE_MISMATCH",409);
 await sequelize.query("INSERT INTO finance.bank_reconciliation_matches(tenant_id,statement_line_id,source_type,source_id,amount_minor,match_method,matched_by) VALUES(:tenantId,:lineId,:type,:source,:amount,:method,:userId)",
  {replacements:{tenantId,lineId, type:sourceType,source:sourceId,amount:l.amount_minor,method,userId},transaction:tx});
 await sequelize.query("UPDATE finance.bank_statement_lines SET status='matched' WHERE tenant_id=:tenantId AND id=:lineId",{replacements:{tenantId,lineId},transaction:tx});
 return{lineId,sourceType,sourceId,amountMinor:String(l.amount_minor),method};
}
export async function getFinanceBankReconciliationAgeing(tenantId:string,input:{limit?:number;bucket?:"all"|"0_2"|"3_7"|"8_30"|"over_30"}) {
 const limit=Math.max(1,Math.min(500,input.limit??100));
 return withTenantTransaction(tenantId,async tx=>{
  const summary=await sequelize.query<any>(`WITH aged AS (
   SELECT l.id,l.amount_minor,l.direction,l.transaction_date,l.created_at,
    GREATEST(0,(CURRENT_DATE-l.transaction_date)::int) AS age_days
   FROM finance.bank_statement_lines l
   JOIN finance.bank_statement_imports s ON s.id=l.statement_id AND s.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.status='unmatched'
  )
  SELECT CASE WHEN age_days<=2 THEN '0_2' WHEN age_days<=7 THEN '3_7' WHEN age_days<=30 THEN '8_30' ELSE 'over_30' END AS bucket,
   count(*)::int AS line_count,COALESCE(sum(amount_minor),0)::text AS amount_minor,
   COALESCE(sum(amount_minor) FILTER(WHERE direction='credit'),0)::text AS credit_minor,
   COALESCE(sum(amount_minor) FILTER(WHERE direction='debit'),0)::text AS debit_minor
  FROM aged GROUP BY 1 ORDER BY CASE bucket WHEN '0_2' THEN 1 WHEN '3_7' THEN 2 WHEN '8_30' THEN 3 ELSE 4 END`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  const rows=await sequelize.query<any>(`SELECT l.id AS "lineId",s.id AS "statementId",s.statement_reference AS "statementReference",
   a.code AS "bankAccountCode",a.name AS "bankAccountName",l.line_reference AS "lineReference",
   l.transaction_date::text AS "transactionDate",l.description,l.direction,l.amount_minor::text AS "amountMinor",
   l.external_reference AS "externalReference",GREATEST(0,(CURRENT_DATE-l.transaction_date)::int) AS "ageDays",
   CASE WHEN CURRENT_DATE-l.transaction_date<=2 THEN '0_2' WHEN CURRENT_DATE-l.transaction_date<=7 THEN '3_7'
    WHEN CURRENT_DATE-l.transaction_date<=30 THEN '8_30' ELSE 'over_30' END AS bucket,
   l.created_at AS "importedAt"
   FROM finance.bank_statement_lines l
   JOIN finance.bank_statement_imports s ON s.id=l.statement_id AND s.tenant_id=l.tenant_id
   JOIN finance.accounts a ON a.id=s.bank_account_id AND a.tenant_id=s.tenant_id
   WHERE l.tenant_id=:tenantId AND l.status='unmatched'
    AND (:bucket='all' OR CASE WHEN CURRENT_DATE-l.transaction_date<=2 THEN '0_2' WHEN CURRENT_DATE-l.transaction_date<=7 THEN '3_7' WHEN CURRENT_DATE-l.transaction_date<=30 THEN '8_30' ELSE 'over_30' END=:bucket)
   ORDER BY l.transaction_date ASC,l.created_at ASC,l.id LIMIT :limit`,
   {replacements:{tenantId,bucket:input.bucket??"all",limit},type:QueryTypes.SELECT,transaction:tx});
  const totals=summary.reduce((acc:any,row:any)=>({lineCount:acc.lineCount+Number(row.line_count),amountMinor:(BigInt(acc.amountMinor)+BigInt(row.amount_minor)).toString(),creditMinor:(BigInt(acc.creditMinor)+BigInt(row.credit_minor)).toString(),debitMinor:(BigInt(acc.debitMinor)+BigInt(row.debit_minor)).toString()}),{lineCount:0,amountMinor:"0",creditMinor:"0",debitMinor:"0"});
  return {asOfDate:new Date().toISOString().slice(0,10),totals,buckets:summary.map((row:any)=>({bucket:row.bucket,lineCount:Number(row.line_count),amountMinor:String(row.amount_minor),creditMinor:String(row.credit_minor),debitMinor:String(row.debit_minor)})),items:rows,limit,returned:rows.length};
 });
}
export async function autoMatchFinanceBankStatement(tenantId:string,userId:string,statementId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const heads=await sequelize.query<any>("SELECT id,bank_account_id FROM finance.bank_statement_imports WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id:statementId},type:QueryTypes.SELECT,transaction:tx});
  if(!heads.length)fail("BANK_STATEMENT_NOT_FOUND",404);
  const lines=await sequelize.query<any>("SELECT id,direction,amount_minor::text,transaction_date::text,external_reference FROM finance.bank_statement_lines WHERE tenant_id=:tenantId AND statement_id=:id AND status='unmatched' ORDER BY transaction_date,id FOR UPDATE",{replacements:{tenantId,id:statementId},type:QueryTypes.SELECT,transaction:tx});
  let matched=0,ambiguous=0,unmatched=0;
  for(const line of lines){const found=await candidates(tx,tenantId,line,heads[0].bank_account_id);if(found.length===1){await applyMatch(tx,tenantId,userId,line.id,line.direction==="credit"?"settlement_batch":found[0].sourceType,found[0].id,"automatic");matched++;}else if(found.length>1)ambiguous++;else unmatched++;}
  return{statementId,scanned:lines.length,matched,ambiguous,unmatched};
 });
}
export async function manuallyMatchFinanceBankStatementLine(tenantId:string,userId:string,lineId:string,input:{sourceType:"settlement_batch"|"supplier_payment"|"supplier_invoice_rcm_payment"|"supplier_tds_payment";sourceId:string}){
 return withTenantTransaction(tenantId,tx=>applyMatch(tx,tenantId,userId,lineId,input.sourceType,input.sourceId,"manual"));
}

export async function listFinanceBankStatementLines(tenantId:string,statementId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const exists=await sequelize.query<any>("SELECT id FROM finance.bank_statement_imports WHERE tenant_id=:tenantId AND id=:id",{replacements:{tenantId,id:statementId},type:QueryTypes.SELECT,transaction:tx});
  if(!exists.length)fail("BANK_STATEMENT_NOT_FOUND",404);
  return sequelize.query<any>(`SELECT l.id,l.line_reference AS "lineReference",l.transaction_date AS "transactionDate",l.description,l.direction,
   l.amount_minor::text AS "amountMinor",l.external_reference AS "externalReference",l.status,
   m.source_type AS "matchedSourceType",m.source_id AS "matchedSourceId",m.match_method AS "matchMethod"
   FROM finance.bank_statement_lines l LEFT JOIN finance.bank_reconciliation_matches m ON m.statement_line_id=l.id AND m.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.statement_id=:statementId ORDER BY l.transaction_date,l.line_reference`,
   {replacements:{tenantId,statementId},type:QueryTypes.SELECT,transaction:tx});
 });
}
