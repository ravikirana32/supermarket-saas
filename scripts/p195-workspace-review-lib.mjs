import fs from "node:fs";
import path from "node:path";
import {parsePnpmLock,sha256} from "./p192-lockfile-provenance-lib.mjs";
const WORKSPACES=[
 "package.json","backend/api/package.json","apps/superadmin/package.json",
 "apps/customer-mobile/package.json","apps/pos-desktop/package.json","apps/storefront/package.json"
];
const SECTIONS=["dependencies","devDependencies","optionalDependencies"];
const keyFor=rel=>rel==="package.json"?".":rel.replace(/\/package\.json$/,"");
const identity=key=>{
 const s=String(key).replace(/^\/+/,"").split("(")[0];
 const at=s.lastIndexOf("@");
 return at>0?{name:s.slice(0,at),version:s.slice(at+1)}:{name:s,version:null};
};
const normalizedVersion=v=>String(v??"").trim().replace(/^['"]|['"]$/g,"").replace(/^[^@]*@/,"").split("(")[0].replace(/^v/,"");
export function loadWorkspaceManifests(repoRoot="."){
 const missing=[],manifests=[];
 for(const rel of WORKSPACES){
  const file=path.join(repoRoot,rel);
  if(!fs.existsSync(file)){missing.push(rel);continue;}
  const data=JSON.parse(fs.readFileSync(file,"utf8"));
  manifests.push({path:rel,importer:keyFor(rel),name:data.name||rel,data});
 }
 return {manifests,missing,expected:WORKSPACES.map(keyFor)};
}
export function auditWorkspaceCoverage({manifests,missingManifests=[],parsed}){
 const findings=[],expected=manifests.map(m=>m.importer).sort(),actual=Object.keys(parsed.importers||{}).sort();
 for(const rel of missingManifests)findings.push({severity:"BLOCK",code:"WORKSPACE_MANIFEST_MISSING",path:rel});
 for(const importer of expected)if(!actual.includes(importer))findings.push({severity:"BLOCK",code:"LOCKFILE_IMPORTER_MISSING",importer});
 for(const importer of actual)if(!expected.includes(importer))findings.push({severity:"REVIEW",code:"UNEXPECTED_LOCKFILE_IMPORTER",importer});
 const dependencyDiffs=[];
 for(const m of manifests){
  const locked=parsed.importers?.[m.importer];
  if(!locked)continue;
  for(const section of SECTIONS){
   const declared=m.data[section]||{},entries=locked[section]||{};
   for(const [name,spec] of Object.entries(declared)){
    const entry=entries[name];
    if(!entry)findings.push({severity:"BLOCK",code:"MANIFEST_DEPENDENCY_MISSING_FROM_LOCK",importer:m.importer,section,name,specifier:spec});
    else{
     if(entry.specifier!==spec)findings.push({severity:"BLOCK",code:"IMPORTER_SPECIFIER_MISMATCH",importer:m.importer,section,name,manifestSpecifier:spec,lockSpecifier:entry.specifier});
     if(!entry.version)findings.push({severity:"BLOCK",code:"IMPORTER_RESOLUTION_MISSING",importer:m.importer,section,name});
    }
   }
   for(const name of Object.keys(entries))if(!(name in declared)){
    findings.push({severity:"REVIEW",code:"LOCK_IMPORTER_DEPENDENCY_NOT_IN_MANIFEST",importer:m.importer,section,name});
   }
  }
 }
 return {status:findings.some(x=>x.severity==="BLOCK")?"BLOCKED":findings.length?"REVIEW_REQUIRED":"WORKSPACE_COVERAGE_PASS",
  summary:{expectedImporters:expected.length,actualImporters:actual.length,missingImporters:findings.filter(x=>x.code==="LOCKFILE_IMPORTER_MISSING").length,unexpectedImporters:findings.filter(x=>x.code==="UNEXPECTED_LOCKFILE_IMPORTER").length,findings:findings.length},
  expectedImporters:expected,actualImporters:actual,findings};
}
export function auditSnapshotParity(parsed){
 const packages=Object.keys(parsed.packages||{}),snapshots=Object.keys(parsed.snapshots||{}),findings=[];
 const packageByIdentity=new Map();
 for(const key of packages){
  const id=identity(key),idKey=`${id.name}@${id.version}`;
  if(!packageByIdentity.has(idKey))packageByIdentity.set(idKey,[]);
  packageByIdentity.get(idKey).push(key);
 }
 const snapshotWithoutMetadata=[];
 for(const key of snapshots){
  const id=identity(key),idKey=`${id.name}@${id.version}`;
  if(!packageByIdentity.has(idKey)){snapshotWithoutMetadata.push(key);findings.push({severity:"BLOCK",code:"SNAPSHOT_METADATA_MISSING",snapshot:key,identity:idKey});}
 }
 const snapshotCounts=new Map();
 for(const key of snapshots){
  const id=identity(key),idKey=`${id.name}@${id.version}`;
  snapshotCounts.set(idKey,(snapshotCounts.get(idKey)||0)+1);
 }
 const metadataWithoutSnapshot=[];
 for(const key of packages){
  const id=identity(key),idKey=`${id.name}@${id.version}`;
  if(!snapshotCounts.has(idKey)){metadataWithoutSnapshot.push(key);findings.push({severity:"REVIEW",code:"PACKAGE_METADATA_WITHOUT_SNAPSHOT",package:key});}
 }
 const duplicatedSnapshotIdentities=[...snapshotCounts].filter(([,count])=>count>1).map(([id])=>id).sort();
 const duplicatedPackageIdentities=[...packageByIdentity].filter(([,keys])=>keys.length>1).map(([id])=>id).sort();
 for(const id of duplicatedPackageIdentities)findings.push({severity:"REVIEW",code:"DUPLICATE_PACKAGE_METADATA_IDENTITY",identity:id,keys:packageByIdentity.get(id)});
 for(const id of duplicatedSnapshotIdentities)findings.push({severity:"REVIEW",code:"MULTIPLE_SNAPSHOT_PEER_CONTEXTS",identity:id,count:snapshotCounts.get(id)});
 return {status:findings.some(x=>x.severity==="BLOCK")?"BLOCKED":findings.length?"REVIEW_REQUIRED":"SNAPSHOT_PARITY_PASS",
  summary:{packageMetadata:packages.length,snapshots:snapshots.length,snapshotWithoutMetadata:snapshotWithoutMetadata.length,metadataWithoutSnapshot:metadataWithoutSnapshot.length,duplicateSnapshotIdentities:duplicatedSnapshotIdentities.length,duplicatePackageIdentities:duplicatedPackageIdentities.length},
  snapshotWithoutMetadata,metadataWithoutSnapshot,duplicatedSnapshotIdentities,duplicatedPackageIdentities,findings};
}
export function buildP195Review({lockfileText,manifests,missingManifests=[]}){
 const parsed=parsePnpmLock(lockfileText);
 const coverage=auditWorkspaceCoverage({manifests,missingManifests,parsed});
 const parity=auditSnapshotParity(parsed);
 return {phase:"P195",lockfileSha256:sha256(lockfileText),lockfileVersion:parsed.lockfileVersion,
  status:coverage.status==="BLOCKED"||parity.status==="BLOCKED"?"BLOCKED":coverage.findings.length||parity.findings.length?"REVIEW_REQUIRED":"REVIEW_CHECKS_PASS",
  workspaceCoverage:coverage,snapshotParity:parity};
}
