import path from "node:path";
import {fileURLToPath} from "node:url";
export async function probeHealth(baseUrl,fetchImpl=fetch){
 const base=new URL(baseUrl);
 if(!["http:","https:"].includes(base.protocol))throw new Error("HEALTH_BASE_URL_PROTOCOL_INVALID");
 const checks=[];
 for(const endpoint of ["/health/live","/health/ready"]){
  try{
   const response=await fetchImpl(new URL(endpoint,base),{headers:{accept:"application/json"},signal:AbortSignal.timeout(5000)});
   const body=await response.text();
   let json=null;try{json=JSON.parse(body);}catch{}
   checks.push({endpoint,status:response.status,ok:response.ok,contentType:response.headers.get("content-type")??"",jsonValid:json!==null,bodyBytes:Buffer.byteLength(body)});
  }catch(error){checks.push({endpoint,status:0,ok:false,error:String(error.message)});}
 }
 return {phase:"P241",baseUrl:base.origin,checks,valid:checks.length===2&&checks.every(c=>c.ok&&c.status===200)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=await probeHealth(process.env.P241_API_URL??"http://127.0.0.1:8080");
 console.log(JSON.stringify(result,null,2));if(process.argv.includes("--strict")&&!result.valid)process.exitCode=1;
}
