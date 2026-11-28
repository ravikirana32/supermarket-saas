import assert from 'node:assert/strict';
import { lookupPaymentProviderStatus, parsePaymentProviderStatusConfig } from '../src/billing/payment-provider-status-adapter.ts';
const testGate = async (_action, operation) => operation();
const raw=JSON.stringify({demo:{statusEndpoint:'https://payments.example.test/status',bearerToken:'0123456789abcdef',timeoutMs:2000,aliases:{paid:'confirmed',declined:'failed',pending:'processing'}}});
const config=parsePaymentProviderStatusConfig(raw).demo;
assert.equal(config.aliases.paid,'confirmed');
assert.throws(()=>parsePaymentProviderStatusConfig('{bad'),/INVALID_PAYMENT_PROVIDER_STATUS_CONFIG_JSON/);
assert.throws(()=>parsePaymentProviderStatusConfig(JSON.stringify({demo:{statusEndpoint:'http://payments.example.test/status',bearerToken:'0123456789abcdef'}})),/MUST_USE_HTTPS/);
assert.throws(()=>parsePaymentProviderStatusConfig(JSON.stringify({constructor:{statusEndpoint:'https://x.test',bearerToken:'0123456789abcdef'}})),/INVALID_PAYMENT_PROVIDER_STATUS_ENTRY/);
assert.throws(()=>parsePaymentProviderStatusConfig(JSON.stringify({demo:{statusEndpoint:'https://x.test',bearerToken:'short'}})),/INVALID_PAYMENT_PROVIDER_STATUS_TOKEN/);
const original=globalThis.fetch;
try {
 globalThis.fetch=async (url,init)=>{assert.equal(init.method,'GET');assert.equal(new URL(url).searchParams.get('idempotencyKey'),'tender-key');return new Response(JSON.stringify({status:'paid',providerReference:'pay_123',providerEventId:'evt_123'}),{status:200,headers:{'content-type':'application/json'}})};
 const result=await lookupPaymentProviderStatus(config,{tenderId:'123e4567-e89b-42d3-a456-426614174000',idempotencyKey:'tender-key',amountMinor:'1000',currencyCode:'INR'},testGate);
 assert.deepEqual(result,{status:'confirmed',providerReference:'pay_123',providerEventId:'evt_123'});
 globalThis.fetch=async()=>new Response(JSON.stringify({status:'mystery'}),{status:200,headers:{'content-type':'application/json'}});
 const unknown=await lookupPaymentProviderStatus(config,{tenderId:'123e4567-e89b-42d3-a456-426614174000',idempotencyKey:'tender-key',amountMinor:'1000',currencyCode:'INR'},testGate);
 assert.equal(unknown.status,'unknown');
 globalThis.fetch=async()=>new Response('nope',{status:200,headers:{'content-type':'text/plain'}});
 await assert.rejects(()=>lookupPaymentProviderStatus(config,{tenderId:'123e4567-e89b-42d3-a456-426614174000',idempotencyKey:'tender-key',amountMinor:'1000',currencyCode:'INR'}),/CONTENT_TYPE/);
 globalThis.fetch=async()=>new Response(JSON.stringify({status:'paid',padding:'x'.repeat(9000)}),{status:200,headers:{'content-type':'application/json'}});
 await assert.rejects(()=>lookupPaymentProviderStatus(config,{tenderId:'123e4567-e89b-42d3-a456-426614174000',idempotencyKey:'tender-key',amountMinor:'1000',currencyCode:'INR'}),/TOO_LARGE/);
} finally {globalThis.fetch=original;}
console.log('P89 payment provider status adapter: 9/9 PASS');
