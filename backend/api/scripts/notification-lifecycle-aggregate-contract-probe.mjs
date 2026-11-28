import assert from 'node:assert/strict';
import {aggregateNotificationLifecycle as aggregate} from '../src/notifications/notification-lifecycle-aggregate-contract.ts';
const base={primaryStatus:'sent',primaryProviderStatus:null,primaryOutcomeUnknownAt:null,fallbackOutboxId:null,fallbackStatus:null,fallbackProviderStatus:null,fallbackOutcomeUnknownAt:null};
const cases=[
 ['primary delivered', {...base,primaryProviderStatus:'delivered'},'primary_delivered',false,true],
 ['fallback delivered', {...base,fallbackOutboxId:'f1',fallbackStatus:'sent',fallbackProviderStatus:'delivered'},'fallback_delivered',false,true],
 ['primary bounced', {...base,primaryProviderStatus:'bounced'},'delivery_failed',true,true],
 ['provider complaint', {...base,primaryProviderStatus:'complained'},'delivery_failed',true,true],
 ['fallback permanent failure', {...base,fallbackOutboxId:'f1',fallbackStatus:'failed',fallbackProviderStatus:'permanently_failed'},'delivery_failed',true,true],
 ['cancelled', {...base,primaryStatus:'cancelled'},'delivery_cancelled',false,true],
 ['unknown primary', {...base,primaryOutcomeUnknownAt:'2026-01-01'},'outcome_unknown',true,false],
 ['unknown fallback', {...base,fallbackOutboxId:'f1',fallbackOutcomeUnknownAt:'2026-01-01'},'outcome_unknown',true,false],
 ['fallback queued', {...base,fallbackOutboxId:'f1',fallbackStatus:'pending'},'fallback_pending',false,false],
 ['primary pending', {...base,primaryStatus:'pending'},'primary_pending',false,false],
 ['sent unconfirmed', base,'delivered_unconfirmed',false,false],
 ['dead letter', {...base,primaryStatus:'dead_letter'},'delivery_failed',true,true],
 ['no fallback pending unknown state', {...base,primaryStatus:'queued'},'no_fallback',false,false],
];
for(const [name,input,status,attention,terminal] of cases){const result=aggregate(input);assert.equal(result.status,status,name);assert.equal(result.requiresOperatorAttention,attention,name);assert.equal(result.terminal,terminal,name);}
console.log(`P108 notification lifecycle aggregate: ${cases.length}/${cases.length} PASS`);
