import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const routes = await readFile(new URL('../src/platform/routes.ts', import.meta.url), 'utf8');
const panel = await readFile(new URL('../../../apps/superadmin/src/EvidenceProviderGovernancePanel.tsx', import.meta.url), 'utf8');
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };

const routeBlock = routes.slice(routes.indexOf('// GR-07 P161: authenticated evidence-provider governance operations'));
check('platform router globally requires authentication', routes.includes('platformRouter.use(requireAuth)'));
check('governance registry read uses persisted read permission', /platformRouter\.get\('\/platform\/evidence-providers\/governance',[\s\S]*?requirePlatformPermission\('platform\.evidence_provider\.governance\.read'\)/.test(routeBlock));
check('audit history read uses persisted read permission', /governance\/:providerCode\/audit',[\s\S]*?requirePlatformPermission\('platform\.evidence_provider\.governance\.read'\)/.test(routeBlock));
const sensitiveRoutes = [
  ['/platform/evidence-providers/governance', 'platform.evidence_provider.governance.manage'],
  ['/platform/evidence-providers/governance/:providerCode/sandbox-certification', 'platform.evidence_provider.governance.manage'],
  ['/platform/evidence-providers/governance/:providerCode/approval', 'platform.evidence_provider.governance.approve'],
  ['/platform/evidence-providers/governance/:providerCode/credential-rotation', 'platform.evidence_provider.governance.manage'],
  ['/platform/evidence-providers/governance/:providerCode/revoke', 'platform.evidence_provider.governance.revoke']
];
const postRoutes = [...routeBlock.matchAll(/platformRouter\.post\('([^']+)',([\s\S]*?)(?=\nplatformRouter\.(?:get|post|put|delete)|$)/g)];
for (const [path, permission] of sensitiveRoutes) {
  const route = postRoutes.find(match => match[1] === path)?.[2] ?? '';
  check(`${path} requires recent MFA and ${permission}`, route.includes('requireRecentMfa') && route.includes(`requirePlatformPermission('${permission}')`));
}
check('sensitive writes resolve actor through dedicated platform roles', routeBlock.includes("r.code IN ('platform_security','platform_operations')") && (routeBlock.match(/evidenceProviderActor\(req\.auth!\.userId\)/g) ?? []).length >= 5);
check('approval rejects duplicate actor and duplicate role', routeBlock.includes("approvals.some((x:any)=>x.actor_id===actor.id||x.actor_role===actor.role)"));
check('approval requires sandbox certification', routeBlock.includes("'SANDBOX_CERTIFICATION_REQUIRED'"));
check('approval transaction serializes on provider row', routeBlock.includes('FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE'));
check('credential rotation invalidates prior approvals', routeBlock.includes('approvalsInvalidated:true') && routeBlock.includes('DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode'));
check('credential rotation stores fingerprints rather than secret values in history', routeBlock.includes('previous_reference_fingerprint') && routeBlock.includes('next_reference_fingerprint') && routeBlock.includes('evidenceProviderHash(provider.credential_reference)'));
check('revocation clears approvals and forces production disabled', routeBlock.includes("state='revoked',production_revoked=true") && routeBlock.includes("productionEnabled:false"));
check('API responses explicitly keep production disabled', (routeBlock.match(/productionEnabled:false/g) ?? []).length >= 5);
check('Superadmin panel exposes registry, audit, dossier, certification, approval, rotation and revoke', ['Provider registry','Audit','Submit / update provider dossier','Record sandbox certification','Dual-control approval / rejection','Credential rotation','Emergency revocation'].every(x => panel.includes(x)));
check('Superadmin requests the expected authenticated governance endpoints', ['/platform/evidence-providers/governance','/audit','/sandbox-certification','/approval','/credential-rotation','/revoke'].every(x => panel.includes(x)));
check('Superadmin never asks for raw credential values', panel.includes('External credential reference') && panel.includes('Never enter credential values') && !/password|secret value/i.test(panel));
check('Superadmin confirms destructive rotation and revocation actions', panel.includes('Confirm credential reference rotation?') && panel.includes('Revoke provider governance and clear approvals?'));
check('audit panel renders approval, rotation and append-only event history', ['audit.approvals','audit.rotations','audit.events'].every(x => panel.includes(x)));
console.log(`P165 API/Superadmin acceptance source checks: ${checks.length}/${checks.length} PASS`);
