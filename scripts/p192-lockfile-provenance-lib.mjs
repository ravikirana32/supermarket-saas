import crypto from "node:crypto";
export const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");
const scalar = s => s.trim().replace(/^['"]|['"]$/g,"");
export function parsePnpmLock(text) {
  const lines=text.replace(/\r\n/g,"\n").split("\n");
  const result={lockfileVersion:null,settings:{},importers:{},packages:{},snapshots:{},errors:[]};
  let section="", currentImporter=null, currentPackage=null, subsection=null, currentDep=null;
  for(let i=0;i<lines.length;i++){
    const line=lines[i], trimmed=line.trim();
    if(!trimmed||trimmed.startsWith("#")) continue;
    if(!line.startsWith(" ")) {
      const m=line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if(!m) continue;
      section=m[1]; currentImporter=null; currentPackage=null; subsection=null; currentDep=null;
      if(section==="lockfileVersion") result.lockfileVersion=scalar(m[2]);
      continue;
    }
    const indent=line.match(/^ */)[0].length;
    if(section==="importers"){
      if(indent===2 && trimmed.endsWith(":")) {
        currentImporter=trimmed.slice(0,-1); result.importers[currentImporter]={dependencies:{},devDependencies:{},optionalDependencies:{}}; subsection=null; currentDep=null; continue;
      }
      if(indent===4){
        const sm=trimmed.match(/^(dependencies|devDependencies|optionalDependencies):\s*$/);
        if(sm){subsection=sm[1];continue;}
      }
      if(indent===6 && subsection){
        const dm=trimmed.match(/^(.+?):\s*$/);
        if(dm){currentDep=scalar(dm[1]);result.importers[currentImporter][subsection][currentDep]={};continue;}
      }
      if(indent>=8 && subsection && currentDep){
        const kv=trimmed.match(/^(specifier|version):\s*(.*)$/);
        if(kv) result.importers[currentImporter][subsection][currentDep][kv[1]]=scalar(kv[2]);
      }
    } else if(section==="packages" || section==="snapshots"){
      const target=section==="packages"?result.packages:result.snapshots;
      if(indent===2 && trimmed.endsWith(":")){
        currentPackage=scalar(trimmed.slice(0,-1));target[currentPackage]={};subsection=null;continue;
      }
      if(indent===4 && currentPackage){
        const kv=trimmed.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
        if(kv){target[currentPackage][kv[1]]=scalar(kv[2]);subsection=kv[1];}
      } else if(indent>=6 && currentPackage && subsection){
        const kv=trimmed.match(/^([A-Za-z0-9_./@+-]+):\s*(.*)$/);
        if(kv){
          const parent=target[currentPackage][subsection];
          if(!parent || typeof parent!=="object") target[currentPackage][subsection]={};
          target[currentPackage][subsection][scalar(kv[1])]=scalar(kv[2]);
        }
      }
    } else if(section==="settings" && indent===2){
      const kv=trimmed.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);if(kv)result.settings[kv[1]]=scalar(kv[2]);
    }
  }
  if(!result.lockfileVersion) result.errors.push("LOCKFILE_VERSION_MISSING");
  if(!Object.keys(result.importers).length) result.errors.push("IMPORTERS_SECTION_MISSING");
  if(!Object.keys(result.packages).length) result.errors.push("PACKAGES_SECTION_MISSING");
  return result;
}
export function compareImporterDeclarations(manifests, parsed) {
  const differences=[], missingImporters=[];
  for(const manifest of manifests){
    const importer=parsed.importers[manifest.path.replace(/(^|\/)package\.json$/,"")||"."];
    const key=manifest.path==="package.json"?".":manifest.path.replace(/\/package\.json$/,"");
    const actual=parsed.importers[key];
    if(!actual){missingImporters.push(key);continue;}
    for(const section of ["dependencies","devDependencies","optionalDependencies"]){
      for(const [name,spec] of Object.entries(manifest.data[section]||{})){
        const lock=actual[section]?.[name];
        if(!lock) differences.push({type:"MISSING_LOCK_IMPORTER_DEPENDENCY",importer:key,section,name,manifestSpecifier:spec});
        else if(lock.specifier!==spec) differences.push({type:"SPECIFIER_MISMATCH",importer:key,section,name,manifestSpecifier:spec,lockSpecifier:lock.specifier});
        else if(!lock.version) differences.push({type:"RESOLVED_VERSION_MISSING",importer:key,section,name,specifier:spec});
      }
    }
  }
  return {missingImporters,differences};
}
export function auditProvenance({lockfileText,receipt,authorization,approval,manifestDigest,inventoryFileSha256,expectedManager="pnpm@10.0.0"}){
  const errors=[],lockHash=lockfileText===null?null:sha256(lockfileText);
  if(!lockfileText) errors.push("REAL_LOCKFILE_MISSING");
  if(!receipt) errors.push("GENERATION_RECEIPT_MISSING");
  if(!authorization) errors.push("GENERATION_AUTHORIZATION_MISSING");
  if(!approval) errors.push("P180_APPROVAL_MISSING");
  if(receipt){
    if(receipt.lockfileSha256!==lockHash)errors.push("RECEIPT_LOCKFILE_HASH_MISMATCH");
    if(receipt.packageManager!==expectedManager)errors.push("PACKAGE_MANAGER_PROVENANCE_MISMATCH");
    if(receipt.outcome!=="GENERATED_PENDING_REVIEW")errors.push("GENERATION_OUTCOME_NOT_PENDING_REVIEW");
    if(receipt.lifecycleScripts!=="DISABLED")errors.push("LIFECYCLE_SCRIPTS_NOT_DISABLED");
    if(receipt.authorizationSha256!==authorization?.fileSha256)errors.push("AUTHORIZATION_RECEIPT_HASH_MISMATCH");
    if(receipt.dependencyInventorySha256!==inventoryFileSha256)errors.push("INVENTORY_RECEIPT_HASH_MISMATCH");
  }
  if(authorization){
    if(authorization.packageManifestsSha256!==manifestDigest)errors.push("MANIFEST_DIGEST_STALE");
    if(authorization.packageManager!==expectedManager)errors.push("AUTHORIZATION_PACKAGE_MANAGER_MISMATCH");
    if(!authorization.authorizedBy||!authorization.authorizedAt||!authorization.changeReference||!authorization.registryOrigin)errors.push("AUTHORIZATION_FIELDS_INCOMPLETE");
    if(authorization.networkAccessApproved!==true)errors.push("NETWORK_ACCESS_NOT_APPROVED");
    if(authorization.rollbackPlanConfirmed!==true)errors.push("ROLLBACK_NOT_CONFIRMED");
  }
  if(approval){
    if(approval.status!=="APPROVED")errors.push("P180_APPROVAL_NOT_APPROVED");
    if(approval.lockfileSha256!==lockHash)errors.push("P180_LOCKFILE_HASH_MISMATCH");
    if(approval.authorizationSha256!==authorization?.fileSha256)errors.push("P180_AUTHORIZATION_HASH_MISMATCH");
    if(approval.reviewer===undefined||!approval.reviewer||!approval.reviewedAt||!approval.changeReference)errors.push("P180_SIGNOFF_FIELDS_INCOMPLETE");
    for(const field of ["securityReviewed","lifecycleScriptsReviewed","licensesReviewed","rollbackTested"])
      if(approval[field]!==true)errors.push(`P180_${field.toUpperCase()}_MISSING`);
  }
  return {status:errors.length?"BLOCKED":"PROVENANCE_COMPLETE_PENDING_RESOLUTION_REVIEW",lockfileSha256:lockHash,errors};
}
export function buildResolutionInventory(parsed){
  return Object.entries(parsed.packages).map(([key,value])=>({
    key,version:value.version||null,resolution:value.resolution||null,
    hasIntegrity:!!(value.resolution&&typeof value.resolution==="object"&&value.resolution.integrity),
    peerDependencies:value.peerDependencies||null
  })).sort((a,b)=>a.key.localeCompare(b.key));
}
