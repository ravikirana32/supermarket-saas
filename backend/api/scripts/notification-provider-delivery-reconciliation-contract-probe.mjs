import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  notificationDeliveryTransition, notificationWebhookCanonical,
  notificationWebhookPayloadHash, verifyNotificationWebhookSignature
} from '../src/notifications/delivery-webhook-contract.ts';
const event={providerCode:'mail-provider-a',eventId:'evt-p104',outboxId:'2d4c9f25-bca8-4b1e-9b30-4dfc2a66f5b0',status:'delivered',timestamp:1795600000,providerMessageId:'msg-p104'};
const secret='p104-test-secret';
const signature=createHmac('sha256',secret).update(notificationWebhookCanonical('email',event)).digest('hex');
const checks=[
 ['provider code is included in canonical signature',notificationWebhookCanonical('email',event).includes('mail-provider-a')],
 ['provider code changes payload hash',notificationWebhookPayloadHash('email',event)!==notificationWebhookPayloadHash('email',{...event,providerCode:'other'})],
 ['valid signature accepted',verifyNotificationWebhookSignature('email',event,secret,signature)],
 ['tampered provider identity rejected',!verifyNotificationWebhookSignature('email',{...event,providerCode:'other'},secret,signature)],
 ['delivered event can apply from pending',notificationDeliveryTransition('pending','delivered')==='apply'],
 ['exact terminal replay is recognized',notificationDeliveryTransition('delivered','delivered')==='same'],
 ['delivered then bounced is conflict',notificationDeliveryTransition('delivered','bounced')==='conflict'],
 ['bounced then permanent failure is conflict',notificationDeliveryTransition('bounced','permanently_failed')==='conflict'],
 ['permanent failure supported',notificationDeliveryTransition('pending','permanently_failed')==='apply'],
 ['channel separation retained',notificationWebhookCanonical('email',event)!==notificationWebhookCanonical('sms',event)],
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name)}
console.log(`P104 notification provider contract: ${checks.length}/${checks.length} PASS`);
