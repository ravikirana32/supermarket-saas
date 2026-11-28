import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
export const sha256=b=>crypto.createHash("sha256").update(b).digest("hex");
export const canonicalManifestDigest=(rootDir, paths)=>{
  const rows=paths.map(p=>`${p}  ${sha256(fs.readFileSync(path.join(rootDir,p)))}`);
  return sha256(rows.join("\n")+"\n");
};
export function reviewLockfileState({lockfilePresent, receipt, authorization, lockfileSha256, manifestDigest, inventoryFileSha256, p182ApprovalSha256, p180Approval}){
  const issues=[];
  if(!lockfilePresent) issues.push("REAL_LOCKFILE_MISSING");
  if(!receipt) issues.push("GENERATION_RECEIPT_MISSING");
  if(!authorization) issues.push("OWNER_GENERATION_AUTHORIZATION_MISSING");
  if(receipt){
    if(receipt.outcome!=="GENERATED_PENDING_REVIEW") issues.push("GENERATION_RECEIPT_NOT_SUCCESSFUL_PENDING_REVIEW");
    if(receipt.lockfileSha256!==lockfileSha256) issues.push("RECEIPT_LOCKFILE_HASH_MISMATCH");
    if(receipt.packageManager!=="pnpm@10.0.0") issues.push("RECEIPT_PACKAGE_MANAGER_MISMATCH");
    if(receipt.lifecycleScripts!=="DISABLED") issues.push("LIFECYCLE_SCRIPTS_NOT_CONFIRMED_DISABLED");
    if(receipt.authorizationSha256!==authorization?.fileSha256) issues.push("RECEIPT_AUTHORIZATION_HASH_MISMATCH");
    if(receipt.dependencyInventorySha256!==inventoryFileSha256) issues.push("RECEIPT_INVENTORY_HASH_MISMATCH");
  }
  if(authorization){
    if(authorization.status!=="AUTHORIZED") issues.push("AUTHORIZATION_NOT_APPROVED");
    if(authorization.packageManifestsSha256!==manifestDigest) issues.push("PACKAGE_MANIFESTS_CHANGED_AFTER_AUTHORIZATION");
    if(authorization.networkAccessApproved!==true) issues.push("NETWORK_APPROVAL_MISSING");
    if(authorization.rollbackPlanConfirmed!==true) issues.push("ROLLBACK_CONFIRMATION_MISSING");
  }
  if(!p182ApprovalSha256) issues.push("P182_APPROVAL_MISSING");
  if(!p180Approval || p180Approval.status!=="APPROVED") issues.push("P180_LOCKFILE_APPROVAL_MISSING");
  return {status:issues.length?"BLOCKED":"READY_FOR_INSTALL_PREFLIGHT",issues};
}
