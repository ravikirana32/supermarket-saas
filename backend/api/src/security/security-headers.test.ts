import { describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { securityHeaders } from "./security-headers.js";

async function request(production: boolean, forwardedProto?: string) {
  const app=express(); app.set("trust proxy",1); app.use(securityHeaders(production)); app.get("/",(_req,res)=>res.json({ok:true}));
  const server=createServer(app); await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
  const address=server.address() as AddressInfo;
  try { return await fetch(`http://127.0.0.1:${address.port}/`,{headers:forwardedProto?{"x-forwarded-proto":forwardedProto}:{}}); }
  finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
}
describe("HTTP security headers",()=>{
 it("sets baseline hardening headers and disables caching",async()=>{
  const r=await request(false); expect(r.headers.get("x-content-type-options")).toBe("nosniff"); expect(r.headers.get("x-frame-options")).toBe("DENY"); expect(r.headers.get("referrer-policy")).toBe("no-referrer"); expect(r.headers.get("cache-control")).toBe("no-store"); expect(r.headers.get("content-security-policy")).toContain("default-src 'none'");
 });
 it("sets HSTS only for production requests received over HTTPS",async()=>{
  const insecure=await request(true); expect(insecure.headers.get("strict-transport-security")).toBeNull();
  const secure=await request(true,"https"); expect(secure.headers.get("strict-transport-security")).toContain("max-age=31536000");
 });
});
