import test from "node:test";import assert from "node:assert/strict";import {evaluateBusinessWorkflowEvidence} from "./p248-business-workflow-evidence.mjs";
const ids=["customer-checkout","public-storefront","pos-checkout","inventory-control","procurement","replenishment","delivery-fulfilment","financial-posting"];
const report=()=>({phase:"P226",workflowCount:8,passed:8,failed:0,workflows:ids.map(id=>({id,status:"PASS",missing:[]}))});
test("P248 accepts complete eight-domain workflow contract evidence",()=>assert.equal(evaluateBusinessWorkflowEvidence(report()).valid,true));
test("P248 rejects workflow failures and missing inventory domains",()=>{const r=report();r.failed=1;r.passed=7;r.workflows.pop();const x=evaluateBusinessWorkflowEvidence(r);assert.ok(x.errors.includes("BUSINESS_WORKFLOW_CONTRACT_FAILURES"));assert.ok(x.errors.includes("BUSINESS_WORKFLOW_MISSING:financial-posting"));});
test("P248 rejects wrong schema and incomplete workflow count",()=>assert.equal(evaluateBusinessWorkflowEvidence({phase:"P226",workflowCount:2,passed:2,failed:0,workflows:[]}).valid,false));
