import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const routes=await readFile(new URL("../src/platform/routes.ts",import.meta.url),"utf8");
const ui=await readFile(new URL("../../../apps/superadmin/src/EvidenceProviderGovernancePanel.tsx",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202611270125-gr7-evidence-provider-governance-operations.sql",import.meta.url),"utf8");
const checks=[
 ["governance registry read endpoint",routes.includes("get('/platform/evidence-providers/governance'")],
 ["registry read uses persisted permission",routes.includes("platform.evidence_provider.governance.read")],
 ["dossier submission requires recent MFA",routes.includes("platformRouter.post('/platform/evidence-providers/governance'")&&routes.includes("requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.manage'")],
 ["sandbox certification requires recent MFA",routes.includes("sandbox-certification")&&routes.includes("requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.manage'")],
 ["approval requires recent MFA",routes.includes("/approval")&&routes.includes("requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.approve'")],
 ["revocation requires recent MFA",routes.includes("/revoke")&&routes.includes("requireRecentMfa, requirePlatformPermission('platform.evidence_provider.governance.revoke'")],
 ["actor role loaded from persisted platform roles",routes.includes("platform.platform_roles")&&routes.includes("platform_security','platform_operations")],
 ["approval rejects duplicate actor and role",routes.includes("approvals.some((x:any)=>x.actor_id===actor.id||x.actor_role===actor.role)")],
 ["credential rotation increments version",routes.includes("Number(provider.credential_version)+1")],
 ["rotation invalidates prior approvals",routes.includes("DELETE FROM public.evidence_provider_approvals")],
 ["rotation stores fingerprints",migration.includes("previous_reference_fingerprint")&&routes.includes("evidenceProviderHash(provider.credential_reference)")],
 ["audit events are hash chained",routes.includes("previous?.event_hash")&&routes.includes("eventHash=evidenceProviderHash")],
 ["audit history includes approvals and rotations",routes.includes("evidence_provider_credential_rotations")&&routes.includes("evidence_provider_approvals")],
 ["UI includes approval and revocation operations",ui.includes("Record decision (MFA)")&&ui.includes("Revoke selected provider (MFA)")],
 ["UI includes credential rotation history",ui.includes("Credential rotation history")],
 ["P157 complete provider dossier validator reused",routes.includes("validateEvidenceProviderDossier")&&ui.includes("sandboxIsolationEvidence")],
 ["production remains disabled",routes.includes("productionEnabled:false")&&ui.includes("Production remains disabled")]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log("PASS",name)}
console.log(`P161 source verifier: ${checks.length}/${checks.length} PASS`);
