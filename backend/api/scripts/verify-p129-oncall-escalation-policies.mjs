import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [pkg,rootPkg,probe,previous,runbook,phase] = await Promise.all([
  read('../package.json'),read('../../../package.json'),read('./notification-oncall-p129-escalation-policy-contract-probe.mjs'),
  read('./verify-p128-oncall-health-incidents.mjs'),read('../../../docs/runbooks/notification-oncall-health-escalation-policies.md'),
  read('../../../docs/phase-details/P129-GR7-ESCALATION-POLICIES.md')
]);
const api=JSON.parse(pkg),root=JSON.parse(rootPkg);
const checks=[
  [api.scripts['test:notification-oncall-p129-escalation-policy-contract'] && root.scripts['test:notification-oncall-p129-escalation-policy-contract'],'API/root contract commands'],
  [api.scripts['verify:p129-oncall-escalation-policies'] && root.scripts['verify:p129-oncall-escalation-policies'],'API/root source verifier commands'],
  [probe.includes('P129 escalation policy contract') && probe.includes('responder ladder'),'P129 contract probe'],
  [probe.includes('revalidates active platform users'),'active responder runtime validation'],
  [previous.includes('P128 health incident contract'),'P128 regression verifier retained'],
  [runbook.includes('does not dispatch customer notifications') && runbook.includes('ONCALL_HEALTH_ESCALATION_BATCH_SIZE'),'operator runbook'],
  [phase.includes('P129') && phase.includes('GAP-108 remains PARTIAL'),'phase detail and gap guard']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P129 source integration: ${checks.length}/${checks.length} PASS`);
