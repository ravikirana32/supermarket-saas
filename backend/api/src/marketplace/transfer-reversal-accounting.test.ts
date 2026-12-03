import {describe,expect,it} from "vitest";
import {assessTransferReversalTotal} from "./transfer-reversal-accounting.js";

describe("Razorpay cumulative transfer reversal accounting",()=>{
  it("confirms the first reversal",()=>{
    expect(assessTransferReversalTotal({providerAmountReversed:"1000",transferAmount:"5000",reversedBefore:"0",reversalAmount:"1000"})).toEqual({status:"confirmed"});
  });
  it("confirms a later partial reversal using the cumulative baseline",()=>{
    expect(assessTransferReversalTotal({providerAmountReversed:"1500",transferAmount:"5000",reversedBefore:"1000",reversalAmount:"500"})).toEqual({status:"confirmed"});
  });
  it("keeps the reversal pending until the cumulative baseline plus amount is visible",()=>{
    expect(assessTransferReversalTotal({providerAmountReversed:"1200",transferAmount:"5000",reversedBefore:"1000",reversalAmount:"500"})).toEqual({status:"pending"});
  });
  it("rejects provider cumulative totals above the original transfer",()=>{
    expect(assessTransferReversalTotal({providerAmountReversed:"5001",transferAmount:"5000",reversedBefore:"1000",reversalAmount:"500"})).toEqual({status:"invalid",reason:"PROVIDER_TOTAL_EXCEEDS_TRANSFER"});
  });
  it("rejects a requested reversal beyond the remaining transfer amount",()=>{
    expect(assessTransferReversalTotal({providerAmountReversed:"0",transferAmount:"5000",reversedBefore:"4500",reversalAmount:"501"})).toEqual({status:"invalid",reason:"REVERSAL_EXCEEDS_TRANSFER"});
  });
  it("rejects non-integer minor units",()=>{
    expect(assessTransferReversalTotal({providerAmountReversed:"1.5",transferAmount:"5000",reversedBefore:"0",reversalAmount:"100"})).toEqual({status:"invalid",reason:"INVALID_MINOR_UNIT"});
  });
});


describe("Razorpay transfer reversal webhook snapshots",()=>{
  it("accepts a monotonic cumulative reversal total",()=>{
    expect(assessTransferReversalSnapshot({providerAmountReversed:"1500",transferAmount:"5000",previousAmountReversed:"1000"}))
      .toEqual({status:"accepted",amountReversed:"1500"});
  });
  it("classifies an out-of-order lower cumulative total as stale",()=>{
    expect(assessTransferReversalSnapshot({providerAmountReversed:"900",transferAmount:"5000",previousAmountReversed:"1000"}))
      .toEqual({status:"stale",amountReversed:"900"});
  });
  it("rejects a webhook total above the original transfer",()=>{
    expect(assessTransferReversalSnapshot({providerAmountReversed:"5001",transferAmount:"5000",previousAmountReversed:"1000"}))
      .toEqual({status:"invalid",reason:"PROVIDER_TOTAL_EXCEEDS_TRANSFER"});
  });
  it("rejects malformed minor-unit values",()=>{
    expect(assessTransferReversalSnapshot({providerAmountReversed:"1.25",transferAmount:"5000",previousAmountReversed:"0"}))
      .toEqual({status:"invalid",reason:"INVALID_MINOR_UNIT"});
  });
});
