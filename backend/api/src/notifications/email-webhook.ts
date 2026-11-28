import { Router } from "express";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { rateLimit } from "../security/rate-limit.js";
import { eligibleNotificationFallback } from "./delivery-failure-policy.mjs";
import { isNotificationFallbackChild, tenantFallbackDirectionAllowed, verifiedFallbackContactEligible } from "./customer-notification-contact-contract.js";
import {
  notificationDeliveryTransition, notificationWebhookPayloadHash, verifyNotificationWebhookSignature,
  type NotificationChannel, type NotificationDeliveryEvent
} from "./delivery-webhook-contract.js";

export const emailDeliveryWebhookRouter = Router();

const eventSchema = z.object({
  providerCode: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_.-]+$/),
  eventId: z.string().trim().min(1).max(200),
  outboxId: z.string().uuid(),
  status: z.enum(["delivered", "bounced", "complained", "permanently_failed"]),
  timestamp: z.number().int().positive(),
  providerMessageId: z.string().trim().min(1).max(200)
}).strict();

async function receiveDeliveryEvent(channel: NotificationChannel, event: NotificationDeliveryEvent, signature: string | undefined): Promise<{ status: number; body: any }> {
  const prefix = channel.toUpperCase();
  const secret = process.env[`${prefix}_WEBHOOK_SECRET`];
  const expectedProvider = process.env[`${prefix}_WEBHOOK_PROVIDER_CODE`];
  if (!secret || !expectedProvider) return { status: 503, body: { error: `${prefix}_WEBHOOK_NOT_CONFIGURED` } };
  if (event.providerCode !== expectedProvider) return { status: 401, body: { error: "WEBHOOK_PROVIDER_MISMATCH" } };
  if (Math.abs(Date.now() / 1000 - event.timestamp) > 300)
    return { status: 401, body: { error: "WEBHOOK_TIMESTAMP_EXPIRED" } };
  const normalized = String(signature ?? "").replace(/^sha256=/i, "");
  if (!verifyNotificationWebhookSignature(channel, event, secret, normalized))
    return { status: 401, body: { error: "INVALID_WEBHOOK_SIGNATURE" } };

  const payloadHash = notificationWebhookPayloadHash(channel, event);
  const result = await sequelize.transaction(async tx => {
    const outboxRows = await sequelize.query<any>(`SELECT id,tenant_id,user_id,channel,template_code,destination,payload,idempotency_key,provider_message_id,
      provider_delivery_status,provider_delivery_status_at,fallback_channel,fallback_destination,fallback_verified_at,fallback_dispatched_at
      FROM identity.notification_outbox WHERE id=:outboxId FOR UPDATE`,
      { replacements: { outboxId: event.outboxId }, type: QueryTypes.SELECT, transaction: tx });
    const outbox = outboxRows[0];
    if (!outbox || outbox.channel !== channel)
      throw Object.assign(new Error("NOTIFICATION_OUTBOX_EVENT_MISMATCH"), { statusCode: 409 });
    await sequelize.query(`SELECT set_config('app.tenant_id',:tenantId,true)`,
      { replacements: { tenantId: outbox.tenant_id ?? "" }, transaction: tx });
    if (outbox.provider_message_id && outbox.provider_message_id !== event.providerMessageId)
      throw Object.assign(new Error("NOTIFICATION_PROVIDER_MESSAGE_MISMATCH"), { statusCode: 409 });

    const priorRows = await sequelize.query<any>(`SELECT outbox_id,event_status,channel,payload_hash,provider_code
      FROM identity.notification_provider_events WHERE provider_event_id=:eventId`,
      { replacements: { eventId: event.eventId }, type: QueryTypes.SELECT, transaction: tx });
    if (priorRows.length) {
      const prior = priorRows[0];
      const same = prior.outbox_id === event.outboxId && prior.event_status === event.status &&
        prior.channel === channel && prior.payload_hash === payloadHash && prior.provider_code === event.providerCode;
      return { duplicate: same, conflict: !same, stale: false, resolution: same ? "replay" : "event_id_conflict" };
    }

    const transition = notificationDeliveryTransition(outbox.provider_delivery_status ?? "pending", event.status);
    const stale = outbox.provider_delivery_status_at &&
      new Date(outbox.provider_delivery_status_at).getTime() > event.timestamp * 1000;
    const resolution = transition === "conflict" ? "conflict" : stale ? "stale" : "applied";
    const inserted = await sequelize.query<any>(`INSERT INTO identity.notification_provider_events
      (provider_event_id,outbox_id,event_status,occurred_at,channel,payload_hash,provider_code,tenant_id,resolution)
      VALUES(:eventId,:outboxId,:status,to_timestamp(:timestamp),:channel,:payloadHash,:providerCode,:tenantId,:resolution)
      ON CONFLICT(provider_event_id) DO NOTHING RETURNING id`,
      { replacements: { eventId: event.eventId, outboxId: event.outboxId, status: event.status,
        timestamp: event.timestamp, channel, payloadHash, providerCode: event.providerCode,
        tenantId: outbox.tenant_id ?? null, resolution }, transaction: tx });
    if (!inserted[0]?.length) {
      const concurrentPrior = await sequelize.query<any>(`SELECT outbox_id,event_status,channel,payload_hash,provider_code
        FROM identity.notification_provider_events WHERE provider_event_id=:eventId`,
        { replacements: { eventId: event.eventId }, type: QueryTypes.SELECT, transaction: tx });
      const prior = concurrentPrior[0];
      const same = prior && prior.outbox_id === event.outboxId && prior.event_status === event.status &&
        prior.channel === channel && prior.payload_hash === payloadHash && prior.provider_code === event.providerCode;
      return { duplicate: Boolean(same), conflict: !same, stale: false, resolution: same ? "replay" : "event_id_conflict" };
    }

    if (transition === "conflict") return { duplicate: false, conflict: true, stale: false, resolution };
    if (stale || transition === "same") return { duplicate: false, conflict: false, stale: Boolean(stale), resolution };

    await sequelize.query(`UPDATE identity.notification_outbox
      SET provider_message_id=COALESCE(provider_message_id,:providerMessageId),
        provider_delivery_status=:status,provider_delivery_status_at=to_timestamp(:timestamp),
        provider_delivery_error_code=CASE WHEN :status IN ('bounced','complained','permanently_failed') THEN upper(:status) ELSE NULL END,
        delivery_failure_class=CASE WHEN :status IN ('bounced','permanently_failed') THEN 'permanent' ELSE delivery_failure_class END,
        updated_at=now()
      WHERE id=:outboxId AND channel=:channel`,
      { replacements: { status: event.status, providerMessageId: event.providerMessageId,
        timestamp: event.timestamp, outboxId: event.outboxId, channel }, transaction: tx });
    // Resolve alternate destinations only from a customer-owned, verified and explicitly opted-in contact.
    // Tenant policy is rechecked even when legacy P105 fallback metadata is already present.
    // Never accept a destination from the webhook payload or operator input.
    let fallbackPolicyAllows = false;
    if (!isNotificationFallbackChild(outbox.idempotency_key) && (event.status === 'bounced' || event.status === 'permanently_failed') && outbox.tenant_id && outbox.user_id) {
      const policies = await sequelize.query<any>(`SELECT enabled,email_to_sms,sms_to_email FROM identity.notification_fallback_policies
        WHERE tenant_id=:tenantId FOR SHARE`,
        { replacements: { tenantId: outbox.tenant_id }, type: QueryTypes.SELECT, transaction: tx });
      const policy = policies[0];
      fallbackPolicyAllows = tenantFallbackDirectionAllowed(policy ? {enabled:policy.enabled,emailToSms:policy.email_to_sms,smsToEmail:policy.sms_to_email} : null,outbox.channel);
      const contacts = fallbackPolicyAllows ? await sequelize.query<any>(`SELECT c.channel,c.destination,c.verified_at AS "verifiedAt",
        c.fallback_opted_in_at AS "optedInAt",c.revoked_at AS "revokedAt"
        FROM commerce.customer_verified_notification_contacts c
        JOIN commerce.customers u ON u.id=c.customer_id AND u.tenant_id=c.tenant_id
        WHERE c.tenant_id=:tenantId AND u.user_id=:userId AND c.channel<>:sourceChannel
          AND c.revoked_at IS NULL AND c.verified_at IS NOT NULL AND c.fallback_opted_in_at IS NOT NULL
        ORDER BY c.verified_at DESC LIMIT 1 FOR SHARE OF c`,
        { replacements: { tenantId: outbox.tenant_id, userId: outbox.user_id, sourceChannel: outbox.channel }, type: QueryTypes.SELECT, transaction: tx }) : [];
      const eligibleContact = contacts[0] && verifiedFallbackContactEligible({sourceChannel:outbox.channel,
        contactChannel:contacts[0].channel,verifiedAt:contacts[0].verifiedAt,
        optedInAt:contacts[0].optedInAt,revokedAt:contacts[0].revokedAt}) ? contacts[0] : null;
      if (eligibleContact) {
        outbox.fallback_channel = eligibleContact.channel;
        outbox.fallback_destination = eligibleContact.destination;
        outbox.fallback_verified_at = eligibleContact.verifiedAt;
      } else if (!outbox.fallback_dispatched_at) {
        outbox.fallback_channel = null;
        outbox.fallback_destination = null;
        outbox.fallback_verified_at = null;
      }
      if (!outbox.fallback_dispatched_at) await sequelize.query(`UPDATE identity.notification_outbox SET
        fallback_channel=:channel,fallback_destination=:destination,fallback_verified_at=:verifiedAt,updated_at=now()
        WHERE id=:outboxId AND fallback_dispatched_at IS NULL`,
        { replacements: { channel: outbox.fallback_channel, destination: outbox.fallback_destination,
          verifiedAt: outbox.fallback_verified_at, outboxId: outbox.id }, transaction: tx });
    }
    const fallbackEligible = fallbackPolicyAllows && eligibleNotificationFallback({
      failureClass: event.status === 'bounced' || event.status === 'permanently_failed' ? 'permanent' : null,
      providerStatus: event.status, sourceChannel: outbox.channel, fallbackChannel: outbox.fallback_channel,
      fallbackDestination: outbox.fallback_destination, fallbackVerifiedAt: outbox.fallback_verified_at,
      alreadyDispatched: Boolean(outbox.fallback_dispatched_at)
    });
    if (fallbackEligible) {
      const key = `notification-fallback:${outbox.id}:${outbox.fallback_channel}`;
      const fallbackRows = await sequelize.query<any>(`INSERT INTO identity.notification_outbox
        (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
        VALUES(:tenantId,:userId,:fallbackChannel,:templateCode,:fallbackDestination,CAST(:payload AS jsonb),:idempotencyKey)
        ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`,
        { replacements: { tenantId: outbox.tenant_id, userId: outbox.user_id, fallbackChannel: outbox.fallback_channel,
          templateCode: outbox.template_code, fallbackDestination: outbox.fallback_destination,
          payload: JSON.stringify(outbox.payload ?? {}), idempotencyKey: key }, type: QueryTypes.SELECT, transaction: tx });
      const fallbackId = fallbackRows[0]?.id ?? (await sequelize.query<any>(`SELECT id FROM identity.notification_outbox WHERE idempotency_key=:key`,
        { replacements: { key }, type: QueryTypes.SELECT, transaction: tx }))[0]?.id;
      await sequelize.query(`UPDATE identity.notification_outbox SET fallback_dispatched_at=COALESCE(fallback_dispatched_at,now()),
        fallback_outbox_id=COALESCE(fallback_outbox_id,:fallbackId),updated_at=now() WHERE id=:outboxId`,
        { replacements: { fallbackId, outboxId: outbox.id }, transaction: tx });
      await sequelize.query(`INSERT INTO identity.notification_delivery_attempts(outbox_id,tenant_id,attempt_number,event_type,error_code)
        SELECT :outboxId,:tenantId,GREATEST(1,(SELECT attempts FROM identity.notification_outbox WHERE id=:outboxId)),'fallback_queued','VERIFIED_CHANNEL_FALLBACK' ON CONFLICT DO NOTHING`,
        { replacements: { outboxId: outbox.id, tenantId: outbox.tenant_id }, transaction: tx });
    }
    return { duplicate: false, conflict: false, stale: false, resolution, fallbackQueued: fallbackEligible };
  });
  if (result.conflict) return { status: 409, body: { error: "WEBHOOK_DELIVERY_OUTCOME_CONFLICT", data: result } };
  return { status: result.duplicate ? 200 : 202, body: { data: { accepted: true, ...result } } };
}

for (const channel of ["email", "sms"] as const) {
  const header = channel === "email" ? "x-email-webhook-signature" : "x-sms-webhook-signature";
  emailDeliveryWebhookRouter.post(`/notifications/${channel}/status`,
    rateLimit({ windowMs: 60_000, max: 120, key: req => `${req.ip ?? "unknown"}:${channel}-status-webhook` }),
    async (req, res, next) => {
      try {
        const parsed = eventSchema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR" });
        const result = await receiveDeliveryEvent(channel, parsed.data, req.header(header));
        return res.status(result.status).json(result.body);
      } catch (error) { return next(error); }
    });
}
