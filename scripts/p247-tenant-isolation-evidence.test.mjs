import test from "node:test";import assert from "node:assert/strict";import {evaluateTenantIsolation} from "./p247-tenant-isolation-evidence.mjs";
const report=()=>({phase:"P225",tenantTableCount:12,coveredCount:12,violations:[],superuser:false,bypassRls:false,fixture:{tenantAInvisibleToTenantB:true,crossTenantWriteDenied:true,passed:true}});
test("P247 accepts complete least-privilege tenant RLS evidence",()=>assert.equal(evaluateTenantIsolation(report()).valid,true));
test("P247 rejects RLS coverage violations and bypass role",()=>{const r=report();r.violations=[{table:"orders"}];r.superuser=true;const x=evaluateTenantIsolation(r);assert.ok(x.errors.includes("TENANT_RLS_COVERAGE_VIOLATIONS"));assert.ok(x.errors.includes("AUDIT_ROLE_BYPASSES_RLS"));});
test("P247 rejects cross-tenant read or write isolation failures",()=>{const r=report();r.fixture.crossTenantWriteDenied=false;assert.ok(evaluateTenantIsolation(r).errors.includes("CROSS_TENANT_WRITE_GUARD_FAILED"));});
test("P247 rejects missing evidence",()=>assert.equal(evaluateTenantIsolation(null).valid,false));
