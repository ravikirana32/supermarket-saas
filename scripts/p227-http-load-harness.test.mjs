import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {runLoadTest,validateLoadOptions} from "./p227-http-load-harness.mjs";
test("P227 rejects external targets and unsafe load bounds",()=>{
 assert.throws(()=>validateLoadOptions({url:"https://example.com"}),/LOOPBACK/);
 assert.throws(()=>validateLoadOptions({url:"http://127.0.0.1:8080",concurrency:21}),/CONCURRENCY/);
 assert.throws(()=>validateLoadOptions({url:"http://127.0.0.1:8080",durationMs:60001}),/DURATION/);
 assert.throws(()=>validateLoadOptions({url:"http://127.0.0.1:8080",maxRequests:100001}),/MAX_REQUESTS/);
});
test("P227 measures bounded loopback requests and reports latency/status metrics",async()=>{
 const server=createServer((_req,res)=>{res.writeHead(200,{"content-type":"application/json"});res.end('{"status":"ok"}');});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const address=server.address();
 try{const r=await runLoadTest({url:`http://127.0.0.1:${address.port}/health/live`,concurrency:3,durationMs:150,maxRequests:60});
 assert.ok(r.requests>0);assert.equal(r.failed,0);assert.equal(r.successful,r.completed);assert.equal(r.statusCodes["200"],r.completed);assert.ok(r.latencyMs.p99>=r.latencyMs.p95);assert.ok(r.requestsPerSecond>0);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
