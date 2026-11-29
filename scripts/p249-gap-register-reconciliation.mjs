import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const STATUSES=["OPEN","PARTIAL","RESOLVED","DEFERRED"];
export function reconcileGapRegister(markdown){
 const rows=[...markdown.matchAll(/^\|\s*(GAP-\d+)\s*\|\s*(?:High|Medium|Low)\s*\|\s*(OPEN|PARTIAL|RESOLVED|DEFERRED)\s*\|/gm)].map(m=>({id:m[1],status:m[2]}));
 const byId=new Map(),duplicates=[];
 for(const row of rows){if(byId.has(row.id)){duplicates.push({id:row.id,first:byId.get(row.id),duplicate:row.status});}else byId.set(row.id,row.status);}
 const counts=Object.fromEntries(STATUSES.map(s=>[s,0]));for(const status of byId.values())counts[status]++;
 const referenced=[...new Set([...markdown.matchAll(/\bGAP-\d+\b/g)].map(m=>m[0]))].sort((a,b)=>Number(a.slice(4))-Number(b.slice(4)));
 const unclassified=referenced.filter(id=>!byId.has(id));
 const total=byId.size,outstanding=counts.OPEN+counts.PARTIAL+counts.DEFERRED;
 const summaries=[...markdown.matchAll(/(\d+)\s+unique gap IDs?\s*[—:-]\s*(\d+)\s+OPEN,\s*(\d+)\s+PARTIAL,\s*(\d+)\s+RESOLVED,\s*(\d+)\s+DEFERRED/gi)].map(m=>({total:+m[1],OPEN:+m[2],PARTIAL:+m[3],RESOLVED:+m[4],DEFERRED:+m[5]}));
 const latestSummary=summaries.at(-1)??null;
 const summaryDrift=latestSummary?Object.keys(counts).filter(k=>latestSummary[k]!==counts[k]).concat(latestSummary.total!==total?["total"]:[]):[];
 return {phase:"P249",classifiedRows:rows.length,uniqueClassifiedGaps:total,counts,outstanding,duplicateRows:duplicates,unclassifiedReferenceCount:unclassified.length,unclassifiedReferences:unclassified,latestDeclaredSummary:latestSummary,summaryDrift,valid:duplicates.length===0&&rows.length===total};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const file=process.argv[2]??"docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md";const r=reconcileGapRegister(fs.readFileSync(path.resolve(file),"utf8"));console.log(JSON.stringify(r,null,2));if(process.argv.includes("--strict")&&!r.valid)process.exitCode=1;}catch(e){console.error("P249_GAP_REGISTER_ERROR",e.message);process.exitCode=1;}}
