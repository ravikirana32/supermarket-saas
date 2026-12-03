import {describe,expect,it} from "vitest";
import {requiresRecipientProofForDeliveryCompletion} from "./delivery-completion-policy.js";

describe("delivery completion proof policy",()=>{
  it("requires recipient proof before any delivered transition",()=>{
    expect(requiresRecipientProofForDeliveryCompletion("delivered")).toBe(true);
  });
  it("allows non-terminal carrier and operator progress without POD",()=>{
    for(const status of ["accepted","picked_up","in_transit","failed","returned","cancelled"]) {
      expect(requiresRecipientProofForDeliveryCompletion(status)).toBe(false);
    }
  });
});
