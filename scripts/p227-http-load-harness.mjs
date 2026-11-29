import { performance } from "node:perf_hooks";
import fs from "node:fs";
import path from "node:path";
const loopbackHosts=new Set(["127.0.0.1","localhost","::1"]);
export function validateLoadOptions({url,concurrency=5,durationMs=10000,timeoutMs=2000,maxRequests=5000}) {
 const parsed=new URL(url);
 if(parsed.protocol!=="http:"||!loopbackHosts.has(parsed.hostname)) throw new Error("P227_LOAD_TARGET_MUST_BE_HTTP_LOOPBACK");
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>20) throw new Error("P227_CONCURRENCY_OUT_OF_RANGE_1_TO_20");
 if(!Number.isInteger(durationMs)||durationMs<100||durationMs>60000) throw new Error("P227_DURATION_OUT_OF_RANGE_100_TO_60000_MS");
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>10000) throw new Error("P227_TIMEOUT_OUT_OF_RANGE_100_TO_10000_MS");
 if(!Number.isInteger(maxRequests)||maxRequests<1||maxRequests>100000) throw new Error("P227_MAX_REQUESTS_OUT_OF_RANGE_1_TO_100000");
 return {url:parsed.toString(),concurrency,durationMs,timeoutMs,maxRequests};
}
function percentile(sorted,p){return sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)]:0;}
export async function runLoadTest(options,{fetchImpl=fetch,now=()=>performance.now()}={}) {
 const c=validateLoadOptions(options),latencies=[],statuses={},errors=[],started=now(),deadline=started+c.durationMs;
 let requests=0,completed=0;
 async function worker(){while(now()<deadline&&requests<c.maxRequests){requests++;const at=now();try{
  const response=await fetchImpl(c.url,{method:"GET",signal:AbortSignal.timeout(c.timeoutMs),headers:{accept:"application/json"}});
  await response.arrayBuffer();completed++;statuses[response.status]=(statuses[response.status]??0)+1;latencies.push(Math.max(0,now()-at));if(!response.ok)errors.push({status:response.status});
 }catch(error){completed++;errors.push({error:error instanceof Error?error.name:"REQUEST_FAILED"});latencies.push(Math.max(0,now()-at));}}}
 await Promise.all(Array.from({length:c.concurrency},()=>worker()));
 const elapsed=Math.max(1,now()-started),sorted=[...latencies].sort((a,b)=>a-b),success=Object.entries(statuses).filter(([s])=>Number(s)>=200&&Number(s)<300).reduce((n,[,v])=>n+v,0);
 return {phase:"P227",target:new URL(c.url).pathname,method:"GET",concurrency:c.concurrency,durationMs:Math.round(elapsed),requests,completed,successful:success,failed:errors.length,errorRate:completed?errors.length/completed:0,requestsPerSecond:completed/(elapsed/1000),latencyMs:{min:sorted[0]??0,mean:sorted.length?sorted.reduce((a,b)=>a+b,0)/sorted.length:0,p50:percentile(sorted,.5),p95:percentile(sorted,.95),p99:percentile(sorted,.99),max:sorted.at(-1)??0},statusCodes:statuses,errors:errors.slice(0,20)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
 if(process.env.P227_LOAD_APPROVED!=="true"){console.error("Set P227_LOAD_APPROVED=true to opt into a bounded loopback-only run.");process.exit(2);}
 const arg=n=>{const i=process.argv.indexOf(n);return i<0?undefined:process.argv[i+1];},target=process.env.P227_LOAD_TARGET??arg("--url");
 if(!target){console.error("P227_LOAD_TARGET or --url is required.");process.exit(2);}
 try{const report=await runLoadTest({url:target,concurrency:Number(arg("--concurrency")??5),durationMs:Number(arg("--duration-ms")??10000),timeoutMs:Number(arg("--timeout-ms")??2000),maxRequests:Number(arg("--max-requests")??5000)});
 const serialized=JSON.stringify(report,null,2);console.log(serialized);if(process.env.P227_REPORT_PATH)fs.writeFileSync(path.resolve(process.env.P227_REPORT_PATH),serialized+"\\n",{mode:0o600});const budget=JSON.parse(fs.readFileSync(path.join(process.cwd(),"performance","p227-budget.json"),"utf8"));
 if(process.argv.includes("--strict")&&(report.failed||report.latencyMs.p95>budget.healthEndpoint.p95MaxMs||report.latencyMs.p99>budget.healthEndpoint.p99MaxMs||report.errorRate>budget.healthEndpoint.maxErrorRate))process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
