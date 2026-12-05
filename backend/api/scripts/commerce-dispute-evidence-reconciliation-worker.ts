import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {reconcileCommerceOrderDisputeEvidenceSubmission} from "../src/commerce/dispute-provider-evidence-service.js";
const boundedInteger=(value:string|undefined,fallback:number,min:number,max:number)=>{const parsed=Number(value??fallback);return Number.isFinite(parsed)?Math.min(Math.max(Math.trunc(parsed),min),max):fallback;};
const pollMs=boundedInteger(process.env.COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_POLL_MS,30000,5000,300000);
const batchSize=boundedInteger(process.env.COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_BATCH_SIZE,25,1,100);
const once=process.argv.includes("--once");let running=true;
process.once("SIGINT",()=>{running=false;});process.once("SIGTERM",()=>{running=false;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function runOnce(){
 const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let checked=0,accepted=0,rejected=0,pending=0,unknown=0,skipped=0,failed=0,tenantErrors=0;
 for(const tenant of tenants){
  try{
  const candidates=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT s.id,s.submitted_by,d.store_id
   FROM commerce.order_dispute_evidence_submissions s JOIN commerce.order_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.status IN ('pending','unknown') AND s.provider_submission_id IS NOT NULL
    AND s.reconcile_attempts<10 AND (s.next_reconcile_at IS NULL OR s.next_reconcile_at<=now())
    AND (s.reconciliation_lease_expires_at IS NULL OR s.reconciliation_lease_expires_at<=now())
   ORDER BY COALESCE(s.next_reconcile_at,s.created_at),s.id LIMIT :batchSize`,
   {replacements:{tenantId:tenant.id,batchSize},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of candidates){checked++;try{
   const result=await reconcileCommerceOrderDisputeEvidenceSubmission(tenant.id,String(row.store_id),
    String(row.submitted_by??"system:commerce-dispute-evidence-reconciliation-worker"),String(row.id),
    "Scheduled provider evidence status reconciliation");
   if(result.status==="accepted")accepted++;else if(result.status==="rejected")rejected++;else if(result.status==="pending")pending++;else if(result.status==="unknown")unknown++;else skipped++;
  }catch(error){failed++;process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-reconciliation",tenantId:tenant.id,submissionId:row.id,error:String(error instanceof Error?error.message:error).slice(0,160)})+"\n");}}
  }catch(error){tenantErrors++;failed++;process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-reconciliation",tenantId:tenant.id,scope:"tenant",error:String(error instanceof Error?error.message:error).slice(0,160)})+"\\n");}
 }
 const summary={tenantCount:tenants.length,checked,accepted,rejected,pending,unknown,skipped,failed,tenantErrors};
 if(checked||failed)process.stdout.write(JSON.stringify({worker:"commerce-dispute-evidence-reconciliation",...summary})+"\n");
 return summary;
}
try{do{try{await runOnce();}catch(error){process.stderr.write(JSON.stringify({worker:"commerce-dispute-evidence-reconciliation",error:String(error instanceof Error?error.message:error).slice(0,160)})+"\n");}if(!once&&running)await sleep(pollMs);}while(!once&&running);}
finally{await sequelize.close();}
