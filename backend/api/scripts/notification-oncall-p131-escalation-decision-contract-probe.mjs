import assert from 'node:assert/strict';
import { isEscalationLimitReached, orderedEligibleCandidates } from './notification-oncall-escalation-decision.mjs';
import { readFile } from 'node:fs/promises';
const worker = await readFile(new URL('./notification-oncall-health-incident-escalation-worker.mjs', import.meta.url), 'utf8');
const routes = await readFile(new URL('../src/platform/routes.ts', import.meta.url), 'utf8');
const cases = [
  [isEscalationLimitReached(3, 3), 'exact maximum is terminal'],
  [isEscalationLimitReached(4, 3), 'over-maximum is terminal'],
  [!isEscalationLimitReached(2, 3), 'below maximum can advance'],
  [isEscalationLimitReached(0, 0), 'zero escalation budget is terminal'],
  [JSON.stringify(orderedEligibleCandidates(['b','x','b','p'], new Set(['x']), 'owner')) === JSON.stringify(['b','p']), 'candidate ladder deduplicates and skips attempts/current owner'],
  [JSON.stringify(orderedEligibleCandidates(['p','b','p'], new Set(['p']))) === JSON.stringify(['b']), 'previously attempted responder is never retried'],
  [JSON.stringify(orderedEligibleCandidates([null,'', 'u'], new Set())) === JSON.stringify(['u']), 'empty responder slots are ignored'],
  [worker.includes('uncovered:max-escalations:') && worker.includes('Maximum configured escalation count has been reached'), 'maximum exhaustion creates idempotent uncovered evidence'],
  [!worker.includes('f.escalation_count < p.max_escalations'), 'due incidents are not filtered out before exhaustion handling'],
  [routes.includes('INCIDENT_OWNER_NOT_ELIGIBLE_OR_OFF_SCHEDULE') && routes.includes('require_oncall_schedule'), 'manual assignment enforces policy-required active schedule'],
  [routes.includes('rejected:${Number(finding.responderLevel??0)}:${req.auth!.userId}'), 'rejection event key is stable per responder level and owner']
];
for (const [ok, label] of cases) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P131 escalation decision contract: ${cases.length}/${cases.length} PASS`);
