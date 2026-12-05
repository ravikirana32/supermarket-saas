import {describe,it,expect} from "vitest";
import {evaluateCommerceDisputeEvidenceReadiness} from "./dispute-evidence-readiness.js";
describe("commerce dispute evidence deadline integrity",()=>{
 const base={reasonCode:"general",fulfilmentMethod:"pickup",evidenceTypes:["receipt","customer_communication"]};
 it("allows a complete evidence set before a valid deadline",()=>{
  expect(evaluateCommerceDisputeEvidenceReadiness({...base,evidenceDueAt:"2026-12-06T10:00:00Z",now:new Date("2026-12-05T10:00:00Z")}).ready).toBe(true);
 });
 it("marks an elapsed deadline as passed",()=>{
  const result=evaluateCommerceDisputeEvidenceReadiness({...base,evidenceDueAt:"2026-12-04T10:00:00Z",now:new Date("2026-12-05T10:00:00Z")});
  expect(result.deadlinePassed).toBe(true);expect(result.ready).toBe(false);
 });
 it("fails closed for malformed non-null deadlines",()=>{
  const result=evaluateCommerceDisputeEvidenceReadiness({...base,evidenceDueAt:"not-a-date",now:new Date("2026-12-05T10:00:00Z")});
  expect(result.deadlineInvalid).toBe(true);expect(result.deadlinePassed).toBe(false);expect(result.ready).toBe(false);
 });
 it("does not treat a missing deadline as invalid",()=>{
  const result=evaluateCommerceDisputeEvidenceReadiness({...base,evidenceDueAt:null});
  expect(result.deadlineInvalid).toBe(false);expect(result.ready).toBe(true);
 });
});
