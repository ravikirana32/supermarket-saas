import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [apiPkg,rootPkg,probe,prior,runbook,phase] = await Promise.all([
  read('../package.json'),read('../../../package.json'),read('./notification-oncall-p130-responder-execution-contract-probe.mjs'),
  read('./verify-p129-oncall-escalation-policies.mjs'),read('../../../docs/runbooks/notification-oncall-health-escalation-policies.md'),
  read('../../../docs/phase-details/P130-GR7-RESPONDER-EXECUTION.md')
]);
const api=JSON.parse(apiPkg),root=JSON.parse(rootPkg);
const checks=[
  [api.scripts['test:notification-oncall-p130-responder-execution-contract'] && root.scripts['test:notification-oncall-p130-responder-execution-contract'],'API/root contract commands'],
  [api.scripts['verify:p130-oncall-responder-execution'] && root.scripts['verify:p130-oncall-responder-execution'],'API/root verifier commands'],
  [probe.includes('P130 responder execution contract'),'P130 contract probe'],
  [prior.includes('P129 escalation policy contract'),'P129 regression verifier retained'],
  [runbook.includes('reject the incident') && runbook.includes('uncovered'),'operator runbook updated'],
  [phase.includes('GAP-108 remains PARTIAL') && phase.includes('P130'),'phase detail and gap-status guard']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P130 source integration: ${checks.length}/${checks.length} PASS`);
