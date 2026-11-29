import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
export function evaluateTenantIsolation(report){
 const errors=[];
 if(!report||report.phase!=="P225")errors.push("TENANT_AUDIT_SCHEMA_INVALID");
 if(!Number.isInteger(report?.tenantTableCount)||report.tenantTableCount<1)errors.push("TENANT_TABLE_INVENTORY_EMPTY");
 if(report?.violations?.length!==0)errors.push("TENANT_RLS_COVERAGE_VIOLATIONS");
 if(report?.coveredCount!==report?.tenantTableCount)errors.push("TENANT_RLS_COVERAGE_COUNT_MISMATCH");
 if(report?.superuser===true||report?.bypassRls===true)errors.push("AUDIT_ROLE_BYPASSES_RLS");
 if(report?.fixture?.tenantAInvisibleToTenantB!==true)errors.push("CROSS_TENANT_READ_ISOLATION_FAILED");
 if(report?.fixture?.crossTenantWriteDenied!==true)errors.push("CROSS_TENANT_WRITE_GUARD_FAILED");
 if(report?.fixture?.passed!==true)errors.push("TENANT_ISOLATION_FIXTURE_FAILED");
 return {phase:"P247",valid:errors.length===0,tenantTableCount:report?.tenantTableCount??0,coveredCount:report?.coveredCount??0,errors};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const file=process.argv[2];if(!file)throw Error("TENANT_AUDIT_REPORT_REQUIRED");const r=evaluateTenantIsolation(JSON.parse(fs.readFileSync(file,"utf8")));console.log(JSON.stringify(r,null,2));if(!r.valid)process.exitCode=1;}catch(e){console.error("P247_TENANT_EVIDENCE_ERROR",e.message);process.exitCode=1;}}
