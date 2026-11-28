import assert from 'node:assert/strict';
import { canAcknowledge, canResolve, escalationDue, nextEscalation } from '../src/notifications/notification-alert-workflow-contract.ts';
const cases=[
 ['open can ack',canAcknowledge('open'),true],['escalated can ack',canAcknowledge('escalated'),true],['resolved cannot ack',canAcknowledge('resolved'),false],
 ['resolution note minimum',canResolve('open','fixed'),false],['valid resolution note',canResolve('open','Provider issue fixed'),true],['resolved cannot resolve',canResolve('resolved','Provider issue fixed'),false],
 ['disabled no escalation',escalationDue({enabled:false,status:'open',now:100,nextAt:50,count:0,max:3}),false],['not due',escalationDue({enabled:true,status:'open',now:40,nextAt:50,count:0,max:3}),false],['due',escalationDue({enabled:true,status:'acknowledged',now:60,nextAt:50,count:0,max:3}),true],['resolved no escalation',escalationDue({enabled:true,status:'resolved',now:60,nextAt:50,count:0,max:3}),false],['max reached no escalation',escalationDue({enabled:true,status:'escalated',now:60,nextAt:50,count:3,max:3}),false],
 ['increment and schedule',nextEscalation({count:0,max:3,repeatAfterMinutes:60,now:1000}),{count:1,nextAt:3601000,status:'escalated'}],['last escalation stops',nextEscalation({count:2,max:3,repeatAfterMinutes:60,now:1000}),{count:3,nextAt:null,status:'escalated'}]
]; for(const [name,actual,expected] of cases){assert.deepEqual(actual,expected,name);console.log(`PASS ${name}`)} console.log(`P110 alert workflow contract: ${cases.length}/${cases.length} PASS`);
