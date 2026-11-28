import test from "node:test";
import assert from "node:assert/strict";
import { buildWorkflowContractReport } from "./p226-business-workflow-contract.mjs";

test("P226 core supermarket business workflows expose required endpoints, permissions and safeguards",()=>{
 const report=buildWorkflowContractReport();
 assert.equal(report.workflowCount,8);
 assert.equal(report.failed,0,JSON.stringify(report.workflows.filter(x=>x.status!=="PASS"),null,2));
});
