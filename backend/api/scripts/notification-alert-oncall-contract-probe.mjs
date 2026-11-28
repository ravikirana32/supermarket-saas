import assert from 'node:assert/strict';
import { selectOnCallOperator, isValidCoverageWindow } from '../src/notifications/notification-alert-oncall-contract.ts';
const cases = [
 ['primary wins', {primary:{userId:'p',active:true,authorized:true},backup:{userId:'b',active:true,authorized:true}}, {userId:'p',source:'primary'}],
 ['inactive primary uses backup', {primary:{userId:'p',active:false,authorized:true},backup:{userId:'b',active:true,authorized:true}}, {userId:'b',source:'backup'}],
 ['unauthorized primary uses backup', {primary:{userId:'p',active:true,authorized:false},backup:{userId:'b',active:true,authorized:true}}, {userId:'b',source:'backup'}],
 ['inactive backup rejected', {primary:{userId:'p',active:false,authorized:true},backup:{userId:'b',active:false,authorized:true}}, null],
 ['unauthorized backup rejected', {primary:{userId:'p',active:false,authorized:true},backup:{userId:'b',active:true,authorized:false}}, null],
 ['no coverage', null, null],
 ['undefined coverage', undefined, null],
];
for (const [name,input,expected] of cases) assert.deepEqual(selectOnCallOperator(input),expected,name);
assert.equal(isValidCoverageWindow('2026-11-26T08:00:00+05:30','2026-11-26T16:00:00+05:30','Asia/Kolkata'),true);
assert.equal(isValidCoverageWindow('2026-11-26T16:00:00Z','2026-11-26T08:00:00Z','UTC'),false);
assert.equal(isValidCoverageWindow('not-a-date','2026-11-26T16:00:00Z','UTC'),false);
assert.equal(isValidCoverageWindow('2026-11-26T08:00:00Z','2026-11-26T16:00:00Z','Mars/Olympus'),false);
console.log('P112 on-call contract: 11/11 PASS');
