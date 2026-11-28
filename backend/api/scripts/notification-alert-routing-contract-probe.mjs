import assert from 'node:assert/strict';
import { assignmentEvent, canAssignAlert, routingRuleValid, unassignedAttention } from '../src/notifications/notification-alert-routing-contract.ts';
const cases=[
 ['initial assignment',assignmentEvent(null,'u1',false),'assigned'],
 ['same owner remains assignment',assignmentEvent('u1','u1',false),'assigned'],
 ['owner change is reassignment',assignmentEvent('u1','u2',false),'reassigned'],
 ['explicit handover is recorded',assignmentEvent('u1','u2',true),'handover'],
 ['resolved alerts cannot be assigned',canAssignAlert({resolved:true,targetActive:true,targetHasDeliveryPermission:true}),false],
 ['disabled users cannot be assigned',canAssignAlert({resolved:false,targetActive:false,targetHasDeliveryPermission:true}),false],
 ['unauthorized users cannot be assigned',canAssignAlert({resolved:false,targetActive:true,targetHasDeliveryPermission:false}),false],
 ['authorized operator may take ownership',canAssignAlert({resolved:false,targetActive:true,targetHasDeliveryPermission:true}),true],
 ['authorized active operator can be assigned',canAssignAlert({resolved:false,targetActive:true,targetHasDeliveryPermission:true}),true],
 ['warning severity accepted',routingRuleValid('warning','platform-notification-ops'),true],
 ['critical severity accepted',routingRuleValid('critical','platform.admin'),true],
 ['unknown severity rejected',routingRuleValid('info','platform.admin'),false],
 ['invalid role code rejected',routingRuleValid('critical','bad role'),false],
 ['open unassigned alert needs attention',unassignedAttention('open',null),true],
 ['assigned alert does not need unassigned attention',unassignedAttention('open','u1'),false],
 ['resolved alert does not need attention',unassignedAttention('resolved',null),false]
];
for(const [name,actual,expected] of cases){assert.deepEqual(actual,expected,name);console.log(`PASS ${name}`)}
console.log(`P111 alert routing contract: ${cases.length}/${cases.length} PASS`);
