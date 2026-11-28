import {parsePnpmLock,buildResolutionInventory} from "./p192-lockfile-provenance-lib.mjs";
const clean=s=>String(s||"").replace(/^['"]|['"]$/g,"").trim();
function parseVersion(v){
 const m=clean(v).match(/^(?:[~^]|=)?v?(\d+)\.(\d+)\.(\d+)(?:[-+]([0-9A-Za-z.-]+))?$/);
 return m?{major:+m[1],minor:+m[2],patch:+m[3],pre:m[4]||""}:null;
}
export function satisfiesSimpleRange(version,range){
 const v=parseVersion(version),r=clean(range);
 if(!v)return "UNKNOWN";
 if(r==="*"||r==="latest")return "YES";
 const exact=/^[=]?v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(r)?parseVersion(r):null;
 if(exact)return v.major===exact.major&&v.minor===exact.minor&&v.patch===exact.patch?"YES":"NO";
 const m=r.match(/^([~^])\s*(\d+)\.(\d+)\.(\d+)$/);
 if(m){
  const [,op,maj,min,pat]=m.map((x,i)=>i?x:x);
  const a=+maj,b=+min,c=+pat;
  if(op==="~")return v.major===a&&v.minor===b&&(v.patch>c||v.patch===c)?"YES":"NO";
  if(a>0)return v.major===a&&(v.minor>b||(v.minor===b&&v.patch>=c))?"YES":"NO";
  if(b>0)return v.major===0&&v.minor===b&&v.patch>=c?"YES":"NO";
  return v.major===0&&v.minor===0&&v.patch===c?"YES":"NO";
 }
 return "UNKNOWN";
}
const packageIdentity=key=>{
 const s=key.replace(/^\/+/,"");
 const at=s.lastIndexOf("@");
 if(at>0)return {name:s.slice(0,at),version:s.slice(at+1).split("(")[0]};
 return {name:s,version:null};
};
const isRegistryPackage=key=>!/(^|\/)(?:link|file|workspace):/.test(key)&&!/(^|\/)git\+/.test(key)&&!key.startsWith("file:");
export function auditResolutionPolicy({parsed,manifests,policy}){
 const findings=[],declared=new Map(),direct=new Map();
 for(const m of manifests){
  for(const section of ["dependencies","devDependencies","optionalDependencies"]){
   for(const [name,spec] of Object.entries(m.data[section]||{})){
    if(!declared.has(name))declared.set(name,[]);
    declared.get(name).push({workspace:m.name,section,spec});
   }
  }
 }
 const resolutions=buildResolutionInventory(parsed);
 const byName=new Map();
 for(const p of resolutions){
  const id=packageIdentity(p.key);
  if(!byName.has(id.name))byName.set(id.name,[]);
  byName.get(id.name).push({...p,...id});
  if(isRegistryPackage(p.key)&&policy.integrityPolicy.registryPackagesRequireIntegrity&&!p.hasIntegrity)
   findings.push({severity:"REVIEW",code:"REGISTRY_INTEGRITY_MISSING",package:p.key});
 }
 for(const [name,versions] of byName){
  const unique=[...new Set(versions.map(x=>x.version).filter(Boolean))];
  if(unique.length>1)findings.push({severity:"REVIEW",code:"MULTIPLE_RESOLUTIONS",name,versions:unique.sort()});
 }
 for(const [name,versions] of byName){
  for(const p of versions){
   for(const [peer,range] of Object.entries(p.peerDependencies||{})){
    const candidates=byName.get(peer)||[];
    const required=String(range);
    if(!candidates.length){
     findings.push({severity:"BLOCK",code:"PEER_DEPENDENCY_NOT_RESOLVED",package:p.key,peer,range:required});
     continue;
    }
    const compatible=candidates.some(c=>satisfiesSimpleRange(c.version,required)==="YES");
    const unknown=candidates.some(c=>satisfiesSimpleRange(c.version,required)==="UNKNOWN");
    if(!compatible&&!unknown)findings.push({severity:"BLOCK",code:"PEER_DEPENDENCY_INCOMPATIBLE",package:p.key,peer,range:required,resolved:candidates.map(x=>x.version)});
    else if(!compatible&&unknown)findings.push({severity:"REVIEW",code:"PEER_RANGE_REQUIRES_FULL_SEMVER_REVIEW",package:p.key,peer,range:required,resolved:candidates.map(x=>x.version)});
   }
  }
 }
 for(const [name,refs] of declared){
  for(const ref of refs){
   const importer=parsed.importers[manifests.find(m=>m.name===ref.workspace)?.path==="package.json"?".":manifests.find(m=>m.name===ref.workspace)?.path?.replace(/\/package\.json$/,"")];
   const lock=importer?.[ref.section]?.[name];
   if(!lock?.version)findings.push({severity:"BLOCK",code:"DIRECT_DEPENDENCY_UNRESOLVED",name,workspace:ref.workspace,spec:ref.spec});
   else direct.set(name,lock.version);
  }
 }
 const directNames=new Set(declared.keys());
 const transitiveOnly=[...byName.keys()].filter(n=>!directNames.has(n)).sort();
 const knownPackageDeps=new Set();
 for(const p of Object.values(parsed.packages)){
  for(const section of ["dependencies","optionalDependencies"]){
   for(const name of Object.keys(p[section]||{}))knownPackageDeps.add(name);
  }
 }
 const inventory={
  directDependencyNames:[...directNames].sort(),
  transitiveOnlyPackageNames:transitiveOnly,
  packageNamesWithoutDirectOrTransitiveDeclaration:transitiveOnly.filter(n=>!knownPackageDeps.has(n)),
  duplicateResolutionNames:[...byName.entries()].filter(([,v])=>new Set(v.map(x=>x.version)).size>1).map(([n])=>n).sort(),
  packages:resolutions.length
 };
 for(const name of inventory.packageNamesWithoutDirectOrTransitiveDeclaration)
  findings.push({severity:"REVIEW",code:"LOCKFILE_PACKAGE_NOT_IN_DECLARED_DEPENDENCY_GRAPH",name});
 return {status:findings.some(x=>x.severity==="BLOCK")?"BLOCKED":findings.length?"REVIEW_REQUIRED":"POLICY_CHECKS_PASS",findings,inventory};
}
export {parsePnpmLock};
