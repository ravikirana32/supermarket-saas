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
