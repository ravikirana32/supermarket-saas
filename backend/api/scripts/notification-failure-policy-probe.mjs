import assert from 'node:assert/strict';
import { classifyNotificationFailure, eligibleNotificationFallback } from '../src/notifications/delivery-failure-policy.mjs';
const cases = [
  [classifyNotificationFailure({networkFailure:true}) === 'transient','network errors retry'],
  [classifyNotificationFailure({httpStatus:429}) === 'transient','rate limits retry'],
  [classifyNotificationFailure({httpStatus:503}) === 'transient','server errors retry'],
  [classifyNotificationFailure({httpStatus:408}) === 'transient','timeouts retry'],
  [classifyNotificationFailure({httpStatus:401}) === 'transient','provider auth/config errors remain bounded for operator correction'],
  [classifyNotificationFailure({httpStatus:400}) === 'permanent','ordinary client errors stop retry'],
  [classifyNotificationFailure({httpStatus:404}) === 'permanent','missing destination stops retry'],
  [classifyNotificationFailure({httpStatus:422}) === 'permanent','invalid payload stops retry'],
  [eligibleNotificationFallback({failureClass:'permanent',sourceChannel:'sms',fallbackChannel:'email',fallbackDestination:'a@example.test',fallbackVerifiedAt:'2026-01-01'}) ,'verified alternate channel may fallback'],
  [!eligibleNotificationFallback({failureClass:'transient',sourceChannel:'sms',fallbackChannel:'email',fallbackDestination:'a@example.test',fallbackVerifiedAt:'2026-01-01'}),'transient failures do not fallback'],
  [!eligibleNotificationFallback({failureClass:'permanent',providerStatus:'complained',sourceChannel:'sms',fallbackChannel:'email',fallbackDestination:'a@example.test',fallbackVerifiedAt:'2026-01-01'}),'complaints never fallback'],
  [eligibleNotificationFallback({failureClass:'permanent',providerStatus:'permanently_failed',sourceChannel:'sms',fallbackChannel:'email',fallbackDestination:'a@example.test',fallbackVerifiedAt:'2026-01-01'}),'permanent provider failure can use verified alternate channel'],
  [!eligibleNotificationFallback({failureClass:'permanent',sourceChannel:'sms',fallbackChannel:'sms',fallbackDestination:'123',fallbackVerifiedAt:'2026-01-01'}),'same channel is not fallback'],
  [!eligibleNotificationFallback({failureClass:'permanent',sourceChannel:'sms',fallbackChannel:'email',fallbackDestination:'a@example.test',fallbackVerifiedAt:null}),'unverified destination blocked'],
  [!eligibleNotificationFallback({failureClass:'permanent',sourceChannel:'sms',fallbackChannel:'email',fallbackDestination:'a@example.test',fallbackVerifiedAt:'2026-01-01',alreadyDispatched:true}),'fallback is one-shot']
];
for (const [ok,label] of cases) { console.log(`${ok?'PASS':'FAIL'} ${label}`); assert.ok(ok,label); }
console.log(`Notification failure policy: ${cases.length}/${cases.length} PASS`);
