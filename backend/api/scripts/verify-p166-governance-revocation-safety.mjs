import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const routes = await readFile(new URL('../src/platform/routes.ts', import.meta.url), 'utf8');
const panel = await readFile(new URL('../../../apps/superadmin/src/EvidenceProviderGovernancePanel.tsx', import.meta.url), 'utf8');
const block = routes.slice(routes.indexOf('// GR-07 P161: authenticated evidence-provider governance operations'));
const revokeStart = block.indexOf("platformRouter.post('/platform/evidence-providers/governance/:providerCode/revoke'");
const revokeEnd = block.indexOf('\n  });', revokeStart);
const revoke = block.slice(revokeStart, revokeEnd);
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };

check('revoke endpoint is protected by recent MFA', revoke.includes('requireRecentMfa'));
check('revoke endpoint requires persisted revoke permission', revoke.includes("requirePlatformPermission('platform.evidence_provider.governance.revoke')"));
check('revoke resolves an authorized dedicated platform actor', revoke.includes('evidenceProviderActor(req.auth!.userId)') && revoke.includes('AUTHORIZED_PLATFORM_ACTOR_REQUIRED'));
check('revoke locks provider row before state mutation', /SELECT provider_code FROM public\.evidence_provider_governance[\s\S]*?FOR UPDATE/.test(revoke));
check('revoke returns explicit 404 when provider does not exist', revoke.includes("if(!providerRows.length)throw Object.assign(new Error('EVIDENCE_PROVIDER_NOT_FOUND'),{statusCode:404})"));
check('missing-provider guard occurs before governance update', revoke.indexOf('EVIDENCE_PROVIDER_NOT_FOUND') < revoke.indexOf("SET state='revoked'"));
check('revocation state and production revocation flag are persisted together', revoke.includes("SET state='revoked',production_revoked=true"));
check('revocation invalidates every prior approval', revoke.includes('DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode'));
check('revocation appends an audit event in the same transaction', revoke.includes("appendEvidenceProviderGovernanceEvent(transaction,req.params.providerCode,actor,'production_access_revoked'"));
check('revocation response explicitly keeps production disabled', revoke.includes("state:'revoked',productionEnabled:false"));
check('audit event sequence is serialized with a row lock', block.includes('ORDER BY sequence_no DESC LIMIT 1 FOR UPDATE'));
check('audit event hash chains to previous event hash', block.includes("`${previous?.event_hash??''}:${payload}`"));
check('credential rotation invalidates approvals before returning', block.includes('approvalsInvalidated:true') && block.includes('DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode'));
check('credential rotation audit stores fingerprints, not raw references', block.includes('previous_reference_fingerprint') && block.includes('next_reference_fingerprint'));
check('Superadmin destructive revoke action remains explicitly confirmed', panel.includes('Revoke provider governance and clear approvals?'));
console.log(`P166 governance revocation safety checks: ${checks.length}/${checks.length} PASS`);
