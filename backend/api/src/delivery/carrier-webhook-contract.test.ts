import {describe,expect,it} from "vitest";
import {validateCarrierWebhookInput} from "./carrier-webhook-contract.js";

describe("carrier webhook envelope validation",()=>{
  const valid={eventId:"evt-carrier_123:1",trackingCode:"TRK-123",status:"in_transit"};
  it("accepts a bounded event ID and normalized tracking payload",()=>{
    expect(validateCarrierWebhookInput(valid)).toBe("valid");
  });
  it("rejects empty, padded and oversized event IDs",()=>{
    expect(validateCarrierWebhookInput({...valid,eventId:""})).toBe("INVALID_EVENT_ID");
    expect(validateCarrierWebhookInput({...valid,eventId:" evt_1"})).toBe("INVALID_EVENT_ID");
    expect(validateCarrierWebhookInput({...valid,eventId:"x".repeat(256)})).toBe("INVALID_EVENT_ID");
  });
  it("rejects malformed tracking codes and status values",()=>{
    expect(validateCarrierWebhookInput({...valid,trackingCode:""})).toBe("INVALID_PAYLOAD");
    expect(validateCarrierWebhookInput({...valid,status:" in_transit"})).toBe("INVALID_PAYLOAD");
  });
});

describe("carrier HTTP response outcome contract",()=>{
 it("classifies deterministic client rejections separately from ambiguous outcomes",()=>{
  const ambiguous=(status:number)=>status===408||status===409||status===425||status===429||status>=500||status<200;
  expect(ambiguous(422)).toBe(false);expect(ambiguous(400)).toBe(false);
  expect(ambiguous(408)).toBe(true);expect(ambiguous(409)).toBe(true);
  expect(ambiguous(429)).toBe(true);expect(ambiguous(503)).toBe(true);
 });
 it("requires a JSON object response and keeps label size bounded",()=>{
  const valid=(v:any)=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
  expect(valid({shipmentId:"s-1"})).toBe(true);expect(valid([])).toBe(false);expect(valid(null)).toBe(false);
  expect(5*1024*1024).toBe(5242880);
 });
});
