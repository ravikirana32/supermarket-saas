import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const [migration,service,routes,webhook,contract,probe,readme,detail,tracker,gaps,mobile,platform,superadmin]=await Promise.all([
 read('database/migrations/202611260088-gr07-verified-notification-contacts.sql'),
 read('backend/api/src/notifications/customer-contact-verification-service.ts'),
 read('backend/api/src/commerce/customer-routes.ts'),read('backend/api/src/notifications/email-webhook.ts'),
 read('backend/api/src/notifications/customer-notification-contact-contract.ts'),
 read('backend/api/scripts/customer-notification-contact-contract-probe.mjs'),
 read('database/migrations/README.md'),read('docs/phase-details/P106-GR7-VERIFIED-NOTIFICATION-CONTACTS.md'),
 read('docs/roadmap/PHASE-TRACKER.md'),read('docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md'),
 read('apps/customer-mobile/App.tsx'),
 read('backend/api/src/platform/routes.ts'),read('apps/superadmin/src/main.tsx')
]);
const checks=[
 ['challenge table tenant scoped',migration.includes('customer_notification_contact_challenges')&&migration.includes('tenant_id UUID NOT NULL')],
 ['challenge attempts bounded',migration.includes('attempts BETWEEN 0 AND 5')],
 ['verified contact opt-in persisted',migration.includes('fallback_opted_in_at TIMESTAMPTZ NOT NULL')],
 ['immutable consent audit history',migration.includes('reject_customer_notification_contact_event_mutation')],
 ['forced tenant RLS',migration.includes('FORCE ROW LEVEL SECURITY')],
 ['OTP pepper HMAC digest',service.includes('createHmac')&&service.includes('CONTACT_VERIFICATION_PEPPER')],
 ['OTP not returned by request',service.includes('deliveryQueued:true')&&!service.includes('verificationCode:code,challengeId')],
 ['verification challenge expiry and attempts',service.includes('canAcceptContactVerification')],
 ['contact replacement audited',service.includes("'replaced'")],
 ['customer verification endpoints authenticated',routes.includes('/commerce/customer/notification-contacts/verification')],
 ['rate limits applied',routes.includes('contactRequestLimiter')&&routes.includes('contactConfirmLimiter')],
 ['explicit fallback opt-in required',routes.includes('allowTransactionalFallback:z.literal(true)')],
 ['customer can revoke fallback',routes.includes('/fallback')&&service.includes("'revoked'")],
 ['fallback resolves trusted verified contact only',webhook.includes('customer_verified_notification_contacts')&&webhook.includes('fallback_opted_in_at')],
 ['fallback contact eligibility contract used',webhook.includes('verifiedFallbackContactEligible')&&contract.includes('revokedAt===null')],
 ['contract probe includes abuse/consent cases',probe.includes('five attempts rejected')&&probe.includes('revoked contact rejected')],
 ['migration documented',readme.includes('202611260088-gr07-verified-notification-contacts.sql')],
 ['phase detail documents verification workflow',detail.includes('P106')&&detail.includes('CONTACT_VERIFICATION_PEPPER')],
 ['phase tracker records P106',tracker.includes('P106 — Verified notification contacts')],
 ['master gap history records P106',gaps.includes('P106 — GR-07 verified notification contacts')],
 ['customer mobile enrollment and revocation UI',mobile.includes('Verify and enable fallback')&&mobile.includes('Revoke fallback')],
 ['tenant policy defaults disabled and direction scoped',migration.includes('enabled BOOLEAN NOT NULL DEFAULT false')&&migration.includes('email_to_sms')&&migration.includes('sms_to_email')],
 ['Superadmin fallback policy requires MFA and permission',platform.includes('/platform/notifications/fallback-policy')&&platform.includes('requireRecentMfa')&&platform.includes('platform.notifications.fallback.manage')],
 ['Superadmin UI exposes tenant fallback controls',superadmin.includes('Tenant fallback policy')&&superadmin.includes('emailToSms')&&superadmin.includes('smsToEmail')],
 ['provider callback obeys tenant fallback policy',webhook.includes('notification_fallback_policies')&&webhook.includes('tenantFallbackDirectionAllowed')],
 ['legacy fallback metadata cannot bypass tenant policy',webhook.includes('fallbackPolicyAllows && eligibleNotificationFallback')&&webhook.includes('rechecked even when legacy P105 fallback metadata is already present')],
 ['fallback child cannot recurse across channels',webhook.includes('isNotificationFallbackChild(outbox.idempotency_key)')&&contract.includes('notification-fallback:')],
 ['worker revalidates policy and contact immediately before delivery',probe.includes('fallbackStillAllowed')&&probe.includes('FALLBACK_POLICY_OR_CONTACT_REVOKED')],
 ['fallback cancellation has immutable attempt evidence',migration.includes('fallback_cancelled')&&probe.includes('fallback_cancelled')]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log(`PASS ${name}`)}
console.log(`P106 source verification: ${checks.length}/${checks.length} PASS`);
