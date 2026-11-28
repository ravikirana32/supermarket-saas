#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const inventoryPath=path.join(root,"artifacts/p182-dependency-review-inventory.json");
const approvalPath=path.join(root,"artifacts/p182-dependency-review-approval.json");
const hash=(p)=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const errors=[];
if(!fs.existsSync(inventoryPath)) errors.push("P182 dependency inventory is missing");
if(!fs.existsSync(approvalPath)) errors.push("P182 human dependency review approval is missing");
let inventory,approval;
try { if(fs.existsSync(inventoryPath)) inventory=JSON.parse(fs.readFileSync(inventoryPath,"utf8")); } catch { errors.push("P182 inventory JSON is invalid"); }
try { if(fs.existsSync(approvalPath)) approval=JSON.parse(fs.readFileSync(approvalPath,"utf8")); } catch { errors.push("P182 approval JSON is invalid"); }
if(inventory && approval) {
  if(approval.reviewStatus!=="approved") errors.push("reviewStatus must be approved");
  for(const k of ["reviewedBy","reviewedAt","changeReference"]) if(typeof approval[k]!=="string"||!approval[k].trim()) errors.push(`${k} is required`);
  if(!/^\d{4}-\d{2}-\d{2}T/.test(approval.reviewedAt??"")) errors.push("reviewedAt must be ISO-8601");
  if(approval.inventorySha256!==inventory.inventorySha256) errors.push("Approval is not bound to current dependency inventory");
  if(approval.inventorySha256!==hash(inventoryPath) && approval.inventoryFileSha256!==hash(inventoryPath))
    errors.push("inventory file SHA-256 does not match approval evidence");
  const decisionRows = approval.decisions;
  if (!Array.isArray(decisionRows)) errors.push("decisions must be an array");
  const decisions = new Map();
  for (const row of Array.isArray(decisionRows) ? decisionRows : []) {
    if (!row || typeof row.package !== "string" || !row.package.trim()) {
      errors.push("Every decision must include a package name");
      continue;
    }
    if (decisions.has(row.package)) errors.push(`Duplicate dependency decision: ${row.package}`);
    decisions.set(row.package, row);
  }
  for(const drift of inventory.sharedDependencySpecDrifts??[]) {
    const d=decisions.get(drift.name);
    if(!d) { errors.push(`Missing decision for ${drift.name}`); continue; }
    if(typeof d.decision!=="string"||!d.decision.trim()) errors.push(`Decision rationale missing for ${drift.name}`);
    if(!["align","retain-with-rationale","defer"].includes(d.action)) errors.push(`Invalid action for ${drift.name}`);
    if(d.action==="defer") errors.push(`Unresolved dependency drift deferred: ${drift.name}`);
    if(d.action==="align" && (!d.selectedSpec || !drift.distinctSpecs.includes(d.selectedSpec)))
      errors.push(`Selected spec for ${drift.name} must be one of the currently declared specs; manifest change requires a new inventory`);
    if(d.action==="retain-with-rationale") {
      if(!Array.isArray(d.workspaceRationale))
        errors.push(`retain-with-rationale for ${drift.name} requires workspaceRationale entries`);
      else {
        const expectedWorkspaces=[...new Set((drift.declarations??[]).map(x=>x.package))].sort();
        const actualWorkspaces=d.workspaceRationale.map(x=>x?.workspace).filter(x=>typeof x==="string").sort();
        if(actualWorkspaces.length!==expectedWorkspaces.length || new Set(actualWorkspaces).size!==actualWorkspaces.length ||
          expectedWorkspaces.some((name,i)=>actualWorkspaces[i]!==name))
          errors.push(`retain-with-rationale for ${drift.name} must contain exactly one rationale for each affected workspace: ${expectedWorkspaces.join(", ")}`);
        if(d.workspaceRationale.some(x => !x || typeof x.workspace !== "string" || !x.workspace.trim() || typeof x.rationale !== "string" || !x.rationale.trim()))
          errors.push(`Workspace rationale entries for ${drift.name} must include workspace and rationale`);
      }
    }
  }
  if(decisions.size!==(inventory.sharedDependencySpecDrifts??[]).length) errors.push("Approval contains missing or unexpected dependency decisions");
}
const result={phase:"P182",status:errors.length?"BLOCKED":"PASS",inventoryPresent:!!inventory,approvalPresent:!!approval,driftCount:inventory?.sharedDependencySpecDrifts?.length??null,errors};
console.log(JSON.stringify(result,null,2));
process.exit(errors.length?2:0);
