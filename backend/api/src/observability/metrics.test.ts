import {afterEach,describe,expect,it,vi} from "vitest";
import express from "express";
import {createServer,type Server} from "node:http";
import type {AddressInfo} from "node:net";
import {createMetricsRouter,httpMetricsMiddleware,renderPrometheusMetrics,resetHttpMetrics} from "./metrics.js";
const servers:Server[]=[];
async function serve(enabled:boolean,token?:string,run?:(url:string)=>Promise<void>){
 const app=express();app.use(httpMetricsMiddleware);app.get("/orders/:orderId",(_req,res)=>res.json({ok:true}));app.use("/internal/metrics",createMetricsRouter({enabled,bearerToken:token}));
 const server=createServer(app);servers.push(server);await new Promise<void>(r=>server.listen(0,"127.0.0.1",r));const a=server.address() as AddressInfo;
 try{await run?.(`http://127.0.0.1:${a.port}`);}finally{await new Promise<void>(r=>server.close(()=>r()));servers.splice(servers.indexOf(server),1);}
}
afterEach(()=>resetHttpMetrics());
describe("protected metrics",()=>{
 it("does not expose metrics when disabled",async()=>serve(false,undefined,async url=>{const r=await fetch(url+"/internal/metrics");expect(r.status).toBe(404);}));
 it("requires a bearer token and returns bounded-cardinality Prometheus metrics",async()=>serve(true,"ci-only-metrics-token-01234567890123456789",async url=>{
  await fetch(url+"/orders/secret-order-id");const denied=await fetch(url+"/internal/metrics");expect(denied.status).toBe(401);
  const allowed=await fetch(url+"/internal/metrics",{headers:{authorization:"Bearer ci-only-metrics-token-01234567890123456789"}});
  expect(allowed.status).toBe(200);const body=await allowed.text();expect(body).toContain("supermarket_http_requests_total");expect(body).toContain('route="/orders/:orderId"');expect(body).not.toContain("secret-order-id");expect(body).toContain("process_resident_memory_bytes");
 }));
});
