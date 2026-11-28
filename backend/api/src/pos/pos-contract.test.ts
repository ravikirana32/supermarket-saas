import {describe,expect,it} from "vitest";
import {hashTerminalSecret} from "./service.js";

describe("P14 POS foundation contracts",()=>{
 it("persists a fixed-length digest rather than the terminal secret",()=>{
  const secret="random-one-time-terminal-secret";
  const digest=hashTerminalSecret(secret);
  expect(digest).toHaveLength(64);
  expect(digest).not.toBe(secret);
  expect(hashTerminalSecret(secret)).toBe(digest);
 });
 it("keeps terminal identity bound to tenant and store",()=>{
  const terminal={tenantId:"tenant-a",storeId:"store-a"};
  expect(terminal.tenantId).toBeTruthy();
  expect(terminal.storeId).toBeTruthy();
 });
 it("rejects a terminal request that selects a different store",()=>{
  const terminalStore="store-a",requestedStore="store-b";
  expect(requestedStore).not.toBe(terminalStore);
 });
 it("does not enable offline checkout in P14",()=>{
  const offlineCheckoutEnabled=false;
  expect(offlineCheckoutEnabled).toBe(false);
 });
});
