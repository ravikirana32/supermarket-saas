import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const hex=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const iso=s=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&/^\d{4}-\d\d-\d\dT/.test(s);
export const sha256File=p=>sha(fs.readFileSync(p));
export function canonicalPackageKey(p){return `${p.name}@${p.version}${p.peerContext?`#${p.peerContext}`:""}`}
export function validateWorkspaceInstallAttestation({attestation,expectedPackages,observedPackages,expectedBindings,now="2026-11-27T00:00:00Z"}){
 const errors=[],warnings=[];
 if(!attestation||typeof attestation!=="object")return {status:"BLOCKED",errors:["INSTALL_ATTESTATION_MISSING"],warnings};
 for(const k of ["attestationId","workspace","executedBy","changeReference","startedAt","completedAt","packageManager","command","lockfileSha256","packageManifestsSha256","generationReceiptSha256","installReceiptSha256","environmentFingerprintSha256"])if(typeof attestation[k]!=="string"||!attestation[k].trim())errors.push(`ATTESTATION_FIELD_REQUIRED:${k}`);
 if(attestation.status!=="SUCCESS")errors.push("INSTALL_ATTESTATION_NOT_SUCCESS");
 if(attestation.packageManager!=="pnpm@10.0.0")errors.push("INSTALL_ATTESTATION_PACKAGE_MANAGER_INVALID");
 if(attestation.command!=="pnpm install --frozen-lockfile --ignore-scripts")errors.push("INSTALL_ATTESTATION_COMMAND_INVALID");
 if(attestation.lifecycleScriptsEnabled!==false)errors.push("INSTALL_ATTESTATION_LIFECYCLE_SCRIPTS_ENABLED");
 if(!iso(attestation.startedAt)||!iso(attestation.completedAt)||Date.parse(attestation.completedAt)<Date.parse(attestation.startedAt)||Date.parse(attestation.completedAt)>Date.parse(now))errors.push("INSTALL_ATTESTATION_TIME_INVALID");
 for(const k of ["lockfileSha256","packageManifestsSha256","generationReceiptSha256","installReceiptSha256","environmentFingerprintSha256"])if(!hex(attestation[k]))errors.push(`ATTESTATION_DIGEST_INVALID:${k}`);
 if(expectedBindings)for(const [k,v] of Object.entries(expectedBindings))if(attestation[k]!==v)errors.push(`ATTESTATION_BINDING_MISMATCH:${k}`);
 const expected=new Map(),observed=new Map();
 for(const p of expectedPackages||[]){if(!p?.name||!p?.version){errors.push("EXPECTED_PACKAGE_IDENTITY_INVALID");continue;}const k=canonicalPackageKey(p);if(expected.has(k))errors.push(`EXPECTED_PACKAGE_DUPLICATE:${k}`);expected.set(k,p);}
 for(const p of observedPackages||[]){if(!p?.name||!p?.version){errors.push("OBSERVED_PACKAGE_IDENTITY_INVALID");continue;}const k=canonicalPackageKey(p);if(observed.has(k))errors.push(`OBSERVED_PACKAGE_DUPLICATE:${k}`);observed.set(k,p);}
 for(const k of expected.keys())if(!observed.has(k))errors.push(`INSTALLED_PACKAGE_MISSING:${k}`);
 for(const k of observed.keys())if(!expected.has(k))errors.push(`INSTALLED_PACKAGE_UNEXPECTED:${k}`);
 for(const [k,e] of expected){const o=observed.get(k);if(!o)continue;if(e.integrity&&o.integrity!==e.integrity)errors.push(`PACKAGE_INTEGRITY_MISMATCH:${k}`);if(e.resolved&&o.resolved&&e.resolved!==o.resolved)errors.push(`PACKAGE_RESOLUTION_MISMATCH:${k}`);}
 return {status:errors.length?"BLOCKED":"WORKSPACE_INSTALL_ATTESTATION_VALID",errors,warnings,expectedPackageCount:expected.size,observedPackageCount:observed.size};
}
export function validateArtifactManifest({manifest,root=".",expectedBindings,now="2026-11-27T00:00:00Z"}){
 const errors=[],entries=manifest?.artifacts;
 if(!manifest||typeof manifest!=="object")return {status:"BLOCKED",errors:["ARTIFACT_MANIFEST_MISSING"],verified:0};
 for(const k of ["manifestId","workspace","createdBy","changeReference","createdAt","buildReceiptSha256","installReceiptSha256","packageManifestsSha256","environmentFingerprintSha256"])if(typeof manifest[k]!=="string"||!manifest[k].trim())errors.push(`ARTIFACT_MANIFEST_FIELD_REQUIRED:${k}`);
 if(manifest.status!=="CAPTURED")errors.push("ARTIFACT_MANIFEST_NOT_CAPTURED");
 if(!iso(manifest.createdAt)||Date.parse(manifest.createdAt)>Date.parse(now))errors.push("ARTIFACT_MANIFEST_TIMESTAMP_INVALID");
 for(const k of ["buildReceiptSha256","installReceiptSha256","packageManifestsSha256","environmentFingerprintSha256"])if(!hex(manifest[k]))errors.push(`ARTIFACT_MANIFEST_DIGEST_INVALID:${k}`);
 if(expectedBindings)for(const [k,v] of Object.entries(expectedBindings))if(manifest[k]!==v)errors.push(`ARTIFACT_MANIFEST_BINDING_MISMATCH:${k}`);
 if(!Array.isArray(entries)||!entries.length)errors.push("ARTIFACT_ENTRIES_REQUIRED");
 const seen=new Set();let verified=0;
 for(const a of entries||[]){
  if(!a||typeof a.path!=="string"||!a.path.trim()){errors.push("ARTIFACT_PATH_REQUIRED");continue;}
  const rel=a.path.replace(/\\/g,"/");
  if(path.isAbsolute(rel)||rel.split("/").includes("..")){errors.push(`ARTIFACT_PATH_UNSAFE:${rel}`);continue;}
  if(seen.has(rel))errors.push(`ARTIFACT_PATH_DUPLICATE:${rel}`);seen.add(rel);
  if(!hex(a.sha256))errors.push(`ARTIFACT_HASH_INVALID:${rel}`);
  if(!Number.isSafeInteger(a.sizeBytes)||a.sizeBytes<0)errors.push(`ARTIFACT_SIZE_INVALID:${rel}`);
  const full=path.resolve(root,rel),base=path.resolve(root)+path.sep;
  if(!full.startsWith(base)){errors.push(`ARTIFACT_PATH_ESCAPE:${rel}`);continue;}
  if(!fs.existsSync(full)||!fs.statSync(full).isFile()){errors.push(`ARTIFACT_MISSING:${rel}`);continue;}
  if(fs.lstatSync(full).isSymbolicLink()){errors.push(`ARTIFACT_SYMLINK_REJECTED:${rel}`);continue;}
  if(hex(a.sha256)&&sha256File(full)!==a.sha256)errors.push(`ARTIFACT_HASH_MISMATCH:${rel}`);
  if(Number.isSafeInteger(a.sizeBytes)&&fs.statSync(full).size!==a.sizeBytes)errors.push(`ARTIFACT_SIZE_MISMATCH:${rel}`);
  if(fs.existsSync(full)&&fs.statSync(full).isFile()&&!fs.lstatSync(full).isSymbolicLink()&&hex(a.sha256)&&sha256File(full)===a.sha256&&fs.statSync(full).size===a.sizeBytes)verified++;
 }
 return {status:errors.length?"BLOCKED":"BUILD_ARTIFACT_MANIFEST_VALID",errors,verified,declared:entries?.length||0};
}
export function auditP199({root=".",now="2026-11-27T00:00:00Z"}={}){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8")),exists=p=>fs.existsSync(path.join(root,p));
 const blockers=[],checks={};
 const paths={inventory:"artifacts/p182-dependency-review-inventory.json",ledger:"artifacts/p196-dependency-decision-ledger.json",
  generation:"artifacts/p198-lockfile-generation-receipt.json",install:"artifacts/p198-frozen-install-receipt.json",build:"artifacts/p198-build-evidence-receipt.json",
  lock:"pnpm-lock.yaml",installAttestation:"artifacts/p199-workspace-install-attestation.json",expected:"artifacts/p199-expected-package-inventory.json",
  observed:"artifacts/p199-observed-package-inventory.json",artifactManifest:"artifacts/p199-build-artifact-manifest.json"};
 for(const [k,p] of Object.entries(paths))checks[`${k}Present`]=exists(p);
 const needed=["inventory","ledger","generation","install","build","lock","installAttestation","expected","observed","artifactManifest"];
 for(const k of needed)if(!checks[`${k}Present`])blockers.push(`${k.toUpperCase()}_MISSING`);
 if(needed.some(k=>!checks[`${k}Present`]))return {phase:"P199",status:"BLOCKED",checks,blockers,execution:{registryAccess:false,lockfileWrite:false,installation:false,build:false}};
 const inv=read(paths.inventory),ledger=read(paths.ledger),gen=read(paths.generation),install=read(paths.install),build=read(paths.build);
 const att=read(paths.installAttestation),expected=read(paths.expected),observed=read(paths.observed),manifest=read(paths.artifactManifest);
 const invHash=sha256File(path.join(root,paths.inventory)),ledgerHash=sha256File(path.join(root,paths.ledger)),lockHash=sha256File(path.join(root,paths.lock));
 checks.dependencyLedgerBinding=ledger.inventoryFileSha256===invHash&&ledger.inventorySemanticSha256===inv.inventorySha256;
 if(!checks.dependencyLedgerBinding)blockers.push("DEPENDENCY_LEDGER_STALE");
 checks.lockfileGenerationBinding=gen.lockfileSha256===lockHash&&gen.status==="GENERATED";
 if(!checks.lockfileGenerationBinding)blockers.push("LOCKFILE_GENERATION_RECEIPT_INVALID");
 checks.frozenInstallReceipt=install.status==="SUCCESS"&&install.lockfileSha256===lockHash;
 if(!checks.frozenInstallReceipt)blockers.push("FROZEN_INSTALL_RECEIPT_INVALID");
 checks.workspaceInstallAttestation=validateWorkspaceInstallAttestation({attestation:att,expectedPackages:expected.packages,observedPackages:observed.packages,expectedBindings:{
  lockfileSha256:lockHash,packageManifestsSha256:install.packageManifestsSha256,generationReceiptSha256:sha256File(path.join(root,paths.generation)),installReceiptSha256:sha256File(path.join(root,paths.install))
 },now});
 if(checks.workspaceInstallAttestation.status!=="WORKSPACE_INSTALL_ATTESTATION_VALID")blockers.push(...checks.workspaceInstallAttestation.errors);
 checks.buildReceipt=build.status==="SUCCESS"&&build.installReceiptSha256===sha256File(path.join(root,paths.install));
 if(!checks.buildReceipt)blockers.push("BUILD_RECEIPT_INVALID");
 checks.artifactManifest=validateArtifactManifest({manifest,root,expectedBindings:{
  buildReceiptSha256:sha256File(path.join(root,paths.build)),installReceiptSha256:sha256File(path.join(root,paths.install)),
  packageManifestsSha256:install.packageManifestsSha256,environmentFingerprintSha256:install.environmentFingerprintSha256
 },now});
 if(checks.artifactManifest.status!=="BUILD_ARTIFACT_MANIFEST_VALID")blockers.push(...checks.artifactManifest.errors);
 return {phase:"P199",status:blockers.length?"BLOCKED":"WORKSPACE_INSTALL_AND_ARTIFACT_PROVENANCE_VALID",evaluatedAt:now,
  bindings:{dependencyInventorySha256:invHash,dependencyDecisionLedgerSha256:ledgerHash,lockfileSha256:lockHash},
  checks,blockers:[...new Set(blockers)],execution:{registryAccess:false,lockfileWrite:false,installation:false,build:false},
  note:"Attestation and artifact validation only. This audit never executes package installation, registry access or builds."};
}
