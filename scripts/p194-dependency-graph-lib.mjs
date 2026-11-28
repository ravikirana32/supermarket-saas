import {parsePnpmLock} from "./p192-lockfile-provenance-lib.mjs";
import {sha256} from "./p192-lockfile-provenance-lib.mjs";
const clean=s=>String(s??"").trim().replace(/^['"]|['"]$/g,"");
function identity(key){
 const s=clean(key).replace(/^\/+/,"");
 const at=s.lastIndexOf("@");
 if(at>0)return {name:s.slice(0,at),version:s.slice(at+1).split("(")[0]};
 return {name:s,version:null};
}
function versionToken(value){
 const s=clean(value).replace(/^link:/,"").replace(/^workspace:/,"");
 return s.replace(/^[^@]*@/,"").split("(")[0].replace(/^v/,"");
}
function refKey(name, value, keys){
 const token=versionToken(value);
 const exact=keys.filter(k=>{const id=identity(k);return id.name===name && id.version===token;});
 if(exact.length===1)return exact[0];
 const loose=keys.filter(k=>{const id=identity(k);return id.name===name && (token?String(k).includes(token):true);});
 return loose.length===1?loose[0]:null;
}
export function analyzeDependencyGraph(lockText){
 const parsed=parsePnpmLock(lockText);
 const snapshots=parsed.snapshots||{}, packages=parsed.packages||{};
 const nodes=Object.keys(snapshots).length?snapshots:packages;
 const keys=Object.keys(nodes), packageKeys=Object.keys(packages);
 const adjacency=new Map(keys.map(k=>[k,new Set()]));
 const unresolved=[];
 for(const [key,record] of Object.entries(nodes)){
  for(const section of ["dependencies","optionalDependencies"]){
   for(const [name,version] of Object.entries(record[section]||{})){
    const target=refKey(name,version,keys);
    if(target)adjacency.get(key).add(target);
    else unresolved.push({from:key,name,version:String(version),section});
   }
  }
 }
 const roots=[], importerUnresolved=[];
 for(const [importer,record] of Object.entries(parsed.importers||{})){
  for(const section of ["dependencies","devDependencies","optionalDependencies"]){
   for(const [name,detail] of Object.entries(record[section]||{})){
    const version=detail.version||"";
    const target=refKey(name,version,keys);
    if(target)roots.push({importer,section,name,target});
    else importerUnresolved.push({importer,section,name,version});
   }
  }
 }
 const reachable=new Set(), queue=roots.map(x=>x.target);
 while(queue.length){
  const current=queue.shift();
  if(reachable.has(current))continue;
  reachable.add(current);
  for(const next of adjacency.get(current)||[])if(!reachable.has(next))queue.push(next);
 }
 const unreachable=keys.filter(k=>!reachable.has(k));
 const missingSnapshotPackage=keys.filter(k=>!packageKeys.some(p=>identity(p).name===identity(k).name && identity(p).version===identity(k).version));
 const duplicatedSnapshotKeys=[...new Set(keys.map(k=>identity(k).name))].filter(n=>keys.filter(k=>identity(k).name===n).length>1).sort();
 const findings=[];
 if(!parsed.lockfileVersion)findings.push({severity:"BLOCK",code:"LOCKFILE_VERSION_MISSING"});
 if(!Object.keys(parsed.importers||{}).length)findings.push({severity:"BLOCK",code:"IMPORTERS_MISSING"});
 if(!keys.length)findings.push({severity:"BLOCK",code:"RESOLUTIONS_MISSING"});
 for(const x of importerUnresolved)findings.push({severity:"BLOCK",code:"IMPORTER_REFERENCE_UNRESOLVED",...x});
 for(const x of unresolved)findings.push({severity:"REVIEW",code:"TRANSITIVE_REFERENCE_UNRESOLVED",...x});
 for(const key of unreachable)findings.push({severity:"REVIEW",code:"UNREACHABLE_LOCKFILE_SNAPSHOT",key});
 for(const key of missingSnapshotPackage)findings.push({severity:"REVIEW",code:"SNAPSHOT_WITHOUT_PACKAGE_METADATA",key});
 return {
  status:findings.some(x=>x.severity==="BLOCK")?"BLOCKED":findings.length?"REVIEW_REQUIRED":"GRAPH_CHECKS_PASS",
  lockfileSha256:sha256(lockText),lockfileVersion:parsed.lockfileVersion,
  summary:{importers:Object.keys(parsed.importers||{}).length,packageMetadata:packageKeys.length,resolutionNodes:keys.length,rootReferences:roots.length,reachableNodes:reachable.size,unreachableNodes:unreachable.length,unresolvedImporterReferences:importerUnresolved.length,unresolvedTransitiveReferences:unresolved.length},
  roots,reachable:[...reachable].sort(),unreachable,unresolvedImporterReferences:importerUnresolved,unresolvedTransitiveReferences:unresolved,
  snapshotWithoutPackageMetadata:missingSnapshotPackage,duplicateResolutionNames:duplicatedSnapshotKeys,findings
 };
}
export function validateSecurityEvidence({evidence,files}){
 const errors=[];
 if(!evidence||evidence.schemaVersion!=="1.0")errors.push("EVIDENCE_SCHEMA_VERSION_INVALID");
 if(!evidence?.lockfileSha256||!/^[a-f0-9]{64}$/.test(evidence.lockfileSha256))errors.push("LOCKFILE_SHA256_REQUIRED");
 if(!Array.isArray(evidence?.evidenceFiles)||!evidence.evidenceFiles.length)errors.push("EVIDENCE_FILES_REQUIRED");
 const verified=[];
 for(const item of evidence?.evidenceFiles||[]){
  const actual=files?.[item.path];
  if(!actual){errors.push(`EVIDENCE_FILE_MISSING:${item.path}`);continue;}
  const digest=sha256(actual);
  if(digest!==item.sha256)errors.push(`EVIDENCE_FILE_HASH_MISMATCH:${item.path}`);
  else verified.push({path:item.path,sha256:digest});
 }
 const findings=evidence?.advisoryFindings;
 if(!Array.isArray(findings))errors.push("ADVISORY_FINDINGS_ARRAY_REQUIRED");
 for(const f of findings||[]){
  if(!["CONFIRMED","NOT_AFFECTED","UNDER_REVIEW","NO_FINDING_RECORDED"].includes(f.status))errors.push(`ADVISORY_STATUS_INVALID:${f.id||"unknown"}`);
  if(f.status==="CONFIRMED"&&(!f.advisoryId||!f.package||!f.version||!f.sourceUrl))errors.push(`CONFIRMED_ADVISORY_FIELDS_REQUIRED:${f.id||"unknown"}`);
 }
 return {status:errors.length?"BLOCKED":"EVIDENCE_INTAKE_VALIDATION_PASS",errors,verifiedFiles:verified,advisoryFindingCount:(findings||[]).length,securityConclusion:"NOT_ASSESSED_BY_THIS_VALIDATOR"};
}
