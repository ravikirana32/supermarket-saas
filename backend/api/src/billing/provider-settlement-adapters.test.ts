import {describe,it,expect} from "vitest";
import {parseNormalizedSettlementCsv,parseStripeBalanceCsv} from "./provider-settlement-adapters.js";

describe("GR7-10 provider settlement adapters",()=>{
 it("parses normalized CSV with quoted descriptions and fee/tax/payout metadata",()=>{
  const csv='line_number,provider_reference,direction,amount_minor,currency_code,fee_minor,fee_tax_minor,reported_net_payout_minor,description\n1,PAY-1,credit,10000,INR,200,36,9764,"Store, order 1"';
  const p=parseNormalizedSettlementCsv("gateway-x",csv);
  expect(p.grossCreditsMinor).toBe("10000");expect(p.feeMinor).toBe("200");expect(p.feeTaxMinor).toBe("36");
  expect(p.calculatedNetPayoutMinor).toBe("9764");expect(p.netVarianceMinor).toBe("0");expect(p.entries[0].description).toBe("Store, order 1");
 });
 it("rejects mixed currencies and duplicate line numbers",()=>{
  expect(()=>parseNormalizedSettlementCsv("x","line_number,provider_reference,direction,amount_minor,currency_code\n1,A,credit,100,INR\n2,B,credit,100,USD")).toThrow("MULTI_CURRENCY_STATEMENT_NOT_SUPPORTED");
  expect(()=>parseNormalizedSettlementCsv("x","line_number,provider_reference,direction,amount_minor,currency_code\n1,A,credit,100,INR\n1,B,credit,100,INR")).toThrow("INVALID_OR_DUPLICATE_LINE_NUMBER");
 });
 it("parses Stripe balance transactions and calculates fees and net",()=>{
  const csv='id,source,type,amount,fee,net,currency,created_utc,description\ntx_1,pi_1,charge,10000,290,9710,inr,2026-11-25T10:00:00Z,Sale\ntx_2,re_1,refund,-2000,0,-2000,inr,2026-11-25T11:00:00Z,Refund';
  const p=parseStripeBalanceCsv(csv);
  expect(p.grossCreditsMinor).toBe("10000");expect(p.grossDebitsMinor).toBe("2000");
  expect(p.feeMinor).toBe("290");expect(p.calculatedNetPayoutMinor).toBe("7710");
 });
 it("fails closed for unsupported Stripe transaction types and invalid row net",()=>{
  expect(()=>parseStripeBalanceCsv('id,source,type,amount,fee,net,currency\ntx_1,src_1,adjustment,100,0,100,inr')).toThrow("UNSUPPORTED_STRIPE_TRANSACTION_TYPE_ADJUSTMENT");
  expect(()=>parseStripeBalanceCsv('id,source,type,amount,fee,net,currency\ntx_1,pi_1,charge,100,5,90,inr')).toThrow("STRIPE_ROW_NET_DOES_NOT_MATCH_AMOUNT_AND_FEE");
 });
});
