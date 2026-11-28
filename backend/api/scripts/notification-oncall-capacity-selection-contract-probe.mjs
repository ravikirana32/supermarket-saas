import assert from 'node:assert/strict';
import { operatorCapacity, selectCapacityAwareOperator } from '../src/notifications/notification-oncall-capacity-contract.ts';

const cases = [
  ['normal utilization', () => assert.deepEqual(operatorCapacity(3,5),{openAlerts:3,capacity:5,utilizationPercent:60,availableSlots:2,overloaded:false})],
  ['at capacity is overloaded', () => assert.equal(operatorCapacity(5,5).overloaded,true)],
  ['above capacity is overloaded', () => assert.equal(operatorCapacity(7,5).overloaded,true)],
  ['negative workload normalizes to zero', () => assert.equal(operatorCapacity(-2,5).openAlerts,0)],
  ['zero capacity clamps to one', () => assert.equal(operatorCapacity(0,0).capacity,1)],
  ['negative capacity clamps to one', () => assert.equal(operatorCapacity(0,-4).capacity,1)],
  ['non-finite capacity uses default', () => assert.equal(operatorCapacity(0,Number.NaN).capacity,5)],
  ['capacity is bounded to one hundred', () => assert.equal(operatorCapacity(0,1000).capacity,100)],
  ['least-loaded ratio wins', () => assert.equal(selectCapacityAwareOperator([{userId:'p',source:'primary',openAlerts:4,capacity:5},{userId:'b',source:'backup',openAlerts:1,capacity:5}]).userId,'b')],
  ['full candidates are excluded', () => assert.equal(selectCapacityAwareOperator([{userId:'p',source:'primary',openAlerts:5,capacity:5},{userId:'b',source:'backup',openAlerts:5,capacity:5}]),null)],
  ['primary wins exact tie', () => assert.equal(selectCapacityAwareOperator([{userId:'b',source:'backup',openAlerts:1,capacity:5},{userId:'p',source:'primary',openAlerts:1,capacity:5}]).userId,'p')],
  ['ineligible candidates are excluded', () => assert.equal(selectCapacityAwareOperator([{userId:'x',source:'primary',openAlerts:0,capacity:5,eligible:false}]),null)],
  ['blank user identifiers are excluded', () => assert.equal(selectCapacityAwareOperator([{userId:' ',source:'primary',openAlerts:0,capacity:5}]),null)],
  ['normalized capacity is also used for sorting', () => assert.equal(selectCapacityAwareOperator([{userId:'zero-cap',source:'primary',openAlerts:0,capacity:0},{userId:'normal',source:'backup',openAlerts:1,capacity:5}]).userId,'zero-cap')],
  ['normalized workload is used for sorting', () => assert.equal(selectCapacityAwareOperator([{userId:'negative-load',source:'backup',openAlerts:-10,capacity:5},{userId:'zero-load',source:'primary',openAlerts:0,capacity:5}]).userId,'zero-load')],
  ['user ID provides deterministic final tie-break', () => assert.equal(selectCapacityAwareOperator([{userId:'z-user',source:'backup',openAlerts:1,capacity:5},{userId:'a-user',source:'backup',openAlerts:1,capacity:5}]).userId,'a-user')],
];
for (const [name, run] of cases) { run(); console.log(`PASS ${name}`); }
console.log(`P118 capacity selection contract: ${cases.length}/${cases.length} PASS`);
