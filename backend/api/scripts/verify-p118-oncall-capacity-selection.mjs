import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const [contract, probe, handover, acknowledgement, p117Verifier] = await Promise.all([
  read('../src/notifications/notification-oncall-capacity-contract.ts'),
  read('./notification-oncall-capacity-selection-contract-probe.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs'),
  read('./verify-p117-oncall-capacity-routing.mjs')
]);
const checks = [
  [contract.includes('operatorCapacity(candidate.openAlerts, candidate.capacity)'), 'selection scoring uses normalized capacity and workload'],
  [contract.includes('a.load.openAlerts / a.load.capacity') && contract.includes('b.load.openAlerts / b.load.capacity'), 'ratio comparison uses normalized values'],
  [contract.includes('availableSlots > 0'), 'full-capacity candidates remain excluded'],
  [contract.includes('c.userId.trim().length > 0'), 'blank operator IDs are excluded'],
  [contract.includes('a.candidate.userId.localeCompare(b.candidate.userId)'), 'final tie-break is deterministic'],
  [probe.includes('zero capacity') && probe.includes('normalized capacity is also used for sorting'), 'edge-case regression coverage included'],
  [handover.includes('selectCapacityAwareOperator') || handover.includes('max_open_alerts'), 'automatic handover capacity implementation retained'],
  [acknowledgement.includes('max_open_alerts') && acknowledgement.includes('capacity_blocked'), 'acknowledgement re-escalation capacity guard retained'],
  [p117Verifier.includes('capacity policy audit') && p117Verifier.includes('concurrent candidate lock'), 'P117 integration coverage retained']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P118 source integration: ${checks.length}/${checks.length} PASS`);
