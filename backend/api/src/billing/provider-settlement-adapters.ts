import { createHash } from "node:crypto";

export type NormalizedStatementLine = {
  lineNumber:number; providerReference:string; direction:"credit"|"debit";
  amountMinor:string; currencyCode:string; occurredAt?:string|null; description?:string|null;
};
export type ProviderStatementPreview = {
  providerCode:string; format:"normalized_csv"|"stripe_balance_csv"; lineCount:number;
  currencyCode:string; grossCreditsMinor:string; grossDebitsMinor:string;
  feeMinor:string; feeTaxMinor:string; calculatedNetPayoutMinor:string;
  reportedNetPayoutMinor:string|null; netVarianceMinor:string|null;
  entries:NormalizedStatementLine[]; fingerprint:string;
};

function csvRows(source:string):string[][] {
  const rows:string[][]=[];let row:string[]=[],field="",quoted=false;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){if(c==='"'&&source[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;continue;}
    if(c==='"'&&field.length===0){quoted=true;continue;}
    if(c===','){row.push(field);field="";continue;}
    if(c==='\n'){row.push(field.replace(/\r$/,""));if(row.some(x=>x.trim()))rows.push(row);row=[];field="";continue;}
    field+=c;
  }
  if(quoted)throw new Error("CSV_UNTERMINATED_QUOTE");
  if(field.length||row.length){row.push(field.replace(/\r$/,""));if(row.some(x=>x.trim()))rows.push(row);}
  return rows;
}
function minor(value:string,label:string,allowZero=true):bigint{
  if(!/^-?\d{1,14}$/.test(value.trim()))throw new Error(`INVALID_${label.toUpperCase()}`);
  const n=BigInt(value.trim());if(!allowZero&&n<=0n)throw new Error(`INVALID_${label.toUpperCase()}`);return n;
}
function headerMap(header:string[]){return new Map(header.map((x,i)=>[x.trim().toLowerCase().replace(/[\s-]+/g,"_"),i]));}
function cell(row:string[],map:Map<string,number>,key:string,required=true){const i=map.get(key);const value=i===undefined?"":(row[i]??"").trim();if(required&&!value)throw new Error(`MISSING_${key.toUpperCase()}`);return value;}
function buildPreview(providerCode:string,format:ProviderStatementPreview["format"],entries:NormalizedStatementLine[],fee:bigint,feeTax:bigint,reported:bigint|null):ProviderStatementPreview{
 if(!entries.length)throw new Error("EMPTY_PROVIDER_STATEMENT");
 const currencies=new Set(entries.map(x=>x.currencyCode.toUpperCase()));if(currencies.size!==1)throw new Error("MULTI_CURRENCY_STATEMENT_NOT_SUPPORTED");
 let credits=0n,debits=0n;for(const e of entries){const n=minor(e.amountMinor,"amount_minor",false);if(e.direction==="credit")credits+=n;else debits+=n;}
 const net=credits-debits-fee-feeTax;
 if(fee<0n||feeTax<0n||net<0n)throw new Error("INVALID_STATEMENT_NET_CALCULATION");
 const preview={providerCode,format,lineCount:entries.length,currencyCode:[...currencies][0],grossCreditsMinor:credits.toString(),grossDebitsMinor:debits.toString(),feeMinor:fee.toString(),feeTaxMinor:feeTax.toString(),calculatedNetPayoutMinor:net.toString(),reportedNetPayoutMinor:reported?.toString()??null,netVarianceMinor:reported===null?null:(reported-net).toString(),entries};
 return {...preview,fingerprint:createHash("sha256").update(JSON.stringify(preview)).digest("hex")};
}

/** Provider adapter for a deliberately strict, normalized CSV contract. Amounts are integer minor units. */
export function parseNormalizedSettlementCsv(providerCode:string,source:string):ProviderStatementPreview{
 const rows=csvRows(source);if(rows.length<2)throw new Error("STATEMENT_CSV_REQUIRES_HEADER_AND_DATA");
 const map=headerMap(rows[0]);for(const key of ["line_number","provider_reference","direction","amount_minor","currency_code"])if(!map.has(key))throw new Error(`MISSING_${key.toUpperCase()}_COLUMN`);
 let fee=0n,feeTax=0n,reported:bigint|null=null;const entries=rows.slice(1).map((r,i)=>{
  const direction=cell(r,map,"direction");if(direction!=="credit"&&direction!=="debit")throw new Error("INVALID_DIRECTION");
  const amount=minor(cell(r,map,"amount_minor"),"amount_minor",false);
  if(amount<0n)throw new Error("NEGATIVE_ENTRY_AMOUNT");
  const feeCell=cell(r,map,"fee_minor",false),taxCell=cell(r,map,"fee_tax_minor",false),payoutCell=cell(r,map,"reported_net_payout_minor",false);
  if(feeCell)fee+=minor(feeCell,"fee_minor");if(taxCell)feeTax+=minor(taxCell,"fee_tax_minor");
  if(payoutCell){const n=minor(payoutCell,"reported_net_payout_minor");if(reported!==null&&reported!==n)throw new Error("CONFLICTING_REPORTED_PAYOUT");reported=n;}
  const occurred=cell(r,map,"occurred_at",false);
  return {lineNumber:Number(cell(r,map,"line_number")),providerReference:cell(r,map,"provider_reference"),direction,amountMinor:amount.toString(),currencyCode:cell(r,map,"currency_code").toUpperCase(),occurredAt:occurred||null,description:cell(r,map,"description",false)||null};
 });
 if(entries.some(x=>!Number.isSafeInteger(x.lineNumber)||x.lineNumber<=0)||new Set(entries.map(x=>x.lineNumber)).size!==entries.length)throw new Error("INVALID_OR_DUPLICATE_LINE_NUMBER");
 return buildPreview(providerCode,"normalized_csv",entries,fee,feeTax,reported);
}

/** Stripe balance transaction CSV adapter. Stripe amount/fee/net values are already in currency minor units. */
export function parseStripeBalanceCsv(source:string):ProviderStatementPreview{
 const rows=csvRows(source);if(rows.length<2)throw new Error("STATEMENT_CSV_REQUIRES_HEADER_AND_DATA");
 const map=headerMap(rows[0]);for(const key of ["id","source","type","amount","fee","net","currency"])if(!map.has(key))throw new Error(`MISSING_${key.toUpperCase()}_COLUMN`);
 let fee=0n,credits=0n,debits=0n,reported:bigint|null=null;const entries:NormalizedStatementLine[]=[];
 rows.slice(1).forEach((r,i)=>{
  const type=cell(r,map,"type").toLowerCase();if(type!=="charge"&&type!=="payment"&&type!=="refund")throw new Error(`UNSUPPORTED_STRIPE_TRANSACTION_TYPE_${type.toUpperCase()}`);
  const amount=minor(cell(r,map,"amount"),"amount"),feeValue=minor(cell(r,map,"fee"),"fee");
  if(amount===0n)throw new Error("INVALID_AMOUNT");
  if(feeValue<0n)throw new Error("NEGATIVE_STRIPE_FEE");fee+=feeValue;
  const direction=type==="refund"||amount<0n?"debit":"credit";const absolute=amount<0n?-amount:amount;
  if(direction==="credit")credits+=absolute;else debits+=absolute;
  const net=minor(cell(r,map,"net"),"net");const expected=(direction==="credit"?absolute:-absolute)-feeValue;
  if(net!==expected)throw new Error("STRIPE_ROW_NET_DOES_NOT_MATCH_AMOUNT_AND_FEE");
  const currency=cell(r,map,"currency").toUpperCase();const sourceRef=cell(r,map,"source");
  entries.push({lineNumber:i+1,providerReference:sourceRef,direction,amountMinor:absolute.toString(),currencyCode:currency,occurredAt:cell(r,map,"created_utc",false)||null,description:cell(r,map,"description",false)||cell(r,map,"id")});
 });
 const net=credits-debits-fee;if(net<0n)throw new Error("INVALID_STRIPE_NET_PAYOUT");
 // Stripe balance transaction exports describe transaction-level net; payout-level net is calculated, not guessed.
 const preview=buildPreview("stripe","stripe_balance_csv",entries,fee,0n,reported);
 if(preview.grossCreditsMinor!==credits.toString()||preview.grossDebitsMinor!==debits.toString())throw new Error("STRIPE_STATEMENT_TOTAL_MISMATCH");
 return preview;
}

export function parseProviderSettlementStatement(input:{providerCode:string;format:"normalized_csv"|"stripe_balance_csv";csv:string}):ProviderStatementPreview{
 if(input.format==="stripe_balance_csv"){
  if(input.providerCode.toLowerCase()!=="stripe")throw new Error("PROVIDER_FORMAT_MISMATCH");
  return parseStripeBalanceCsv(input.csv);
 }
 return parseNormalizedSettlementCsv(input.providerCode,input.csv);
}
