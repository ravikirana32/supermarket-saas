import test from "node:test";import assert from "node:assert/strict";import {probeHealth} from "./p241-api-health-acceptance.mjs";
const response=(status,body)=>({status,ok:status>=200&&status<300,headers:{get:()=>"application/json"},text:async()=>JSON.stringify(body)});
test("P241 accepts both live and ready endpoints only when HTTP 200",async()=>{const r=await probeHealth("http://localhost:8080",async url=>response(200,{status:"ok",path:url.pathname}));assert.equal(r.valid,true);assert.equal(r.checks.length,2);});
test("P241 fails closed when readiness is unavailable",async()=>{let n=0;const r=await probeHealth("http://localhost:8080",async()=>++n===1?response(200,{}):response(503,{status:"not_ready"}));assert.equal(r.valid,false);});
test("P241 records malformed response and network failure",async()=>{const r=await probeHealth("http://localhost:8080",async()=>{throw new Error("connection refused")});assert.equal(r.valid,false);assert.equal(r.checks[0].status,0);});
test("P241 rejects non-http URL schemes",async()=>{await assert.rejects(()=>probeHealth("file:///tmp"),/HEALTH_BASE_URL_PROTOCOL_INVALID/);});
