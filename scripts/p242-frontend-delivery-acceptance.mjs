import path from "node:path";import {fileURLToPath} from "node:url";
export async function probeFrontendDelivery(targets,fetchImpl=fetch){
 if(!Array.isArray(targets)||!targets.length)throw new Error("FRONTEND_TARGETS_REQUIRED");
 const results=[];
 for(const target of targets){
  try{
   const url=new URL(target.url);if(!["http:","https:"].includes(url.protocol))throw new Error("URL_PROTOCOL_INVALID");
   const response=await fetchImpl(url,{redirect:"manual",headers:{accept:"text/html"},signal:AbortSignal.timeout(7000)});
   const body=await response.text();
   const html=response.headers.get("content-type")?.toLowerCase().includes("text/html")&&/<html[\s>]/i.test(body);
   results.push({name:target.name,status:response.status,ok:response.status===200&&Boolean(html),html:Boolean(html),bytes:Buffer.byteLength(body)});
  }catch(error){results.push({name:target.name,status:0,ok:false,error:String(error.message)});}
 }
 return {phase:"P242",targets:results.length,passed:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,results,valid:results.length===targets.length&&results.every(r=>r.ok)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const targets=[{name:"storefront",url:"http://127.0.0.1:4173/"},{name:"superadmin",url:"http://127.0.0.1:4174/"},{name:"pos-renderer",url:"http://127.0.0.1:4175/"}];
 const r=await probeFrontendDelivery(targets);console.log(JSON.stringify(r,null,2));if(process.argv.includes("--strict")&&!r.valid)process.exitCode=1;
}
