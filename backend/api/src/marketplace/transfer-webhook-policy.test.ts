import {describe,expect,it} from "vitest";
import {assessMarketplaceTransferSnapshot,assessTransferWebhookTransition,matchesMarketplaceTransfer} from "./transfer-webhook-policy.js";

const expectedNotes={parentOrderId:"parent-1",parentChildId:"child-1",userId:"user-1",storeId:"store-1"};
const provider={transferId:"trf_123",expectedTransferId:"trf_123",sourcePaymentId:"pay_123",expectedPaymentId:"pay_123",recipient:"acc_123",expectedRecipient:"acc_123",amount:7500,expectedAmount:"7500",currency:"INR",notes:expectedNotes,expectedNotes};

describe("marketplace transfer webhook policy",()=>{
 it("matches exact payment, seller, amount, currency and parent-child notes",()=>expect(matchesMarketplaceTransfer(provider)).toBe(true));
 it.each([
  ["wrong transfer","transferId","trf_other"],
  ["wrong payment","sourcePaymentId","pay_other"],
  ["wrong seller","recipient","acc_other"],
  ["wrong amount","amount",7501],
  ["wrong currency","currency","USD"],
  ["wrong parent","notes",{...expectedNotes,parentOrderId:"other"}],
  ["wrong child","notes",{...expectedNotes,parentChildId:"other"}],
  ["wrong tenant owner","notes",{...expectedNotes,userId:"other"}],
  ["wrong store","notes",{...expectedNotes,storeId:"other"}],
 ] as const)("rejects %s",(_label,key,value)=>{
  expect(matchesMarketplaceTransfer({...provider,[key]:value})).toBe(false);
 });
 it("accepts a definitive failure for a non-terminal transfer",()=>{
  expect(assessTransferWebhookTransition({event:"transfer.failed",currentStatus:"created",currentReversed:"0",transferAmount:"7500"}))
   .toMatchObject({status:"accept",nextStatus:"failed"});
 });
 it("does not downgrade processed to failed",()=>{
  expect(assessTransferWebhookTransition({event:"transfer.failed",currentStatus:"processed",currentReversed:"0",transferAmount:"7500"}))
   .toMatchObject({status:"conflict",nextStatus:"processed"});
 });
 it("does not resurrect a failed transfer as processed",()=>{
  expect(assessTransferWebhookTransition({event:"transfer.processed",currentStatus:"failed",currentReversed:"0",transferAmount:"7500"}))
   .toMatchObject({status:"conflict",nextStatus:"failed"});
 });
 it("preserves a fully reversed state after a delayed processed event",()=>{
  expect(assessTransferWebhookTransition({event:"transfer.processed",currentStatus:"reversed",currentReversed:"7500",transferAmount:"7500"}))
   .toMatchObject({status:"duplicate",nextStatus:"reversed"});
 });
 it("reconciles provider snapshots without losing reversal totals or terminal failure",()=>{
  expect(assessMarketplaceTransferSnapshot({currentStatus:"processed",currentReversed:"1000",transferAmount:"7500",providerStatus:"partially_reversed",providerReversed:2500}))
   .toMatchObject({status:"accept",nextStatus:"partially_reversed",reversedMinor:"2500"});
  expect(assessMarketplaceTransferSnapshot({currentStatus:"reversed",currentReversed:"7500",transferAmount:"7500",providerStatus:"processed",providerReversed:0}))
   .toMatchObject({status:"conflict",reason:"TRANSFER_SNAPSHOT_TOTAL_STALE"});
  expect(assessMarketplaceTransferSnapshot({currentStatus:"processed",currentReversed:"0",transferAmount:"7500",providerStatus:"failed",providerReversed:0}))
   .toMatchObject({status:"accept",nextStatus:"failed"});
  expect(assessMarketplaceTransferSnapshot({currentStatus:"processed",currentReversed:"0",transferAmount:"7500",providerStatus:"failed",providerReversed:100}))
   .toMatchObject({status:"conflict"});
 });
 it("accepts monotonic partial reversal and rejects stale/over-limit totals",()=>{
  expect(assessTransferWebhookTransition({event:"transfer.reversed",currentStatus:"processed",currentReversed:"1000",transferAmount:"7500",providerReversed:"2500"}))
   .toMatchObject({status:"accept",nextStatus:"partially_reversed",reversedMinor:"2500"});
  expect(assessTransferWebhookTransition({event:"transfer.reversed",currentStatus:"partially_reversed",currentReversed:"2500",transferAmount:"7500",providerReversed:"1000"}).status).toBe("conflict");
  expect(assessTransferWebhookTransition({event:"transfer.reversed",currentStatus:"processed",currentReversed:"0",transferAmount:"7500",providerReversed:"8000"}).status).toBe("conflict");
 });
});
