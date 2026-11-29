import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
export function evaluateBusinessWorkflowEvidence(report){
 const errors=[];
 if(report?.phase!=="P226"||!Array.isArray(report.workflows))errors.push("BUSINESS_WORKFLOW_REPORT_INVALID");
 if(report?.workflowCount!==8)errors.push("BUSINESS_WORKFLOW_INVENTORY_INCOMPLETE");
 if(report?.failed!==0||report?.passed!==report?.workflowCount)errors.push("BUSINESS_WORKFLOW_CONTRACT_FAILURES");
 const ids=new Set((report?.workflows??[]).map(x=>x.id));
 for(const id of ["customer-checkout","public-storefront","pos-checkout","inventory-control","procurement","replenishment","delivery-fulfilment","financial-posting"])if(!ids.has(id))errors.push("BUSINESS_WORKFLOW_MISSING:"+id);
 return {phase:"P248",valid:errors.length===0,workflowCount:report?.workflowCount??0,passed:report?.passed??0,failed:report?.failed??null,errors};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const file=process.argv[2];if(!file)throw Error("WORKFLOW_REPORT_REQUIRED");const r=evaluateBusinessWorkflowEvidence(JSON.parse(fs.readFileSync(file,"utf8")));console.log(JSON.stringify(r,null,2));if(!r.valid)process.exitCode=1;}catch(e){console.error("P248_WORKFLOW_EVIDENCE_ERROR",e.message);process.exitCode=1;}}
