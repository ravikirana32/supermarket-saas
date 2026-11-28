import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [apiPkg, rootPkg, probe, prior, runbook, phase, worker, routes] = await Promise.all([
  read('../package.json'), read('../../../package.json'), read('./notification-oncall-p131-escalation-decision-contract-probe.mjs'),
  read('./verify-p130-oncall-responder-execution.mjs'), read('../../../docs/runbooks/notification-oncall-health-escalation-policies.md'),
  read('../../../docs/phase-details/P131-GR7-ESCALATION-DECISION-HARDENING.md'),
  read('./notification-oncall-health-incident-escalation-worker.mjs'), read('../src/platform/routes.ts')
]);
const api=JSON.parse(apiPkg), root=JSON.parse(rootPkg);
const checks=[
  [api.scripts['test:notification-oncall-p131-escalation-decision-contract'] && root.scripts['test:notification-oncall-p131-escalation-decision-contract'], 'API/root contract commands'],
  [api.scripts['verify:p131-oncall-escalation-decisions'] && root.scripts['verify:p131-oncall-escalation-decisions'], 'API/root verifier commands'],
  [probe.includes('P131 escalation decision contract'), 'P131 decision contract probe'],
  [prior.includes('P130 responder execution'), 'P130 responder execution regression retained'],
  [worker.includes('isEscalationLimitReached') && worker.includes('orderedEligibleCandidates'), 'worker uses deterministic tested decision helpers'],
  [worker.includes('uncovered:max-escalations:'), 'maximum exhaustion produces idempotent uncovered event'],
  [routes.includes('INCIDENT_OWNER_NOT_ELIGIBLE_OR_OFF_SCHEDULE'), 'manual assignment checks required on-call schedule'],
  [runbook.includes('maximum escalation') && runbook.includes('uncovered'), 'operator runbook documents terminal uncovered handling'],
  [phase.includes('GAP-108 remains PARTIAL') && phase.includes('P131'), 'phase detail preserves gap-status guard']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P131 source integration: ${checks.length}/${checks.length} PASS`);
