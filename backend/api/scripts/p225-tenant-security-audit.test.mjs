import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRlsCoverage } from "./p225-tenant-security-audit.mjs";

test("P225 accepts tenant tables only when RLS is enabled, forced and policy-backed",()=>{
 const report=evaluateRlsCoverage([
  {schema_name:"inventory",table_name:"stock",rls_enabled:true,rls_forced:true,policy_count:"2"},
  {schema_name:"identity",table_name:"members",rls_enabled:true,rls_forced:false,policy_count:"1"},
  {schema_name:"commerce",table_name:"orders",rls_enabled:false,rls_forced:false,policy_count:"0"}
 ]);
 assert.equal(report.tenantTableCount,3);
 assert.equal(report.coveredCount,1);
 assert.deepEqual(report.violations.map(x=>x.table),["members","orders"]);
});
