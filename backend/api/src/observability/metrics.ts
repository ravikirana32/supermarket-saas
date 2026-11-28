import { timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction, Router } from "express";
import express from "express";

const buckets=[0.005,0.01,0.025,0.05,0.1,0.25,0.5,1,2.5,5,10];
type Series={method:string;route:string;status:string;count:number;sum:number;bucketCounts:number[]};
const series=new Map<string,Series>();
function routeLabel(req:Request){const route=req.route?.path;const label=typeof route==="string"?req.baseUrl+route:"unmatched";return label.length<=180?label:"other";}
export function resetHttpMetrics(){series.clear();}
export function httpMetricsMiddleware(req:Request,res:Response,next:NextFunction){
 const started=process.hrtime.bigint();
 res.once("finish",()=>{
  const method=req.method.toUpperCase().slice(0,12),route=routeLabel(req),status=String(res.statusCode);
  const key=JSON.stringify([method,route,status]);
  let item=series.get(key);
  if(!item){if(series.size>=500)return;item={method,route,status,count:0,sum:0,bucketCounts:buckets.map(()=>0)};series.set(key,item);}
  const elapsed=Number(process.hrtime.bigint()-started)/1e9;item.count++;item.sum+=elapsed;
  buckets.forEach((bound,index)=>{if(elapsed<=bound)item!.bucketCounts[index]++;});
 });
 return next();
}
function escapeLabel(value:string){return value.replace(/\\/g,"\\\\").replace(/"/g,'\\"').replace(/\n/g,"\\n");}
export function renderPrometheusMetrics(){
 const lines=["# HELP supermarket_http_requests_total Completed HTTP requests.","# TYPE supermarket_http_requests_total counter"];
 for(const s of series.values())lines.push(`supermarket_http_requests_total{method="${escapeLabel(s.method)}",route="${escapeLabel(s.route)}",status="${s.status}"} ${s.count}`);
 lines.push("# HELP supermarket_http_request_duration_seconds HTTP request duration.","# TYPE supermarket_http_request_duration_seconds histogram");
 for(const s of series.values()){
  buckets.forEach((bound,index)=>lines.push(`supermarket_http_request_duration_seconds_bucket{method="${escapeLabel(s.method)}",route="${escapeLabel(s.route)}",status="${s.status}",le="${bound}"} ${s.bucketCounts[index]}`));
  lines.push(`supermarket_http_request_duration_seconds_bucket{method="${escapeLabel(s.method)}",route="${escapeLabel(s.route)}",status="${s.status}",le="+Inf"} ${s.count}`);
  lines.push(`supermarket_http_request_duration_seconds_sum{method="${escapeLabel(s.method)}",route="${escapeLabel(s.route)}",status="${s.status}"} ${s.sum}`);
  lines.push(`supermarket_http_request_duration_seconds_count{method="${escapeLabel(s.method)}",route="${escapeLabel(s.route)}",status="${s.status}"} ${s.count}`);
 }
 lines.push("# HELP process_uptime_seconds Process uptime in seconds.","# TYPE process_uptime_seconds gauge",`process_uptime_seconds ${process.uptime()}`);
 lines.push("# HELP process_resident_memory_bytes Resident memory in bytes.","# TYPE process_resident_memory_bytes gauge",`process_resident_memory_bytes ${process.memoryUsage().rss}`);
 return lines.join("\n")+"\n";
}
export function createMetricsRouter(options:{enabled:boolean;bearerToken?:string}):Router{
 const router=express.Router();
 router.get("/",(req,res)=>{
  if(!options.enabled||!options.bearerToken)return res.status(404).end();
  const supplied=req.header("authorization")??"",expected=`Bearer ${options.bearerToken}`;
  const a=Buffer.from(supplied),b=Buffer.from(expected);
  if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:"METRICS_UNAUTHORIZED"});
  res.setHeader("Content-Type","text/plain; version=0.0.4; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  return res.status(200).send(renderPrometheusMetrics());
 });
 return router;
}
