import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const REQUIRED_WORKSPACES = [
  { id:"root", path:"package.json", label:"Root workspace" },
  { id:"api", path:"backend/api/package.json", label:"Backend API" },
  { id:"superadmin", path:"apps/superadmin/package.json", label:"Superadmin" },
  { id:"storefront", path:"apps/storefront/package.json", label:"Storefront" },
  { id:"pos-desktop", path:"apps/pos-desktop/package.json", label:"POS desktop" },
  { id:"customer-mobile", path:"apps/customer-mobile/package.json", label:"Customer mobile" }
];
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const readJson = p => { try { return JSON.parse(fs.readFileSync(p,"utf8")); } catch { return null; } };
export function buildEvidenceMatrix(root, options={}) {
  const files = options.files || {
    lockfile:"pnpm-lock.yaml",
    generation:"artifacts/p198-lockfile-generation-receipt.json",
    install:"artifacts/p198-frozen-install-receipt.json",
    build:"artifacts/p198-build-evidence-receipt.json",
    attestation:"artifacts/p199-workspace-install-attestation.json",
    artifactManifest:"artifacts/p199-build-artifact-manifest.json",
    inventory:"artifacts/p199-observed-package-inventory.json"
  };
  const packageRows = REQUIRED_WORKSPACES.map(w => {
    const p=path.join(root,w.path), exists=fs.existsSync(p);
    let parsed=null, digest=null, error=null;
    if (exists) { try { const b=fs.readFileSync(p); digest=sha(b); parsed=JSON.parse(b.toString("utf8")); } catch(e) { error=e.message; } }
    return { ...w, present:exists, validJson:!!parsed, name:parsed?.name || null, version:parsed?.version || null, digest, error };
  });
  const evidence = Object.entries(files).map(([kind,rel]) => {
    const p=path.join(root,rel), present=fs.existsSync(p), doc=present?readJson(p):null;
    const status=!present?"MISSING":!doc?"INVALID_JSON":(doc.status==="PASS"||doc.status==="passed"||doc.status==="complete"||doc.completed===true)?"PASS":"PRESENT_UNVERIFIED";
    return { kind, path:rel, present, status, digest:present?sha(fs.readFileSync(p)):null, declaredStatus:doc?.status||null };
  });
  const blockers=[];
  for(const r of packageRows) { if(!r.present) blockers.push({code:"PACKAGE_MANIFEST_MISSING",workspace:r.id,path:r.path}); else if(!r.validJson) blockers.push({code:"PACKAGE_MANIFEST_INVALID",workspace:r.id,path:r.path}); }
  for(const e of evidence) if(e.status!=="PASS") blockers.push({code:`${e.kind.toUpperCase()}_${e.status}`,path:e.path});
  const allManifestsValid=packageRows.length===6&&packageRows.every(x=>x.present&&x.validJson);
  const evidencePass=evidence.every(x=>x.status==="PASS");
  const readiness=allManifestsValid&&evidencePass&&blockers.length===0?"READY":"BLOCKED";
  const score=Math.round((packageRows.filter(x=>x.present&&x.validJson).length/6*30)+(evidence.filter(x=>x.status==="PASS").length/evidence.length*70));
  return { schemaVersion:1, generatedAt:options.generatedAt||null, baseline:"P199", workspaces:packageRows, evidence, summary:{workspaceCount:6,validWorkspaceCount:packageRows.filter(x=>x.present&&x.validJson).length,evidenceCount:evidence.length,passedEvidenceCount:evidence.filter(x=>x.status==="PASS").length,blockerCount:blockers.length,score,readiness}, blockers };
}
export function validateMatrix(m) {
  const errors=[];
  if(!m||m.schemaVersion!==1) errors.push("SCHEMA_VERSION_INVALID");
  if(m?.workspaces?.length!==6) errors.push("WORKSPACE_ROW_COUNT_INVALID");
  if(m?.summary?.readiness==="READY" && (m.blockers?.length || m.summary.blockerCount)) errors.push("READY_WITH_BLOCKERS");
  if(m?.summary?.readiness==="READY" && m.summary.score!==100) errors.push("READY_WITH_INCOMPLETE_SCORE");
  if(m?.summary?.blockerCount!==(m?.blockers?.length??-1)) errors.push("BLOCKER_COUNT_MISMATCH");
  return { valid:errors.length===0, errors };
}
export function ownerHandoffChecklist(matrix) {
  const ready=matrix.summary.readiness==="READY";
  return [
    {id:"owner-lockfile-approval",label:"Owner approves the exact pnpm lockfile generation inputs",status:"PENDING"},
    {id:"lockfile-committed",label:"pnpm-lock.yaml is generated, reviewed and committed",status:"PENDING"},
    {id:"frozen-install",label:"Frozen install receipt is produced from the approved lockfile",status:"PENDING"},
    {id:"workspace-inventory",label:"Observed package inventory matches the expected inventory",status:"PENDING"},
    {id:"build-receipts",label:"All six workspace build receipts and artifact hashes are verified",status:"PENDING"},
    {id:"security-review",label:"Security and license review evidence is attached",status:"PENDING"},
    {id:"owner-signoff",label:"Named release owner records dated sign-off",status:"PENDING"},
    {id:"release-gate",label:"Release gate is READY with zero blockers",status:ready?"READY":"BLOCKED"}
  ];
}
